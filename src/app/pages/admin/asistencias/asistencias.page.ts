import { Component, OnInit } from '@angular/core';
import { ExportacionesService } from 'src/app/services/exportaciones';
import { PlanActual, PlanesService } from 'src/app/services/planes';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonContent, IonSpinner, ModalController, ToastController } from '@ionic/angular/standalone';

import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { ResumenAsistenciasComponent } from 'src/app/components/resumen-asistencias/resumen-asistencias.component';
import { RegistrarIncidenciaModalComponent } from 'src/app/components/modals/registrar-incidencia-modal/registrar-incidencia-modal.component';
import { VerIncidenciaModalComponent } from 'src/app/components/modals/ver-indicencia-modal/ver-indicencia-modal.component';
import { CorregirAsistenciaModalComponent } from 'src/app/components/modals/corregir-asistencia-modal/corregir-asistencia-modal.component';
import {
  AsistenciasService,
  DiaAsistencia,
  ResumenAsistencias,
  rangoMesActual,
  rangoUltimosDias,
} from 'src/app/services/asistencias';
import { AuthService } from 'src/app/services/auth';
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { Empresa, Empresas as EmpresasService } from 'src/app/services/empresas';
import { Sucursal, SucursalesService } from 'src/app/services/sucursales';

type Preset = 'hoy' | '7' | '15' | 'mes' | null;

@Component({
  selector: 'app-asistencias',
  templateUrl: './asistencias.page.html',
  styleUrls: ['./asistencias.page.scss'],
  standalone: true,
  imports: [IonContent, IonSpinner, CommonModule, FormsModule, AppHeaderComponent, ResumenAsistenciasComponent],
})
export class AsistenciasPage implements OnInit {
  esSuperadmin = false;
  veTodaLaEmpresa = false;
  cargando = false;
  error = '';

  desde = '';
  hasta = '';
  preset: Preset = '7';

  empresaId = '';
  sucursalId = '';
  empleadoId = '';

  empresas: Empresa[] = [];
  sucursales: Sucursal[] = [];
  empleados: Empleado[] = [];

  resumen: ResumenAsistencias | null = null;

  constructor(
    private asistenciasService: AsistenciasService,
    private authService: AuthService,
    private empleadosService: EmpleadosService,
    private empresasService: EmpresasService,
    private sucursalesService: SucursalesService,
    private modalCtrl: ModalController,
    private toastCtrl: ToastController,
    private exportaciones: ExportacionesService,
    private planesService: PlanesService,
  ) {}

  plan: PlanActual = { tenant_id: null, plan: null, nombre: null, limite_empleados: null, funciones: { incidencias: true, horasExtra: true, nomina: true } };

  exportando: '' | 'resumen' | 'checadas' = '';

  /** Descarga en CSV (Excel) lo que se está viendo: mismo periodo, empresa, sucursal y colaborador. */
  async exportar(tipo: 'resumen' | 'checadas') {
    if (!this.desde || !this.hasta || this.exportando) return;
    this.exportando = tipo;
    const filtros = {
      desde: this.desde,
      hasta: this.hasta,
      tenant_id: this.esSuperadmin ? this.empresaId || undefined : undefined,
      sucursal_id: this.esSuperadmin ? this.sucursalId || undefined : undefined,
      empleado_id: this.empleadoId || undefined,
    };
    try {
      await (tipo === 'resumen' ? this.exportaciones.resumen(filtros) : this.exportaciones.checadas(filtros));
    } catch (err: any) {
      let mensaje = 'No se pudo exportar';
      try {
        const texto = await (err?.error as Blob)?.text?.();
        const m = texto && JSON.parse(texto)?.message;
        if (m) mensaje = Array.isArray(m) ? m.join('. ') : m;
      } catch {}
      const t = await this.toastCtrl.create({ message: mensaje, color: 'danger', duration: 3000, position: 'top' });
      await t.present();
    } finally {
      this.exportando = '';
    }
  }

  ngOnInit() {
    this.planesService.actual().subscribe({ next: (p) => (this.plan = p) });
    this.esSuperadmin = this.authService.esSuperadmin();
    this.veTodaLaEmpresa = this.authService.veTodaLaEmpresa();
    this.aplicarPreset('7', false);

    if (this.esSuperadmin) {
      this.empresasService.getEmpresas().subscribe({ next: (e) => (this.empresas = e) });
      this.sucursalesService.getSucursales().subscribe({ next: (s) => (this.sucursales = s) });
    }
    // El backend ya devuelve solo el personal visible para el rol
    this.empleadosService.getEmpleados().subscribe({ next: (e) => (this.empleados = e) });

    this.cargar();
  }

  get sucursalesFiltradas(): Sucursal[] {
    return this.empresaId ? this.sucursales.filter((s) => s.tenant_id === this.empresaId) : this.sucursales;
  }

  get empleadosFiltrados(): Empleado[] {
    return this.empleados.filter(
      (e) =>
        (!this.empresaId || e.tenant_id === this.empresaId) &&
        (!this.sucursalId || e.sucursal_id === this.sucursalId),
    );
  }

  aplicarPreset(preset: Exclude<Preset, null>, recargar = true) {
    const rango =
      preset === 'hoy' ? rangoUltimosDias(1)
      : preset === '7' ? rangoUltimosDias(7)
      : preset === '15' ? rangoUltimosDias(15)
      : rangoMesActual();
    this.preset = preset;
    this.desde = rango.desde;
    this.hasta = rango.hasta;
    if (recargar) this.cargar();
  }

  cambioFechas() {
    this.preset = null;
    this.cargar();
  }

  cambioEmpresa() {
    this.sucursalId = '';
    this.empleadoId = '';
    this.cargar();
  }

  cambioSucursal() {
    this.empleadoId = '';
    this.cargar();
  }

  cargar() {
    if (!this.desde || !this.hasta) return;
    if (this.desde > this.hasta) {
      this.error = 'La fecha inicial no puede ser posterior a la final.';
      return;
    }

    this.cargando = true;
    this.error = '';
    this.asistenciasService
      .getResumen({
        desde: this.desde,
        hasta: this.hasta,
        tenant_id: this.esSuperadmin ? this.empresaId : undefined,
        sucursal_id: this.esSuperadmin ? this.sucursalId : undefined,
        empleado_id: this.empleadoId,
      })
      .subscribe({
        next: (data) => {
          this.resumen = data;
          this.cargando = false;
        },
        error: (err) => {
          const mensaje = err?.error?.message;
          this.error = Array.isArray(mensaje) ? mensaje.join('. ') : mensaje || 'No se pudo cargar el resumen.';
          this.resumen = null;
          this.cargando = false;
        },
      });
  }

  async abrirModalIncidencia(empleado: DiaAsistencia['empleado']) {
    const modal = await this.modalCtrl.create({
      component: RegistrarIncidenciaModalComponent,
      mode: 'ios',
      componentProps: { empleadoData: empleado },
    });
    await modal.present();
    await modal.onDidDismiss();
    this.cargar();
  }

  /** Corregir un día de la tabla, o capturar uno sin checadas si no se pasa día. */
  async abrirCorreccion(dia: DiaAsistencia | null = null) {
    const modal = await this.modalCtrl.create({
      component: CorregirAsistenciaModalComponent,
      cssClass: 'modal-historial',
      componentProps: dia
        ? { empleado: dia.empleado, fecha: dia.fecha }
        : { empleados: this.empleadosFiltrados, fecha: this.hasta },
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.cambios) this.cargar();
  }

  async abrirModalVerIncidencia(incidencia: any) {
    const modal = await this.modalCtrl.create({
      component: VerIncidenciaModalComponent,
      mode: 'ios',
      componentProps: { incidenciaData: incidencia },
    });
    await modal.present();
  }
}
