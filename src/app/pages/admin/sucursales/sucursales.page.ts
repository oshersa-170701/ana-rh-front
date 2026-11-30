import { Component, OnInit } from '@angular/core';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { estaActivo, FiltroEstado, filtrarLista } from 'src/app/utils/filtro-personas';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { 
  IonContent, 
  IonButton, 
  IonIcon,
  ModalController,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { AppHeaderComponent } from "src/app/components/app-header/app-header.component";
import { Sucursal, SucursalesService } from 'src/app/services/sucursales'; // 👈 Asegúrate que apunte aquí
import { addIcons } from 'ionicons';
import { addOutline, createOutline, banOutline, refreshOutline, checkmarkCircleOutline, alertCircleOutline } from 'ionicons/icons';
import { AgregarSucursalComponent } from 'src/app/components/modals/agregar-sucursal/agregar-sucursal.component';
import { EditarSucursalComponent } from 'src/app/components/modals/editar-sucursal/editar-sucursal.component';

@Component({
  selector: 'app-sucursales',
  templateUrl: './sucursales.page.html',
  styleUrls: ['./sucursales.page.scss'],
  standalone: true,
  imports: [FiltroBusquedaComponent, 
    IonContent,
    IonButton,
    IonIcon,
    CommonModule,
    FormsModule,
    AppHeaderComponent
  ],
  providers: [ModalController, ToastController, AlertController]
})
export class SucursalesPage implements OnInit {
  sucursales: Sucursal[] = [];
  busqueda = '';
  estado: FiltroEstado = 'activos';
  readonly estaActivo = estaActivo;

  get visibles(): Sucursal[] {
    return filtrarLista(this.sucursales, this.busqueda, this.estado, {
      activo: (s) => s.activo !== false,
      campos: (s) => [s.nombre, s.direccion, s.empresa?.nombre],
    });
  }

  constructor(
    private sucursalesService: SucursalesService,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController,
    private modalCtrl: ModalController
  ) {
    addIcons({ addOutline, createOutline, banOutline, refreshOutline, checkmarkCircleOutline, alertCircleOutline });
  }

  ngOnInit() {
    this.cargarSucursales();
  }

  cargarSucursales() {
    this.sucursalesService.getSucursales().subscribe({
      next: (data) => {
        this.sucursales = data;
      },
      error: (err) => {
        console.error('Error al traer las sucursales de NestJS:', err);
      }
    });
  }

  async mostrarToast(mensaje: string, color: 'success' | 'danger', icono: string) {
    const toast = await this.toastCtrl.create({
      message: mensaje,
      duration: 3000,
      position: 'top',
      color: color,
      icon: icono,
      buttons: [{ text: 'OK', role: 'cancel' }]
    });
    await toast.present();
  }
  async abrirModalAgregar() {
  const modal = await this.modalCtrl.create({
    component: AgregarSucursalComponent,
    mode: 'ios'
  });

  await modal.present();

  const { data, role } = await modal.onWillDismiss();

  if (role === 'confirm' && data) {
    this.sucursalesService.createSucursal(data).subscribe({
      next: (res) => {
        this.mostrarToast('Sucursal guardada correctamente.', 'success', 'checkmark-circle-outline');
        this.cargarSucursales(); 
      },
      error: (err) => {
        console.error(err);
        this.mostrarToast('Error al guardar la sucursal.', 'danger', 'alert-circle-outline');
      }
    });
  }
}
async abrirModalEditar(sucursal: Sucursal) {
    const modal = await this.modalCtrl.create({
      component: EditarSucursalComponent,
      componentProps: { sucursalData: sucursal },
      mode: 'ios'
    });

    await modal.present();

    const { data, role } = await modal.onWillDismiss();

    if (role === 'confirm' && data && sucursal.id) {
      this.sucursalesService.updateSucursal(sucursal.id, data).subscribe({
        next: (res) => {
          this.mostrarToast('Sucursal actualizada con éxito.', 'success', 'checkmark-circle-outline');
          this.cargarSucursales(); 
        },
        error: (err) => {
          console.error(err);
          this.mostrarToast('Error al actualizar la sucursal.', 'danger', 'alert-circle-outline');
        }
      });
    }
  }
  /** Nunca se borra: la sucursal se inactiva o se reactiva. */
  async cambiarEstado(sucursal: Sucursal) {
    if (!sucursal.id) return;
    const activar = sucursal.activo === false;
    const alert = await this.alertCtrl.create({
      header: activar ? 'Reactivar sucursal' : 'Inactivar sucursal',
      subHeader: `Sucursal: ${sucursal.nombre}`,
      message: activar
        ? 'La sucursal volverá a aparecer en los selectores.'
        : 'La sucursal dejará de aparecer en los selectores. Solo se puede inactivar si no tiene colaboradores activos.',
      mode: 'ios',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: activar ? 'Reactivar' : 'Inactivar',
          role: activar ? 'confirm' : 'destructive',
          handler: () => {
            this.sucursalesService.cambiarEstado(sucursal.id!, activar).subscribe({
              next: () => {
                this.mostrarToast(activar ? 'Sucursal reactivada.' : 'Sucursal inactivada.', 'success', 'checkmark-circle-outline');
                this.cargarSucursales();
              },
              error: (err) => {
                const msg = err.error?.message || 'No se pudo cambiar el estado de la sucursal.';
                this.mostrarToast(Array.isArray(msg) ? msg.join('. ') : msg, 'danger', 'alert-circle-outline');
              }
            });
          }
        }
      ]
    });
    await alert.present();
  }
}