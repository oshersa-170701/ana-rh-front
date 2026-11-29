import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AlertController,
  IonContent,
  IonIcon,
  IonSpinner,
  ModalController,
  ToastController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, createOutline, trashOutline } from 'ionicons/icons';
import { forkJoin } from 'rxjs';

import { AppHeaderComponent } from 'src/app/components/app-header/app-header.component';
import { HorarioFormModalComponent } from 'src/app/components/modals/horario-form-modal/horario-form-modal.component';
import { AuthService } from 'src/app/services/auth';
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { Empresa, Empresas as EmpresasService } from 'src/app/services/empresas';
import { DIAS_SEMANA, Horario, HorariosService } from 'src/app/services/horarios';
import { Sucursal, SucursalesService } from 'src/app/services/sucursales';
import { fechaLocalISO } from 'src/app/services/asistencias';

@Component({
  selector: 'app-horarios',
  templateUrl: './horarios.page.html',
  styleUrls: ['./horarios.page.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonContent, IonIcon, IonSpinner, AppHeaderComponent],
})
export class HorariosPage implements OnInit {
  readonly dias = DIAS_SEMANA;

  esSuperadmin = false;
  /** Administrador o supervisor de empresa: elige sucursal y ve la columna de sucursal. */
  veTodaLaEmpresa = false;
  cargando = true;

  empresas: Empresa[] = [];
  sucursales: Sucursal[] = [];
  empresaId = '';
  sucursalId = '';

  horarios: Horario[] = [];
  empleados: Empleado[] = [];
  /** Empleado cuyo cambio de horario se está guardando. */
  guardandoEmpleado: string | null = null;

  constructor(
    private authService: AuthService,
    private horariosService: HorariosService,
    private empleadosService: EmpleadosService,
    private empresasService: EmpresasService,
    private sucursalesService: SucursalesService,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {
    addIcons({ addOutline, createOutline, trashOutline });
  }

  ngOnInit() {
    this.esSuperadmin = this.authService.esSuperadmin();
    this.veTodaLaEmpresa = this.authService.veTodaLaEmpresa();
    if (this.esSuperadmin) {
      this.empresasService.getEmpresas().subscribe({ next: (e) => (this.empresas = e) });
      this.sucursalesService.getSucursales().subscribe({ next: (s) => (this.sucursales = s) });
    } else if (this.veTodaLaEmpresa) {
      // Empresa y sucursal activas del panel (sucursal vacía = todas)
      this.empresaId = this.authService.getTenantId() || '';
      this.sucursalId = this.authService.getSucursalId() || '';
      if (this.empresaId) {
        this.empleadosService.getSucursalesByTenant(this.empresaId).subscribe({ next: (s) => (this.sucursales = s) });
      }
    }
    this.cargar();
  }

  get sucursalesFiltradas(): Sucursal[] {
    return this.empresaId ? this.sucursales.filter((s) => s.tenant_id === this.empresaId) : this.sucursales;
  }

  /** Empleados activos del alcance visible (el backend ya limita al supervisor). */
  get empleadosVisibles(): Empleado[] {
    return this.empleados.filter(
      (e) =>
        (!this.empresaId || e.tenant_id === this.empresaId) &&
        (!this.sucursalId || e.sucursal_id === this.sucursalId),
    );
  }

  horariosDeSucursal(sucursalId: string): Horario[] {
    return this.horarios.filter((h) => h.sucursal_id === sucursalId);
  }

  cambioEmpresa() {
    this.sucursalId = '';
    this.cargar();
  }

  cargar() {
    this.cargando = true;
    forkJoin({
      horarios: this.horariosService.listar(
        this.esSuperadmin ? { tenant_id: this.empresaId, sucursal_id: this.sucursalId } : {},
      ),
      empleados: this.empleadosService.getEmpleados(),
    }).subscribe({
      next: ({ horarios, empleados }) => {
        this.horarios = horarios;
        this.empleados = empleados.filter((e) => !!e.estatus && !!e.sucursal_id);
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toast('No se pudieron cargar los horarios', 'danger');
      },
    });
  }

  hora(valor: string | null): string {
    return valor ? valor.slice(0, 5) : '';
  }

  async abrirFormulario(horario: Horario | null = null) {
    const modal = await this.modalCtrl.create({
      component: HorarioFormModalComponent,
      componentProps: {
        horario,
        sucursales: this.veTodaLaEmpresa ? this.sucursalesFiltradas : [],
        sucursalId: this.sucursalId,
      },
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.guardado) {
      this.toast(horario ? 'Horario actualizado' : 'Horario creado', 'success');
      this.cargar();
    }
  }

  async confirmarEliminar(horario: Horario) {
    const asignados = horario.empleados_asignados ?? 0;
    const alerta = await this.alertCtrl.create({
      header: 'Eliminar horario',
      message: asignados
        ? `"${horario.nombre}" está asignado a ${asignados} empleado(s); quedarán sin horario. ¿Continuar?`
        : `¿Eliminar "${horario.nombre}"?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          cssClass: 'alert-button-cancel-red',
          handler: () => {
            this.horariosService.eliminar(horario.id).subscribe({
              next: () => {
                this.toast('Horario eliminado', 'success');
                this.cargar();
              },
              error: (err) => this.toast(err?.error?.message || 'No se pudo eliminar', 'danger'),
            });
          },
        },
      ],
    });
    await alerta.present();
  }

  /** Fecha desde la que aplican los cambios de horario (los días anteriores no cambian). */
  aplicarDesde = fechaLocalISO();
  readonly hoy = fechaLocalISO();

  asignar(empleado: Empleado, horarioId: string) {
    const nuevo = horarioId || null;
    const anterior = empleado.horario_id ?? null;
    if (nuevo === anterior) return;
    const desde = this.aplicarDesde || this.hoy;

    this.guardandoEmpleado = empleado.id!;
    this.horariosService.asignar(empleado.id!, nuevo, desde).subscribe({
      next: () => {
        // Si aplica en el futuro, hoy sigue vigente el horario anterior
        empleado.horario_id = desde <= this.hoy ? nuevo : anterior;
        if (desde > this.hoy) this.toast(`Cambio programado a partir del ${desde}`, 'success');
        this.guardandoEmpleado = null;
        this.toast(nuevo ? 'Horario asignado' : 'Horario retirado', 'success');
        // Refresca el conteo de asignados por horario
        this.horariosService
          .listar(this.esSuperadmin ? { tenant_id: this.empresaId, sucursal_id: this.sucursalId } : {})
          .subscribe((h) => (this.horarios = h));
      },
      error: (err) => {
        empleado.horario_id = anterior;
        this.guardandoEmpleado = null;
        this.toast(err?.error?.message || 'No se pudo asignar el horario', 'danger');
      },
    });
  }

  private async toast(message: string, color: 'success' | 'danger') {
    const t = await this.toastCtrl.create({ message, color, duration: 2200, position: 'top' });
    await t.present();
  }
}
