import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController, IonContent, IonSpinner, ToastController } from '@ionic/angular/standalone';
import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { AlcanceSupervisor, AuthService } from 'src/app/services/auth';
import { AccesosService, Administrador, Supervisor } from 'src/app/services/accesos';
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { Empresa, Empresas as EmpresasService } from 'src/app/services/empresas';

interface FormSupervisor {
  /** Si viene, se edita un supervisor existente. */
  editandoId: string;
  empleadoId: string;
  user: string;
  password: string;
  alcance: AlcanceSupervisor;
}

interface FormAdministrador {
  editandoId: string;
  nombre: string;
  user: string;
  password: string;
  empresas: Record<string, boolean>;
}

const SUPERVISOR_VACIO: FormSupervisor = { editandoId: '', empleadoId: '', user: '', password: '', alcance: 'SUCURSAL' };

/**
 * Accesos al panel.
 * - Administrador: da y quita acceso a los supervisores de sus empresas.
 * - Superadmin: además crea administradores y les asigna empresas.
 */
@Component({
  selector: 'app-accesos',
  templateUrl: './accesos.page.html',
  styleUrls: ['./accesos.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonSpinner, AppHeaderComponent],
})
export class AccesosPage implements OnInit {
  esSuperadmin = false;

  // ── Supervisores ──
  supervisores: Supervisor[] = [];
  empleados: Empleado[] = [];
  cargandoSupervisores = false;
  formSup: FormSupervisor = { ...SUPERVISOR_VACIO };
  mostrarFormSup = false;
  errorSup = '';
  guardandoSup = false;

  // ── Administradores (superadmin) ──
  administradores: Administrador[] = [];
  empresas: Empresa[] = [];
  cargandoAdmins = false;
  formAdm: FormAdministrador = this.adminVacio();
  mostrarFormAdm = false;
  errorAdm = '';
  guardandoAdm = false;

  constructor(
    private auth: AuthService,
    private accesos: AccesosService,
    private empleadosService: EmpleadosService,
    private empresasService: EmpresasService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit() {
    this.esSuperadmin = this.auth.esSuperadmin();
    this.cargarSupervisores();
    this.empleadosService.getEmpleados().subscribe({
      next: (e) => (this.empleados = e.filter((x) => !!x.estatus && !!x.sucursal_id)),
    });
    if (this.esSuperadmin) {
      this.cargarAdministradores();
      this.empresasService.getEmpresas().subscribe({ next: (e) => (this.empresas = e) });
    }
  }

  // ── Supervisores ──────────────────────────────────────────

  cargarSupervisores() {
    this.cargandoSupervisores = true;
    this.accesos.listarSupervisores().subscribe({
      next: (s) => {
        this.supervisores = s;
        this.cargandoSupervisores = false;
      },
      error: (err) => {
        this.cargandoSupervisores = false;
        this.toast(this.mensaje(err), 'danger');
      },
    });
  }

  /** Empleados que todavía no son supervisores (para dar acceso nuevo). */
  get candidatos(): Empleado[] {
    const ya = new Set(this.supervisores.map((s) => s.id));
    return this.empleados.filter((e) => e.id && !ya.has(e.id));
  }

  nuevoSupervisor() {
    this.formSup = { ...SUPERVISOR_VACIO };
    this.errorSup = '';
    this.mostrarFormSup = true;
  }

  editarSupervisor(s: Supervisor) {
    this.formSup = { editandoId: s.id, empleadoId: s.id, user: s.user, password: '', alcance: s.alcance_supervisor };
    this.errorSup = '';
    this.mostrarFormSup = true;
  }

  cancelarSupervisor() {
    this.mostrarFormSup = false;
  }

  guardarSupervisor() {
    const f = this.formSup;
    this.errorSup = '';
    if (!f.empleadoId) return void (this.errorSup = 'Elige al colaborador.');
    if (!f.user.trim()) return void (this.errorSup = 'Escribe el usuario.');
    if (!f.editandoId && f.password.length < 8) {
      return void (this.errorSup = 'La contraseña debe tener al menos 8 caracteres.');
    }
    if (f.editandoId && f.password && f.password.length < 8) {
      return void (this.errorSup = 'La contraseña debe tener al menos 8 caracteres.');
    }

    this.guardandoSup = true;
    this.accesos
      .asignarAcceso(f.empleadoId, {
        user: f.user.trim(),
        alcance: f.alcance,
        ...(f.password && { password: f.password }),
      })
      .subscribe({
        next: () => {
          this.guardandoSup = false;
          this.mostrarFormSup = false;
          this.toast(f.editandoId ? 'Acceso actualizado' : 'Acceso de supervisor creado', 'success');
          this.cargarSupervisores();
        },
        error: (err) => {
          this.guardandoSup = false;
          this.errorSup = this.mensaje(err);
        },
      });
  }

  async quitarSupervisor(s: Supervisor) {
    const ok = await this.confirmar(
      'Quitar acceso',
      `${s.nombre_completo} ya no podrá entrar al panel. Sigue activo como colaborador y puede checar.`,
    );
    if (!ok) return;
    this.accesos.quitarAcceso(s.id).subscribe({
      next: () => {
        this.toast('Acceso quitado', 'success');
        this.cargarSupervisores();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  textoAlcance(a: AlcanceSupervisor): string {
    return a === 'EMPRESA' ? 'Toda la empresa' : 'Su sucursal';
  }

  etiquetaEmpleado(e: Empleado): string {
    const lugar = [e.sucursal?.nombre, this.esSuperadmin ? e.empresa?.nombre : null].filter(Boolean).join(' · ');
    return lugar ? `${e.nombre_completo} — ${lugar}` : e.nombre_completo;
  }

  // ── Administradores ───────────────────────────────────────

  private adminVacio(): FormAdministrador {
    return { editandoId: '', nombre: '', user: '', password: '', empresas: {} };
  }

  cargarAdministradores() {
    this.cargandoAdmins = true;
    this.accesos.listarUsuarios().subscribe({
      next: (u) => {
        this.administradores = u.filter((x) => x.rol === 'admin_empresa');
        this.cargandoAdmins = false;
      },
      error: (err) => {
        this.cargandoAdmins = false;
        this.toast(this.mensaje(err), 'danger');
      },
    });
  }

  nuevoAdministrador() {
    this.formAdm = this.adminVacio();
    this.errorAdm = '';
    this.mostrarFormAdm = true;
  }

  editarAdministrador(a: Administrador) {
    this.formAdm = {
      editandoId: a.id,
      nombre: a.nombre ?? '',
      user: a.user,
      password: '',
      empresas: Object.fromEntries(a.empresas.map((e) => [e.id, true])),
    };
    this.errorAdm = '';
    this.mostrarFormAdm = true;
  }

  cancelarAdministrador() {
    this.mostrarFormAdm = false;
  }

  guardarAdministrador() {
    const f = this.formAdm;
    const tenantIds = Object.keys(f.empresas).filter((id) => f.empresas[id]);
    this.errorAdm = '';
    if (!f.editandoId && !f.user.trim()) return void (this.errorAdm = 'Escribe el usuario.');
    if (!f.editandoId && f.password.length < 8) {
      return void (this.errorAdm = 'La contraseña debe tener al menos 8 caracteres.');
    }
    if (f.editandoId && f.password && f.password.length < 8) {
      return void (this.errorAdm = 'La contraseña debe tener al menos 8 caracteres.');
    }
    if (!tenantIds.length) return void (this.errorAdm = 'Elige al menos una empresa.');

    this.guardandoAdm = true;
    const peticion = f.editandoId
      ? this.accesos.actualizarUsuario(f.editandoId, {
          nombre: f.nombre.trim(),
          tenant_ids: tenantIds,
          ...(f.password && { password_hash: f.password }),
        })
      : this.accesos.crearAdministrador({
          user: f.user.trim(),
          password_hash: f.password,
          nombre: f.nombre.trim() || undefined,
          tenant_ids: tenantIds,
        });
    peticion.subscribe({
      next: () => {
        this.guardandoAdm = false;
        this.mostrarFormAdm = false;
        this.toast(f.editandoId ? 'Administrador actualizado' : 'Administrador creado', 'success');
        this.cargarAdministradores();
      },
      error: (err) => {
        this.guardandoAdm = false;
        this.errorAdm = this.mensaje(err);
      },
    });
  }

  cambiarActivo(a: Administrador) {
    this.accesos.actualizarUsuario(a.id, { activo: !a.activo }).subscribe({
      next: () => {
        this.toast(a.activo ? 'Administrador desactivado' : 'Administrador activado', 'success');
        this.cargarAdministradores();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  async eliminarAdministrador(a: Administrador) {
    const ok = await this.confirmar(
      'Eliminar administrador',
      `Se eliminará la cuenta "${a.user}". Sus empresas y su personal no se tocan.`,
    );
    if (!ok) return;
    this.accesos.eliminarUsuario(a.id).subscribe({
      next: () => {
        this.toast('Administrador eliminado', 'success');
        this.cargarAdministradores();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  nombresEmpresas(a: Administrador): string {
    return a.empresas.map((e) => e.nombre).join(', ') || '—';
  }

  // ── Utilidades ────────────────────────────────────────────

  private async confirmar(header: string, message: string): Promise<boolean> {
    const alerta = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Confirmar', role: 'confirm', cssClass: 'alert-button-cancel-red' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'confirm';
  }

  private mensaje(err: any): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join('. ') : m || 'Ocurrió un error';
  }

  private async toast(message: string, color: 'success' | 'danger') {
    const t = await this.toastCtrl.create({ message, color, duration: 2500, position: 'top' });
    await t.present();
  }
}
