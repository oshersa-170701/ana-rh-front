import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController, IonContent, IonIcon, IonSpinner, ModalController, ToastController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { banOutline, createOutline, keyOutline, refreshOutline, timeOutline } from 'ionicons/icons';
import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { AlcanceSupervisor, AuthService } from 'src/app/services/auth';
import { AccesosService, Supervisor, TipoAcceso } from 'src/app/services/accesos';
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { Empresa, Empresas as EmpresasService } from 'src/app/services/empresas';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { estaActivo, FiltroEstado, filtrarEmpleados, filtrarLista } from 'src/app/utils/filtro-personas';
import { ImagenSeguraPipe } from 'src/app/pipes/imagen-segura.pipe';
import { HistorialAsistenciasModalComponent } from 'src/app/components/modals/historial-asistencias-modal/historial-asistencias-modal.component';
import { AgregarEmpleadoSuperadminComponent } from 'src/app/components/modals/agregar-empleado-superadmin/agregar-empleado-superadmin.component';
import { EditarEmpleadoSuperadminComponent } from 'src/app/components/modals/editar-empleado-superadmin/editar-empleado-superadmin.component';

/** Un renglón del alcance: empresa y sucursal ('' = toda la empresa). */
interface FilaAlcance {
  tenant_id: string;
  sucursal_id: string;
}

interface FormAcceso {
  /** Si viene, se edita un acceso existente. */
  editandoId: string;
  empleadoId: string;
  tipo: TipoAcceso;
  user: string;
  password: string;
  alcances: FilaAlcance[];
  /** Supervisor: administradores a cargo (los elige el superadmin). */
  jefes: Record<string, boolean>;
  /** Administrador: plan y tope por sucursal (los asigna el superadmin). */
  plan: 'BASICO' | 'INTEGRAL';
  limite: number;
}

type FiltroTipo = 'todos' | TipoAcceso;

const accesoVacio = (): FormAcceso => ({
  editandoId: '',
  empleadoId: '',
  tipo: 'SUPERVISOR',
  user: '',
  password: '',
  alcances: [],
  jefes: {},
  plan: 'INTEGRAL',
  limite: 25,
});

/**
 * Gestión de empleados con acceso al panel (supervisores y administradores).
 * - Superadmin: todos; da de alta, edita datos, da tipo y alcances, suspende e inactiva.
 * - Administrador: supervisores de sus empresas (los administradores los ve, no los edita).
 * Nada se borra: los accesos se suspenden y los colaboradores se inactivan.
 */
@Component({
  selector: 'app-accesos',
  templateUrl: './accesos.page.html',
  styleUrls: ['./accesos.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonSpinner,
    IonIcon,
    AppHeaderComponent,
    FiltroBusquedaComponent,
    ImagenSeguraPipe,
  ],
})
export class AccesosPage implements OnInit {
  esSuperadmin = false;
  readonly estaActivo = estaActivo;

  cuentas: Supervisor[] = [];
  empleados: Empleado[] = [];
  empresas: Empresa[] = [];
  cargando = false;

  busqueda = '';
  estado: FiltroEstado = 'activos';
  filtroTipo: FiltroTipo = 'todos';

  form: FormAcceso = accesoVacio();
  mostrarForm = false;
  error = '';
  guardando = false;
  /** Búsqueda dentro del selector de colaboradores al dar acceso. */
  busquedaCandidato = '';
  /** Sucursales por empresa para el formulario de alcances. */
  sucursalesPorEmpresa: Record<string, { id: string; nombre: string }[]> = {};
  /** Alcances en empresas que este usuario no administra (se conservan). */
  alcancesAjenos = 0;

  constructor(
    private auth: AuthService,
    private accesos: AccesosService,
    private empleadosService: EmpleadosService,
    private empresasService: EmpresasService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {
    addIcons({ banOutline, createOutline, keyOutline, refreshOutline, timeOutline });
  }

  ngOnInit() {
    this.esSuperadmin = this.auth.esSuperadmin();
    this.cargar();
    // Superadmin: todas las empresas; administrador: las suyas (el backend filtra)
    this.empresasService.getEmpresas().subscribe({
      next: (e) => (this.empresas = e.filter((x) => x.estatus !== false)),
    });
  }

  get titulo(): string {
    return this.esSuperadmin ? 'Gestión de Empleados' : 'Supervisores';
  }

  cargar() {
    this.cargando = true;
    this.accesos.listarSupervisores().subscribe({
      next: (s) => {
        this.cuentas = s;
        this.cargando = false;
      },
      error: (err) => {
        this.cargando = false;
        this.toast(this.mensaje(err), 'danger');
      },
    });
    this.empleadosService.getEmpleados().subscribe({
      next: (e) => (this.empleados = e.filter((x) => !!x.sucursal_id)),
    });
  }

  /** Activo = colaborador activo y con acceso vigente. */
  get visibles(): Supervisor[] {
    const porTipo = this.cuentas.filter((c) => this.filtroTipo === 'todos' || c.tipo_acceso === this.filtroTipo);
    return filtrarLista(porTipo, this.busqueda, this.estado, {
      activo: (c) => c.acceso_activo !== false && estaActivo(c.estatus),
      campos: (c) => [
        c.nombre_completo,
        c.user,
        c.puesto,
        c.curp,
        c.sucursal?.nombre,
        c.empresa?.nombre,
        this.textoTipo(c.tipo_acceso),
        ...(c.alcances ?? []).flatMap((a) => [a.empresa_nombre, a.sucursal_nombre]),
      ],
    });
  }

  totalTipo(tipo: TipoAcceso): number {
    return this.cuentas.filter((c) => c.tipo_acceso === tipo).length;
  }

  /** Administradores activos (para elegir a cargo de quién queda un supervisor). */
  get administradores(): Supervisor[] {
    return this.cuentas.filter((c) => c.tipo_acceso === 'ADMINISTRADOR' && c.acceso_activo !== false && estaActivo(c.estatus));
  }

  /** Empresas que puede tener el supervisor: las de sus administradores (superadmin) o las propias. */
  get empresasDelFormulario(): Empresa[] {
    if (!this.esSuperadmin || this.form.tipo !== 'SUPERVISOR') return this.empresas;
    const elegidos = this.administradores.filter((a) => this.form.jefes[a.id]);
    if (!elegidos.length) return [];
    const ids = new Set(elegidos.flatMap((a) => (a.alcances ?? []).map((x) => x.tenant_id)));
    return this.empresas.filter((e) => e.id && ids.has(e.id));
  }

  nombresJefes(c: Supervisor): string {
    return (c.jefes ?? []).map((j) => j.nombre).join(', ');
  }

  nombrePlan(plan: string | null | undefined): string {
    return plan === 'BASICO' ? 'Integración básica' : plan === 'INTEGRAL' ? 'Solución integral' : 'Sin plan';
  }

  /** El administrador no edita a otros administradores. */
  puedeEditar(c: Supervisor): boolean {
    return this.esSuperadmin || c.tipo_acceso !== 'ADMINISTRADOR';
  }

  textoTipo(tipo: TipoAcceso | null | undefined): string {
    return tipo === 'ADMINISTRADOR' ? 'Administrador' : 'Supervisor';
  }

  /** "Empresa · toda" o "Empresa · Sucursal". */
  textoAlcance(a: AlcanceSupervisor): string {
    return `${a.empresa_nombre ?? 'Empresa'} · ${a.sucursal_id ? a.sucursal_nombre ?? 'Sucursal' : 'toda la empresa'}`;
  }

  // ── Formulario de acceso ──────────────────────────────────

  /** Colaboradores activos que todavía no tienen acceso. */
  get candidatos(): Empleado[] {
    const ya = new Set(this.cuentas.map((s) => s.id));
    const libres = this.empleados.filter((e) => e.id && !ya.has(e.id));
    return filtrarEmpleados(libres, this.busquedaCandidato, 'activos');
  }

  etiquetaEmpleado(e: Empleado): string {
    const lugar = [e.sucursal?.nombre, this.esSuperadmin ? e.empresa?.nombre : null].filter(Boolean).join(' · ');
    return lugar ? `${e.nombre_completo} — ${lugar}` : e.nombre_completo;
  }

  nuevoAcceso() {
    this.form = accesoVacio();
    this.alcancesAjenos = 0;
    this.busquedaCandidato = '';
    this.error = '';
    this.mostrarForm = true;
  }

  editarAcceso(c: Supervisor) {
    const propias = new Set(this.empresas.map((e) => e.id));
    const alcances = c.alcances ?? [];
    this.form = {
      editandoId: c.id,
      empleadoId: c.id,
      tipo: c.tipo_acceso ?? 'SUPERVISOR',
      user: c.user,
      password: '',
      alcances: alcances
        .filter((a) => propias.has(a.tenant_id))
        .map((a) => ({ tenant_id: a.tenant_id, sucursal_id: a.sucursal_id ?? '' })),
      jefes: Object.fromEntries((c.jefes ?? []).map((j) => [j.id, true])),
      plan: c.plan ?? 'INTEGRAL',
      limite: c.limite_empleados ?? 25,
    };
    this.alcancesAjenos = alcances.filter((a) => !propias.has(a.tenant_id)).length;
    this.form.alcances.forEach((f) => this.cargarSucursalesDe(f.tenant_id));
    this.error = '';
    this.mostrarForm = true;
  }

  /** Usuario y contraseña: el superadmin siempre; el administrador solo al dar un acceso nuevo. */
  get puedeCambiarCredenciales(): boolean {
    return this.esSuperadmin || !this.form.editandoId;
  }

  cancelarForm() {
    this.mostrarForm = false;
  }

  /** Al elegir colaborador nuevo, propone su propia sucursal como primer alcance. */
  elegirColaborador() {
    const e = this.empleados.find((x) => x.id === this.form.empleadoId);
    if (!e || this.form.alcances.length) return;
    this.form.alcances = [{ tenant_id: e.tenant_id, sucursal_id: this.form.tipo === 'ADMINISTRADOR' ? '' : e.sucursal_id }];
    this.cargarSucursalesDe(e.tenant_id);
  }

  /** El administrador siempre tiene empresas completas. */
  cambiarTipo() {
    if (this.form.tipo === 'ADMINISTRADOR') this.form.alcances.forEach((f) => (f.sucursal_id = ''));
  }

  agregarAlcance() {
    const tenant = this.form.alcances[this.form.alcances.length - 1]?.tenant_id ?? this.empresas[0]?.id ?? '';
    this.form.alcances.push({ tenant_id: tenant, sucursal_id: '' });
    this.cargarSucursalesDe(tenant);
  }

  quitarFila(i: number) {
    this.form.alcances.splice(i, 1);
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

  guardar() {
    const f = this.form;
    this.error = '';
    if (!f.empleadoId) return void (this.error = 'Elige al colaborador.');
    if (!f.user.trim()) return void (this.error = 'Escribe el usuario.');
    if ((!f.editandoId || f.password) && f.password.length < 8) {
      return void (this.error = 'La contraseña debe tener al menos 8 caracteres.');
    }
    const alcances = f.alcances
      .filter((a) => a.tenant_id)
      .map((a) => ({ tenant_id: a.tenant_id, sucursal_id: f.tipo === 'ADMINISTRADOR' ? null : a.sucursal_id || null }));
    if (!alcances.length) {
      return void (this.error = f.tipo === 'ADMINISTRADOR'
        ? 'Agrega al menos una empresa que administre.'
        : 'Agrega al menos una empresa o sucursal a supervisar.');
    }
    const jefes = Object.keys(f.jefes).filter((k) => f.jefes[k]);
    if (this.esSuperadmin && f.tipo === 'SUPERVISOR' && !jefes.length) {
      return void (this.error = 'Elige al menos un administrador a cargo del supervisor.');
    }
    if (this.esSuperadmin && f.tipo === 'ADMINISTRADOR' && (!f.limite || f.limite < 1)) {
      return void (this.error = 'Indica el tope de colaboradores por sucursal.');
    }

    this.guardando = true;
    this.accesos
      .asignarAcceso(f.empleadoId, {
        tipo: f.tipo,
        user: f.user.trim(),
        alcances,
        ...(this.esSuperadmin && f.tipo === 'SUPERVISOR' && { jefes }),
        ...(this.esSuperadmin && f.tipo === 'ADMINISTRADOR' && { plan: f.plan, limite_empleados: Number(f.limite) }),
        ...(f.password && { password: f.password }),
      })
      .subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarForm = false;
          this.toast(f.editandoId ? 'Acceso actualizado' : `Acceso de ${this.textoTipo(f.tipo).toLowerCase()} creado`, 'success');
          this.cargar();
        },
        error: (err) => {
          this.guardando = false;
          this.error = this.mensaje(err);
        },
      });
  }

  // ── Acciones por renglón ──────────────────────────────────

  /** El acceso no se borra: se suspende (conserva usuario) o se reactiva. */
  async cambiarAcceso(c: Supervisor) {
    const activar = c.acceso_activo === false;
    const ok = await this.confirmar(
      activar ? 'Reactivar acceso' : 'Suspender acceso',
      activar
        ? `${c.nombre_completo} podrá volver a entrar al panel con su usuario "${c.user}".`
        : `${c.nombre_completo} ya no podrá entrar al panel. Sigue activo como colaborador, puede checar y conserva su usuario para reactivarlo después.`,
      activar ? 'Reactivar' : 'Suspender',
    );
    if (!ok) return;
    this.accesos.cambiarAcceso(c.id, activar).subscribe({
      next: () => {
        this.toast(activar ? 'Acceso reactivado' : 'Acceso suspendido', 'success');
        this.cargar();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  /** Inactiva o reactiva al colaborador (no checa ni entra; su historial se conserva). */
  async cambiarEstatus(c: Supervisor) {
    const activar = !estaActivo(c.estatus);
    const ok = await this.confirmar(
      activar ? 'Reactivar colaborador' : 'Inactivar colaborador',
      activar
        ? `${c.nombre_completo} volverá a estar activo.`
        : `${c.nombre_completo} quedará inactivo: no podrá checar ni entrar al panel. Su historial se conserva y puedes reactivarlo cuando quieras.`,
      activar ? 'Reactivar' : 'Inactivar',
    );
    if (!ok) return;
    this.empleadosService.cambiarEstatus(c.id, activar).subscribe({
      next: () => {
        this.toast(activar ? 'Colaborador reactivado' : 'Colaborador inactivado', 'success');
        this.cargar();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  async abrirHistorial(c: Supervisor) {
    const modal = await this.modalCtrl.create({
      component: HistorialAsistenciasModalComponent,
      cssClass: 'modal-historial',
      componentProps: { empleado: c },
    });
    await modal.present();
  }

  /** Alta de un colaborador nuevo con usuario (queda como supervisor de su sucursal). */
  async registrarEmpleado() {
    const modal = await this.modalCtrl.create({ component: AgregarEmpleadoSuperadminComponent, mode: 'ios' });
    await modal.present();
    const { role } = await modal.onWillDismiss();
    if (role === 'confirm') this.cargar();
  }

  /** Datos personales (nombre, CURP, salario, foto...) con el formulario del superadmin. */
  async editarDatos(c: Supervisor) {
    this.empleadosService.getEmpleadoById(c.id).subscribe({
      next: async (empleado) => {
        const modal = await this.modalCtrl.create({
          component: EditarEmpleadoSuperadminComponent,
          mode: 'ios',
          componentProps: { empleadoData: empleado },
        });
        await modal.present();
        const { data, role } = await modal.onWillDismiss();
        if (role !== 'confirm' || !data) return;
        let payload: any;
        if (data.nuevaFoto) {
          payload = new FormData();
          Object.keys(data).forEach((k) => {
            if (k === 'nuevaFoto') payload.append('foto', data.nuevaFoto, 'perfil_actualizado.jpg');
            else if (data[k] !== undefined && data[k] !== null) payload.append(k, data[k]);
          });
        } else {
          const { nuevaFoto, ...limpios } = data;
          payload = limpios;
        }
        this.empleadosService.updateEmpleado(c.id, payload).subscribe({
          next: () => {
            this.toast('Datos actualizados', 'success');
            this.cargar();
          },
          error: (err) => this.toast(this.mensaje(err), 'danger'),
        });
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  // ── Utilidades ────────────────────────────────────────────

  private async confirmar(header: string, message: string, textoOk: string): Promise<boolean> {
    const alerta = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: textoOk, role: 'confirm', cssClass: 'alert-button-cancel-red' },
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
