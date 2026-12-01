import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController, IonContent, IonSpinner, ToastController } from '@ionic/angular/standalone';
import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import {
  CatalogoPermisos,
  Permiso,
  Permisos,
  Plan,
  PlanesService,
  SucursalConPlan,
  TODOS_LOS_PERMISOS,
} from 'src/app/services/planes';

interface FormPlan {
  id: string | null;
  nombre: string;
  descripcion: string;
  precio_configuracion: number | null;
  precio_mensual: number | null;
  limite_empleados: number | null;
  funciones: Permisos;
}

interface FormAsignacion {
  plan_id: string;
  vigente_hasta: string;
  notas: string;
}

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const FORM_VACIO = (): FormPlan => ({
  id: null,
  nombre: '',
  descripcion: '',
  precio_configuracion: 0,
  precio_mensual: 0,
  limite_empleados: 25,
  funciones: { ...TODOS_LOS_PERMISOS },
});

/**
 * Planes (solo superadmin): crea los planes con sus precios, tope de
 * colaboradores y los módulos/funciones que incluyen, y asigna uno a cada
 * sucursal con su vigencia. El administrador y sus supervisores trabajan con
 * el plan de cada sucursal que manejan.
 */
@Component({
  selector: 'app-planes',
  templateUrl: './planes.page.html',
  styleUrls: ['./planes.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonSpinner, AppHeaderComponent],
})
export class PlanesPage implements OnInit {
  vista: 'planes' | 'sucursales' = 'planes';

  catalogo: CatalogoPermisos = { modulos: [], funciones: [] };
  planes: Plan[] = [];
  sucursales: SucursalConPlan[] = [];
  cargandoPlanes = true;
  cargandoSucursales = true;

  // Formulario de plan
  formAbierto = false;
  form: FormPlan = FORM_VACIO();
  guardando = false;
  errorForm = '';

  // Filtros de planes
  verInactivos = false;

  // Filtros de sucursales
  busqueda = '';
  filtroEmpresa = '';
  filtroPlan = '';

  // Asignación en edición (una sucursal a la vez)
  asignando: string | null = null;
  formAsignacion: FormAsignacion = { plan_id: '', vigente_hasta: '', notas: '' };
  errorAsignacion = '';

  constructor(
    private planesService: PlanesService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit() {
    this.planesService.catalogoPermisos().subscribe({ next: (c) => (this.catalogo = c) });
    this.cargarPlanes();
    this.cargarSucursales();
  }

  // ── Planes ─────────────────────────────────────────────────

  cargarPlanes() {
    this.cargandoPlanes = true;
    this.planesService.listar().subscribe({
      next: (p) => {
        this.planes = p;
        this.cargandoPlanes = false;
      },
      error: () => {
        this.cargandoPlanes = false;
        this.toast('No se pudieron cargar los planes', 'danger');
      },
    });
  }

  get planesVisibles(): Plan[] {
    return this.planes.filter((p) => this.verInactivos || p.activo);
  }

  get planesActivos(): Plan[] {
    return this.planes.filter((p) => p.activo);
  }

  nuevoPlan() {
    this.form = FORM_VACIO();
    this.errorForm = '';
    this.formAbierto = true;
  }

  editarPlan(p: Plan) {
    this.form = {
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion ?? '',
      precio_configuracion: Number(p.precio_configuracion),
      precio_mensual: Number(p.precio_mensual),
      limite_empleados: p.limite_empleados,
      funciones: { ...TODOS_LOS_PERMISOS, ...p.funciones },
    };
    this.errorForm = '';
    this.formAbierto = true;
  }

  cerrarForm() {
    this.formAbierto = false;
  }

  alternar(clave: Permiso) {
    this.form.funciones[clave] = !this.form.funciones[clave];
  }

  /** Nombres de lo incluido (para la tarjeta del plan). */
  incluidos(p: Plan, tipo: 'modulos' | 'funciones'): string[] {
    return this.catalogo[tipo].filter((x) => p.funciones?.[x.clave]).map((x) => x.nombre);
  }

  guardarPlan() {
    this.errorForm = '';
    const f = this.form;
    if (!f.nombre.trim()) {
      this.errorForm = 'Ponle un nombre al plan.';
      return;
    }
    if (!f.limite_empleados || f.limite_empleados < 1) {
      this.errorForm = 'El tope de colaboradores debe ser al menos 1.';
      return;
    }
    if (!this.catalogo.modulos.some((m) => f.funciones[m.clave])) {
      this.errorForm = 'Elige al menos un módulo.';
      return;
    }
    const datos = {
      nombre: f.nombre.trim(),
      descripcion: f.descripcion.trim(),
      precio_configuracion: Number(f.precio_configuracion) || 0,
      precio_mensual: Number(f.precio_mensual) || 0,
      limite_empleados: Number(f.limite_empleados),
      funciones: f.funciones,
    };
    this.guardando = true;
    const peticion = f.id ? this.planesService.actualizar(f.id, datos) : this.planesService.crear(datos);
    peticion.subscribe({
      next: () => {
        this.guardando = false;
        this.formAbierto = false;
        this.toast(f.id ? 'Plan actualizado' : 'Plan creado', 'success');
        this.cargarPlanes();
        this.cargarSucursales();
      },
      error: (err) => {
        this.guardando = false;
        this.errorForm = this.mensaje(err, 'No se pudo guardar el plan.');
      },
    });
  }

  async cambiarEstadoPlan(p: Plan) {
    const activar = !p.activo;
    const alerta = await this.alertCtrl.create({
      header: activar ? 'Reactivar plan' : 'Inactivar plan',
      message: activar
        ? `"${p.nombre}" se podrá volver a asignar a sucursales.`
        : `"${p.nombre}" ya no se podrá asignar a sucursales nuevas. Las ${p.sucursales_asignadas ?? 0} sucursales que lo tienen lo conservan.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: activar ? 'Reactivar' : 'Inactivar',
          cssClass: activar ? '' : 'alert-button-cancel-red',
          handler: () => {
            this.planesService.cambiarEstado(p.id, activar).subscribe({
              next: () => {
                this.toast(activar ? 'Plan reactivado' : 'Plan inactivado', 'success');
                this.cargarPlanes();
              },
              error: (err) => this.toast(this.mensaje(err, 'No se pudo cambiar el estado'), 'danger'),
            });
          },
        },
      ],
    });
    await alerta.present();
  }

  // ── Sucursales ─────────────────────────────────────────────

  cargarSucursales() {
    this.cargandoSucursales = true;
    this.planesService.sucursales().subscribe({
      next: (s) => {
        this.sucursales = s;
        this.cargandoSucursales = false;
      },
      error: () => {
        this.cargandoSucursales = false;
        this.toast('No se pudieron cargar las sucursales', 'danger');
      },
    });
  }

  get empresas(): { id: string; nombre: string }[] {
    const vistas = new Map<string, string>();
    for (const s of this.sucursales) vistas.set(s.tenant_id, s.empresa);
    return [...vistas.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre));
  }

  get sucursalesFiltradas(): SucursalConPlan[] {
    const q = sinAcentos(this.busqueda.trim());
    return this.sucursales.filter((s) => {
      if (this.filtroEmpresa && s.tenant_id !== this.filtroEmpresa) return false;
      if (this.filtroPlan === 'SIN' && s.plan) return false;
      if (this.filtroPlan === 'VENCIDO' && !s.plan?.vencido) return false;
      if (this.filtroPlan && !['SIN', 'VENCIDO'].includes(this.filtroPlan) && s.plan?.plan_id !== this.filtroPlan) return false;
      if (!q) return true;
      return sinAcentos(`${s.nombre} ${s.empresa} ${s.administradores ?? ''} ${s.plan?.nombre ?? ''}`).includes(q);
    });
  }

  abrirAsignacion(s: SucursalConPlan) {
    this.asignando = s.id;
    this.errorAsignacion = '';
    const actual = s.plan && this.planesActivos.some((p) => p.id === s.plan!.plan_id) ? s.plan.plan_id : '';
    this.formAsignacion = {
      plan_id: actual || (this.planesActivos[0]?.id ?? ''),
      vigente_hasta: s.plan?.vigente_hasta && !s.plan.vencido ? s.plan.vigente_hasta : '',
      notas: '',
    };
  }

  cancelarAsignacion() {
    this.asignando = null;
  }

  /** Plan elegido en el formulario de asignación (para mostrar su tope). */
  planElegido(): Plan | undefined {
    return this.planes.find((p) => p.id === this.formAsignacion.plan_id);
  }

  guardarAsignacion(s: SucursalConPlan) {
    this.errorAsignacion = '';
    if (!this.formAsignacion.plan_id) {
      this.errorAsignacion = 'Elige un plan.';
      return;
    }
    this.planesService
      .asignar(s.id, {
        plan_id: this.formAsignacion.plan_id,
        vigente_hasta: this.formAsignacion.vigente_hasta || null,
        notas: this.formAsignacion.notas.trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.asignando = null;
          this.toast(`Plan asignado a ${s.nombre}`, 'success');
          this.cargarSucursales();
          this.cargarPlanes();
        },
        error: (err) => (this.errorAsignacion = this.mensaje(err, 'No se pudo asignar el plan.')),
      });
  }

  async quitarPlan(s: SucursalConPlan) {
    const alerta = await this.alertCtrl.create({
      header: 'Quitar plan',
      message: `${s.nombre} (${s.empresa}) quedará sin plan: sin restricciones de módulos ni tope. La asignación queda en el historial.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Quitar',
          cssClass: 'alert-button-cancel-red',
          handler: () => {
            this.planesService.quitar(s.id).subscribe({
              next: () => {
                this.toast('Plan retirado', 'success');
                this.cargarSucursales();
                this.cargarPlanes();
              },
              error: (err) => this.toast(this.mensaje(err, 'No se pudo quitar el plan'), 'danger'),
            });
          },
        },
      ],
    });
    await alerta.present();
  }

  hoy(): string {
    const d = new Date();
    const dos = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  }

  private mensaje(err: any, defecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join('. ') : m || defecto;
  }

  private async toast(message: string, color: 'success' | 'danger') {
    const t = await this.toastCtrl.create({ message, color, duration: 2500, position: 'bottom' });
    await t.present();
  }
}
