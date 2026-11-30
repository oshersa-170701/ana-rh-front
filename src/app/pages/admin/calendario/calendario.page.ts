import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AlertController, IonContent, IonSpinner, ToastController } from '@ionic/angular/standalone';
import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { AuthService } from 'src/app/services/auth';
import {
  CalendarioService,
  DiaInhabil,
  ExcepcionCalendario,
  TIPOS_EXCEPCION,
  TipoExcepcion,
  TipoInhabil,
} from 'src/app/services/calendario';
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { Empresa, Empresas as EmpresasService } from 'src/app/services/empresas';
import { Horario, HorariosService } from 'src/app/services/horarios';
import { Sucursal, SucursalesService } from 'src/app/services/sucursales';
import { fechaLocalISO } from 'src/app/services/asistencias';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { estaActivo, FiltroEstado, filtrarEmpleados } from 'src/app/utils/filtro-personas';

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return fechaLocalISO(d);
}

@Component({
  selector: 'app-calendario',
  templateUrl: './calendario.page.html',
  styleUrls: ['./calendario.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonSpinner, AppHeaderComponent, FiltroBusquedaComponent],
})
export class CalendarioPage implements OnInit {
  readonly tiposExcepcion = TIPOS_EXCEPCION;
  readonly hoy = fechaLocalISO();
  esSuperadmin = false;
  /** Superadmin, administrador o supervisor de empresa: maneja días de toda la empresa. */
  veTodaLaEmpresa = false;

  empresas: Empresa[] = [];
  sucursales: Sucursal[] = [];
  empleados: Empleado[] = [];
  horarios: Horario[] = [];

  // ── Días inhábiles ──
  anio = new Date().getFullYear();
  empresaId = '';
  inhabiles: DiaInhabil[] = [];
  cargandoInhabiles = false;
  nuevoInhabil = { fecha: '', nombre: '', tipo: 'CIERRE' as TipoInhabil, se_paga: true, sucursal_id: '' };
  errorInhabil = '';

  // ── Excepciones ──
  empleadoId = '';
  excepciones: ExcepcionCalendario[] = [];
  cargandoExcepciones = false;
  nuevaExcepcion = {
    fecha: fechaLocalISO(),
    tipo: 'DESCANSO' as TipoExcepcion,
    con_goce: true,
    horario_id: '',
    repone_fecha: '',
    motivo: '',
  };
  errorExcepcion = '';
  guardando = false;

  constructor(
    private authService: AuthService,
    private calendarioService: CalendarioService,
    private empleadosService: EmpleadosService,
    private empresasService: EmpresasService,
    private sucursalesService: SucursalesService,
    private horariosService: HorariosService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {}

  ngOnInit() {
    this.esSuperadmin = this.authService.esSuperadmin();
    this.veTodaLaEmpresa = this.authService.veTodaLaEmpresa();
    if (this.esSuperadmin) {
      this.empresasService.getEmpresas().subscribe({
        next: (e) => {
          this.empresas = e;
          if (!this.empresaId && e[0]?.id) {
            this.empresaId = e[0].id;
            this.cargarInhabiles();
          }
        },
      });
      this.sucursalesService.getSucursales().subscribe({ next: (s) => (this.sucursales = s) });
    } else {
      // Empresa activa; quien ve toda la empresa elige entre sus sucursales
      this.empresaId = this.authService.getTenantId() || '';
      this.nuevoInhabil.sucursal_id = this.authService.getSucursalId() || '';
      if (this.veTodaLaEmpresa && this.empresaId) {
        this.empleadosService.getSucursalesByTenant(this.empresaId).subscribe({
          next: (s) => (this.sucursales = s),
        });
      }
      this.cargarInhabiles();
    }
    this.empleadosService.getEmpleados().subscribe({
      next: (e) => (this.empleados = e.filter((x) => !!x.sucursal_id)),
    });
    this.horariosService.listar().subscribe({ next: (h) => (this.horarios = h) });
  }

  busquedaEmpleado = '';
  estadoEmpleado: FiltroEstado = 'activos';
  readonly estaActivo = estaActivo;

  /** Colaboradores del selector (búsqueda + activos/inactivos); conserva el elegido. */
  get empleadosVisibles(): Empleado[] {
    const deEmpresa = this.esSuperadmin && this.empresaId
      ? this.empleados.filter((e) => e.tenant_id === this.empresaId)
      : this.empleados;
    const lista = filtrarEmpleados(deEmpresa, this.busquedaEmpleado, this.estadoEmpleado);
    const elegido = this.empleados.find((e) => e.id === this.empleadoId);
    return elegido && !lista.includes(elegido) ? [elegido, ...lista] : lista;
  }

  // ── Días inhábiles ────────────────────────────────────────

  get sucursalesDeEmpresa(): Sucursal[] {
    return this.sucursales.filter((s) => s.tenant_id === this.empresaId);
  }

  cargarInhabiles() {
    if (this.esSuperadmin && !this.empresaId) return;
    this.cargandoInhabiles = true;
    this.calendarioService
      .listarInhabiles({
        desde: `${this.anio}-01-01`,
        hasta: `${this.anio}-12-31`,
        tenant_id: this.esSuperadmin ? this.empresaId : undefined,
      })
      .subscribe({
        next: (d) => {
          this.inhabiles = d;
          this.cargandoInhabiles = false;
        },
        error: () => (this.cargandoInhabiles = false),
      });
  }

  cambiarAnio(delta: number) {
    this.anio += delta;
    this.cargarInhabiles();
  }

  crearInhabil() {
    this.errorInhabil = '';
    const d = this.nuevoInhabil;
    if (!d.fecha || !d.nombre.trim()) {
      this.errorInhabil = 'Indica la fecha y el nombre.';
      return;
    }
    this.calendarioService
      .crearInhabil({
        fecha: d.fecha,
        nombre: d.nombre.trim(),
        tipo: d.tipo,
        se_paga: d.se_paga,
        ...(this.esSuperadmin && { tenant_id: this.empresaId }),
        ...(this.veTodaLaEmpresa && d.sucursal_id && { sucursal_id: d.sucursal_id }),
        // Sin sucursal elegida = toda la empresa; el supervisor de sucursal siempre registra en la suya
        ...(!this.esSuperadmin && { alcance: this.veTodaLaEmpresa && !d.sucursal_id ? 'EMPRESA' : 'SUCURSAL' }),
      })
      .subscribe({
        next: () => {
          this.nuevoInhabil = { fecha: '', nombre: '', tipo: 'CIERRE', se_paga: true, sucursal_id: d.sucursal_id };
          this.toast('Día inhábil registrado', 'success');
          this.cargarInhabiles();
        },
        error: (err) => (this.errorInhabil = this.mensaje(err)),
      });
  }

  cargarFestivos() {
    this.calendarioService.cargarFestivosOficiales(this.esSuperadmin ? this.empresaId : undefined, this.anio).subscribe({
      next: (r) => {
        this.toast(`Festivos ${this.anio}: ${r.agregados} agregados${r.omitidos ? `, ${r.omitidos} ya existían` : ''}`, 'success');
        this.cargarInhabiles();
      },
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  /** Los días de toda la empresa solo los quita quien ve toda la empresa. */
  puedeBorrarInhabil(d: DiaInhabil): boolean {
    return this.veTodaLaEmpresa || !!d.sucursal_id;
  }

  async eliminarInhabil(d: DiaInhabil) {
    if (!(await this.confirmar('Quitar día inhábil', `¿Quitar "${d.nombre}" del ${d.fecha}?`))) return;
    this.calendarioService.eliminarInhabil(d.id).subscribe({
      next: () => this.cargarInhabiles(),
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  // ── Excepciones ───────────────────────────────────────────

  get empleadoSeleccionado(): Empleado | undefined {
    return this.empleados.find((e) => e.id === this.empleadoId);
  }

  get horariosDelEmpleado(): Horario[] {
    const e = this.empleadoSeleccionado;
    return e ? this.horarios.filter((h) => h.sucursal_id === e.sucursal_id) : [];
  }

  get ayudaTipo(): string {
    return this.tiposExcepcion.find((t) => t.valor === this.nuevaExcepcion.tipo)?.ayuda ?? '';
  }

  textoTipo(tipo: TipoExcepcion): string {
    return this.tiposExcepcion.find((t) => t.valor === tipo)?.texto ?? tipo;
  }

  cargarExcepciones() {
    if (!this.empleadoId) {
      this.excepciones = [];
      return;
    }
    this.cargandoExcepciones = true;
    // Ventana amplia: 90 días atrás y 180 adelante
    this.calendarioService
      .listarExcepciones(this.empleadoId, sumarDias(this.hoy, -90), sumarDias(this.hoy, 180))
      .subscribe({
        next: (x) => {
          this.excepciones = x;
          this.cargandoExcepciones = false;
        },
        error: () => (this.cargandoExcepciones = false),
      });
  }

  crearExcepcion() {
    this.errorExcepcion = '';
    const x = this.nuevaExcepcion;
    if (!this.empleadoId) {
      this.errorExcepcion = 'Selecciona al colaborador.';
      return;
    }
    if (x.motivo.trim().length < 10) {
      this.errorExcepcion = 'Explica el motivo (mínimo 10 caracteres).';
      return;
    }
    if (x.tipo === 'TURNO_ESPECIAL' && !x.horario_id) {
      this.errorExcepcion = 'Elige el horario del turno especial.';
      return;
    }
    if (x.tipo === 'REPOSICION' && !x.repone_fecha) {
      this.errorExcepcion = 'Indica la fecha de la falta que se repone.';
      return;
    }
    this.guardando = true;
    this.calendarioService
      .crearExcepcion({
        empleado_id: this.empleadoId,
        fecha: x.fecha,
        tipo: x.tipo,
        motivo: x.motivo.trim(),
        ...(x.tipo === 'DESCANSO' && { con_goce: x.con_goce }),
        ...(x.tipo !== 'DESCANSO' && x.horario_id && { horario_id: x.horario_id }),
        ...(x.tipo === 'REPOSICION' && { repone_fecha: x.repone_fecha }),
      })
      .subscribe({
        next: () => {
          this.guardando = false;
          this.nuevaExcepcion = { ...this.nuevaExcepcion, motivo: '', repone_fecha: '', horario_id: '' };
          this.toast('Excepción registrada', 'success');
          this.cargarExcepciones();
        },
        error: (err) => {
          this.guardando = false;
          this.errorExcepcion = this.mensaje(err);
        },
      });
  }

  async eliminarExcepcion(x: ExcepcionCalendario) {
    if (!(await this.confirmar('Quitar excepción', `¿Quitar "${this.textoTipo(x.tipo)}" del ${x.fecha}?`))) return;
    this.calendarioService.eliminarExcepcion(x.id).subscribe({
      next: () => this.cargarExcepciones(),
      error: (err) => this.toast(this.mensaje(err), 'danger'),
    });
  }

  // ── Utilidades ────────────────────────────────────────────

  fechaLegible(fecha: string): string {
    const t = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-MX', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return t.charAt(0).toUpperCase() + t.slice(1).replace(/\./g, '');
  }

  private async confirmar(header: string, message: string): Promise<boolean> {
    const alerta = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Quitar', role: 'confirm', cssClass: 'alert-button-cancel-red' },
      ],
    });
    await alerta.present();
    return (await alerta.onDidDismiss()).role === 'confirm';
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
