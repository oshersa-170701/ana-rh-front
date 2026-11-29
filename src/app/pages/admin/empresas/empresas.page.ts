import { ArchivoUrlPipe } from 'src/app/pipes/archivo-url.pipe';
import { Component, OnInit } from '@angular/core';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { estaActivo, FiltroEstado, filtrarLista } from 'src/app/utils/filtro-personas';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { 
  IonContent, 
  IonButton, 
  IonIcon, 
  IonBadge,
  ModalController,
  ToastController,
  AlertController // ✨ 1. Importamos el AlertController desde standalone
} from '@ionic/angular/standalone'; 
import { AppHeaderComponent } from "src/app/components/app-header/app-header.component";
import { Empresa, Empresas } from 'src/app/services/empresas';
import { addIcons } from 'ionicons';
import { addOutline, createOutline, banOutline, refreshOutline, checkmarkCircleOutline, alertCircleOutline } from 'ionicons/icons';
import { AgregarEmpresaComponent } from 'src/app/components/modals/agregar-empresa/agregar-empresa.component';
import { EditarEmpresaComponent } from 'src/app/components/modals/editar-empresa/editar-empresa.component';

@Component({
  selector: 'app-empresas',
  templateUrl: './empresas.page.html',
  styleUrls: ['./empresas.page.scss'],
  standalone: true,
  imports: [FiltroBusquedaComponent, ArchivoUrlPipe, 
    IonContent,
    IonButton,
    IonIcon,
    IonBadge,
    CommonModule,
    FormsModule,
    AppHeaderComponent
  ],
  // ✨ 2. Agregamos AlertController a los proveedores locales
  providers: [ModalController, ToastController, AlertController] 
})
export class EmpresasPage implements OnInit {
  empresas: Empresa[] = [];
  busqueda = '';
  estado: FiltroEstado = 'activos';
  readonly estaActivo = estaActivo;

  get visibles(): Empresa[] {
    return filtrarLista(this.empresas, this.busqueda, this.estado, {
      activo: (e) => estaActivo(e.estatus),
      campos: (e) => [e.nombre, e.rfc],
    });
  }

  // ✨ 3. Inyectamos alertCtrl en el constructor
  constructor(
    private empresasService: Empresas, 
    private modalCtrl: ModalController,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController 
  ) {
    addIcons({ addOutline, createOutline, banOutline, refreshOutline, checkmarkCircleOutline, alertCircleOutline });
  }

  ngOnInit() {
    this.cargarEmpresas();
  }

  cargarEmpresas() {
    this.empresasService.getEmpresas().subscribe({
      next: (data) => {
        this.empresas = data;
      },
      error: (err) => {
        console.error('Error al traer las empresas de NestJS:', err);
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
      component: AgregarEmpresaComponent,
      cssClass: 'custom-modal-class',
      mode: 'ios'
    });

    await modal.present();

    const { data, role } = await modal.onWillDismiss();

    if (role === 'confirm' && data) {
      this.empresasService.createEmpresa(data).subscribe({
        next: (res) => {
          this.mostrarToast('Empresa registrada con éxito.', 'success', 'checkmark-circle-outline');
          this.cargarEmpresas(); 
        },
        error: (err) => {
          console.error('Error al guardar:', err);
          const msg = err.error?.message || 'No se pudo registrar la empresa.';
          this.mostrarToast(msg, 'danger', 'alert-circle-outline');
        }
      });
    }
  }

  async abrirModalEditar(empresa: Empresa) {
    const modal = await this.modalCtrl.create({
      component: EditarEmpresaComponent,
      componentProps: { empresaData: empresa },
      mode: 'ios'
    });

    await modal.present();

    const { data, role } = await modal.onWillDismiss();

    if (role === 'confirm' && data && empresa.id) {
      this.empresasService.updateEmpresa(empresa.id, data).subscribe({
        next: (res) => {
          this.mostrarToast('Empresa actualizada con éxito.', 'success', 'checkmark-circle-outline');
          this.cargarEmpresas(); 
        },
        error: (err) => {
          console.error('Error al actualizar:', err);
          const msg = err.error?.message || 'No se pudo actualizar la empresa. Verifica los datos ingresados.';
          this.mostrarToast(msg, 'danger', 'alert-circle-outline');
        }
      });
    }
  }

  /** Nunca se borra: la empresa se inactiva o se reactiva. */
  async cambiarEstatus(empresa: Empresa) {
    if (!empresa.id) return;
    const activar = !estaActivo(empresa.estatus);
    const alert = await this.alertCtrl.create({
      header: activar ? 'Reactivar empresa' : 'Inactivar empresa',
      subHeader: `Empresa: ${empresa.nombre}`,
      message: activar
        ? 'La empresa volverá a estar activa.'
        : 'La empresa quedará inactiva. Su información e historial se conservan y puedes reactivarla cuando quieras.',
      mode: 'ios',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: activar ? 'Reactivar' : 'Inactivar',
          role: activar ? 'confirm' : 'destructive',
          handler: () => {
            this.empresasService.cambiarEstatus(empresa.id!, activar).subscribe({
              next: () => {
                this.mostrarToast(activar ? 'Empresa reactivada.' : 'Empresa inactivada.', 'success', 'checkmark-circle-outline');
                this.cargarEmpresas();
              },
              error: (err) => {
                const msg = err.error?.message || 'No se pudo cambiar el estatus de la empresa.';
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