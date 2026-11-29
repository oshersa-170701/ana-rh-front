import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController, IonContent, IonSpinner, ToastController } from '@ionic/angular/standalone';
import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { AlcanceSupervisor, AuthService } from 'src/app/services/auth';
import { AccesosService, Administrador, Supervisor } from 'src/app/services/accesos';
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { Empresa, Empresas as EmpresasService } from 'src/app/services/empresas';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { estaActivo, FiltroEstado, filtrarEmpleados, filtrarLista } from 'src/app/utils/filtro-personas';

/** Un renglón del alcance: empresa y sucursal ('' = toda la empresa). */
interface FilaAlcance {
  tenant_id: string;
  sucursal_id: string;
}

interface FormSupervisor {
  /** Si viene, se edita un supervisor existente. */
  editandoId: string;
  empleadoId: string;
  user: string;
  password: string;
  alcances: FilaAlcance[];
}

interface FormAdministrador {
  editandoId: string;
  nombre: string;
  user: string;
  password: string;
  empresas: Record<string, boolean>;
}

const supervisorVacio = (): FormSupervisor => ({ editandoId: '', empleadoId: '', user: '', password: '', alcances: [] });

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
  imports: [CommonModule, FormsModule, IonContent, IonSpinner, AppHeaderComponent, FiltroBusquedaComponent],
})
export class AccesosPage implements OnInit {
  esSuperadmin = false;

  // ── Supervisores ──
  supervisores: Supervisor[] = [];
  empleados: Empleado[] = [];
  cargandoSupervisores = false;
  formSup: FormSupervisor = supervisorVacio();
  /** Sucursales por empresa para el formulario de alcances. */
  sucursalesPorEmpresa: Record<string, { id: string; nombre: string }[]> = {};
  /** Alcances del supervisor en empresas que este usuario no administra (se conservan). */
  alcancesAjenos = 0;
  mostrarFormSup = false;
  errorSup = '';
  guardandoSup = false;
  busquedaSup = '';
  estadoSup: FiltroEstado = 'activos';
  /** Búsqueda dentro del selector de colaboradores al dar acceso. */
  busquedaCandidato = '';

  get supervisoresVisibles(): Supervisor[] {
    return filtrarLista(this.supervisores, this.busquedaSup, this.estadoSup, {
      activo: (s) => s.acceso_activo !== false && estaActivo(s.estatus),
      campos: (s) => [
        s.nombre_completo,
        s.user,
        s.puesto,
        s.sucursal?.nombre,
        s.empresa?.nombre,
        ...(s.alcances ?? []).flatMap((a) => [a.empresa_nombre, a.sucursal_nombre]),
      ],
    });
  }

  // ── Administradores (superadmin) ──
  administradores: Administrador[] = [];
  empresas: Empresa[] = [];
  cargandoAdmins = false;
  formAdm: FormAdministrador = this.adminVacio();
  mostrarFormAdm = false;
  errorAdm = '';
  guardandoAdm = false;
  busquedaAdm = '';
  estadoAdm: FiltroEstado = 'activos';

  get administradoresVisibles(): Administrador[] {
    return filtrarLista(this.administradores, this.busquedaAdm, this.estadoAdm, {
      activo: (a) => a.activo,
      campos: (a) => [a.nombre, a.user, ...a.empresas.map((e) => e.nombre)],
    });
  }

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
      next: (e) => (this.empleados = e.filter((x) => !!x.sucursal_id)),
    });
    // Superadmin: todas las empresas; administrador: las suyas (el backend filtra)
    this.empresasService.getEmpresas().subscribe({
      next: (e) => (this.empresas = e.filter((x) => x.estatus !== false)),
    });
    if (this.esSuperadmin) this.cargarAdministradores();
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

  /** Colaboradores activos que todavía no son supervisores (para dar acceso nuevo). */
  get candidatos(): Empleado[] {
    const ya = new Set(this.supervisores.map((s) => s.id));
    const libres = this.empleados.filter((e) => e.id && !ya.has(e.id));
    return filtrarEmpleados(libres, this.busquedaCandidato, 'activos');
  }

  nuevoSupervisor() {
    this.formSup = supervisorVacio();
    this.alcancesAjenos = 0;
    this.busquedaCandidato = '';
    this.errorSup = '';
    this.mostrarFormSup = true;
  }

  editarSupervisor(s: Supervisor) {
    const propias = new Set(this.empresas.map((e) => e.id));
    const alcances = s.alcances ?? [];
    this.formSup = {
      editandoId: s.id,
      empleadoId: s.id,
      user: s.user,
      password: '',
      alcances: alcances
        .filter((a) => propias.has(a.tenant_id))
        .map((a) => ({ tenant_id: a.tenant_id, sucursal_id: a.sucursal_id ?? '' })),
    };
    this.alcancesAjenos = alcances.filter((a) => !propias.has(a.tenant_id)).length;
    this.formSup.alcances.forEach((f) => this.cargarSucursalesDe(f.tenant_id));
    this.errorSup = '';
    this.mostrarFormSup = true;
  }

  /** Al elegir colaborador nuevo, propone su propia sucursal como primer alcance. */
  elegirColaborador() {
    const e = this.empleados.find((x) => x.id === this.formSup.empleadoId);
    if (!e || this.formSup.alcances.length) return;
    this.formSup.alcances = [{ tenant_id: e.tenant_id, sucursal_id: e.sucursal_id }];
    this.cargarSucursalesDe(e.tenant_id);
  }

  agregarAlcance() {
    const tenant = this.formSup.alcances[this.formSup.alcances.length - 1]?.tenant_id ?? this.empresas[0]?.id ?? '';
    this.formSup.alcances.push({ tenant_id: tenant, sucursal_id: '' });
    this.cargarSucursalesDe(tenant);
  }

  quitarFila(i: number) {
    this.formSup.alcances.splice(i, 1);
  }

  cambiarEmpresaFila(fila: FilaAlcance) {
    fila.sucursal_id = '';
    this.cargarSucursalesDe(fila.tenant_id);
  }

  cargarSucursalesDe(tenantId: string) {
    if (!tenantId || this.sucursalesPorEmpresa[tenantId]) return;
    this.sucursalesPorEmpresa[tenantId] = [];
    this.empleadosService.getSucursalesByTenant(tenantId).subscribe({
      next: (s) => (this.sucursalesPorEmpresa[tenantId] = s.map((x: any) => ({ id: x.id, nombre: x.nombre }))),
    });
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
    const alcances = f.alcances
      .filter((a) => a.tenant_id)
      .map((a) => ({ tenant_id: a.tenant_id, sucursal_id: a.sucursal_id || null }));
    if (!alcances.length) return void (this.errorSup = 'Agrega al menos una empresa o sucursal a supervisar.');

    this.guardandoSup = true;
    this.accesos
      .asignarAcceso(f.empleadoId, {
        user: f.user.trim(),
        alcances,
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

  /** El acceso no se borra: se suspende (conserva usuario) o se reactiva. */
  async cambiarAcceso(s: Supervisor) {
    const activar = s.acceso_activo === false;
    const ok = await this.confirmar(
      activar ? 'Reactivar acceso' : 'Suspender acceso',
      activar
        ? `${s.nombre_completo} podrá volver a entrar al panel con su usuario "${s.user}".`
        : `${s.nombre_completo} ya no podrá entrar al panel. Sigue activo como colaborador, puede checar y conserva su usuario para reactivarlo después.`,
    );
    if (!ok) return;
    this.accesos.cambiarAcceso(s.id, activar).subscribe({
      next: () => {
        this.toast(activar ? 'Acceso reactivado' : 'Acceso suspendido', 'success');
        this.cargarSupervisores();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  /** "Empresa · toda" o "Empresa · Sucursal". */
  textoAlcance(a: AlcanceSupervisor): string {
    return `${a.empresa_nombre ?? 'Empresa'} · ${a.sucursal_id ? a.sucursal_nombre ?? 'Sucursal' : 'toda la empresa'}`;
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
        this.toast(a.activo ? 'Administrador inactivado' : 'Administrador reactivado', 'success');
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
