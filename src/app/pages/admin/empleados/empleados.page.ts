import { ImagenSeguraPipe } from 'src/app/pipes/imagen-segura.pipe';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { 
  IonContent, 
  IonButton, 
  IonIcon,
  IonBadge,
  ModalController,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { AppHeaderComponent } from "src/app/components/app-header/app-header.component";
import { Empleado, EmpleadosService } from 'src/app/services/empleados';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { estaActivo, FiltroEstado, filtrarEmpleados } from 'src/app/utils/filtro-personas';
import { addIcons } from 'ionicons';
import { addOutline, createOutline, banOutline, refreshOutline, checkmarkCircleOutline, alertCircleOutline, timeOutline } from 'ionicons/icons';
import { HistorialAsistenciasModalComponent } from 'src/app/components/modals/historial-asistencias-modal/historial-asistencias-modal.component';

// ✨ IMPORTAMOS EL NUEVO COMPONENTE EXCLUSIVO PARA SUPERADMIN
import { AgregarEmpleadoSuperadminComponent } from 'src/app/components/modals/agregar-empleado-superadmin/agregar-empleado-superadmin.component';
import { EditarEmpleadoSuperadminComponent } from 'src/app/components/modals/editar-empleado-superadmin/editar-empleado-superadmin.component';

@Component({
  selector: 'app-empleados',
  templateUrl: './empleados.page.html',
  styleUrls: ['./empleados.page.scss'],
  standalone: true,
  imports: [ImagenSeguraPipe, FiltroBusquedaComponent, 
    IonContent,
    IonButton,
    IonIcon,
    IonBadge,
    CommonModule,
    FormsModule,
    AppHeaderComponent
  ],
  providers: [ModalController, ToastController, AlertController]
})
export class EmpleadosPage implements OnInit {
  empleados: Empleado[] = [];
  busqueda = '';
  estado: FiltroEstado = 'activos';
  readonly estaActivo = estaActivo;

  get visibles(): Empleado[] {
    return filtrarEmpleados(this.empleados, this.busqueda, this.estado);
  }

  constructor(
    private empleadosService: EmpleadosService,
    private toastCtrl: ToastController,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController
  ) {
    addIcons({ addOutline, createOutline, banOutline, refreshOutline, checkmarkCircleOutline, alertCircleOutline, timeOutline });
  }

  ngOnInit() {
    this.cargarEmpleados();
  }

 cargarEmpleados() {
    this.empleadosService.getEmpleados().subscribe({
      next: (data) => {
        // 🎯 FILTRO INTELIGENTE: Solo conserva empleados que posean credenciales de ingreso (user y hash)
        this.empleados = data.filter(emp => emp.user);
      },
      error: (err) => {
        console.error('Error al traer los empleados de NestJS:', err);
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

  // ✨ LOGICA IMPLEMENTADA: Abre el modal del Superadmin de manera limpia
  async abrirModalAgregar() {
    const modal = await this.modalCtrl.create({
      component: AgregarEmpleadoSuperadminComponent,
      mode: 'ios', // Mantenemos la estética limpia deslizando desde abajo
      cssClass: 'custom-modal-class' // Por si tienes estilos globales aplicados
    });

    await modal.present();

    const { role } = await modal.onWillDismiss();

    // Si el modal ejecutó un dismiss exitoso, refrescamos la tabla reactiva
    if (role === 'confirm') {
      this.cargarEmpleados();
    }
  }

 // ✨ 2. IMPLEMENTACIÓN COMPLETA DE LA LÓGICA DE EDICIÓN
  async abrirHistorial(empleado: Empleado) {
    const modal = await this.modalCtrl.create({
      component: HistorialAsistenciasModalComponent,
      cssClass: 'modal-historial',
      componentProps: { empleado },
    });
    await modal.present();
  }

  async abrirModalEditar(empleado: Empleado) {
    const modal = await this.modalCtrl.create({
      component: EditarEmpleadoSuperadminComponent,
      mode: 'ios',
      componentProps: {
        empleadoData: empleado 
      }
    });

    await modal.present();

    const { data, role } = await modal.onWillDismiss();

    if (role === 'confirm' && data) {
      
      let payload: any;

      // ✨ DETECCIÓN INTELIGENTE DE CAMBIO DE FOTO:
      if (data.nuevaFoto) {
        // Si hay una foto nueva seleccionada, construimos un FormData multipart
        const formData = new FormData();
        
        Object.keys(data).forEach(key => {
          if (key === 'nuevaFoto') {
            formData.append('foto', data.nuevaFoto, 'perfil_actualizado.jpg');
          } else if (data[key] !== undefined && data[key] !== null) {
            formData.append(key, data[key]);
          }
        });
        payload = formData;
      } else {
        // Si no se cambió la foto, removemos la variable fantasma para que no truene el DTO
        const { nuevaFoto, ...datosLimpios } = data;
        payload = datosLimpios;
      }

      // Envia el payload limpio (JSON o FormData) a tu servicio
      this.empleadosService.updateEmpleado(empleado.id!, payload).subscribe({
        next: (res) => {
          this.mostrarToast('Empleado actualizado con éxito 🎉', 'success', 'checkmark-circle-outline');
          this.cargarEmpleados();
        },
        error: (err) => {
          console.error('Error al actualizar el empleado en NestJS:', err);
          this.mostrarToast('Hubo un error al actualizar los datos ❌', 'danger', 'alert-circle-outline');
        }
      });
    }
  }

 // Nunca se borra: se inactiva (o se reactiva)
  async cambiarEstatus(empleado: Empleado) {
    const activar = !estaActivo(empleado.estatus);
    const alert = await this.alertCtrl.create({
      header: activar ? 'Reactivar colaborador' : 'Inactivar colaborador',
      message: activar
        ? `${empleado.nombre_completo} volverá a estar activo.`
        : `${empleado.nombre_completo} quedará inactivo: no podrá checar ni entrar al panel. Su historial se conserva y puedes reactivarlo cuando quieras.`,
      mode: 'ios', // Mantiene la estética premium e integrada de iOS
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
          cssClass: 'alert-button-cancel', // Por si quieres meterle estilos propios
          handler: () => {
            console.log('Eliminación cancelada por el usuario');
          }
        },
        {
          text: activar ? 'Reactivar' : 'Inactivar',
          role: activar ? 'confirm' : 'destructive',
          cssClass: 'alert-button-confirm',
          handler: () => {
            this.empleadosService.cambiarEstatus(empleado.id!, activar).subscribe({
              next: () => {
                this.mostrarToast(activar ? 'Colaborador reactivado' : 'Colaborador inactivado', 'success', 'checkmark-circle-outline');
                this.cargarEmpleados();
              },
              error: (err) => {
                console.error('Error al cambiar el estatus del empleado:', err);
                this.mostrarToast('No se pudo cambiar el estatus', 'danger', 'alert-circle-outline');
              }
            });
          }
        }
      ]
    });

    await alert.present();
  }
}