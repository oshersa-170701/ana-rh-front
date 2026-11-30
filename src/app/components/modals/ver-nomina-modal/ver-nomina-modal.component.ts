import { ImagenSeguraPipe } from 'src/app/pipes/imagen-segura.pipe';
import { urlArchivo } from 'src/app/pipes/archivo-url.pipe';
import { Color } from './../../../../../node_modules/jspdf-autotable/dist/index.d';
import { Component, Input, OnInit } from '@angular/core';
import { ExportacionesService } from 'src/app/services/exportaciones';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { filtrarLista } from 'src/app/utils/filtro-personas';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { 
  IonHeader, 
  IonToolbar, 
  IonTitle, 
  IonContent, 
  IonButton, 
  IonSpinner,
  IonBadge,
  ModalController,
  AlertController, IonIcon, IonButtons } from '@ionic/angular/standalone';
import { NominasService } from 'src/app/services/nominas';
import { EstatusNomina, NominaResponse, NominaDetalleResponse } from 'src/app/models1/nomina.interface';
import { PdfGeneratorService } from 'src/app/services/pdf-generator';
import { addIcons } from 'ionicons';
import { documentAttachOutline, arrowBackOutline, shieldCheckmarkOutline, cashOutline, closeOutline, refreshOutline } from 'ionicons/icons';

@Component({
  selector: 'app-ver-nomina-modal',
  templateUrl: './ver-nomina-modal.component.html',
  styleUrls: ['./ver-nomina-modal.component.scss'],
  standalone: true,
  imports: [FiltroBusquedaComponent, ImagenSeguraPipe, IonButtons, IonIcon, 
    IonHeader, 
    IonToolbar, 
    IonTitle, 
    IonContent, 
    IonButton, 
    IonSpinner,
    IonBadge,
    CommonModule, 
    FormsModule
  ]
})
export class VerNominaModalComponent implements OnInit {
  
  @Input() nominaId!: string;

  nomina: NominaResponse | null = null;
  busqueda = '';

  /** Renglones del desglose filtrados por nombre, CURP o puesto. */
  get detallesVisibles() {
    return filtrarLista(this.nomina?.detalles ?? [], this.busqueda, 'todos', {
      activo: () => true,
      campos: (d) => [d.empleado?.nombre_completo, d.empleado?.curp, d.empleado?.puesto],
    });
  }
  cargando = true;
  procesandoEstatus = false; 

  public EstatusEnum = EstatusNomina;

  constructor(
    private modalCtrl: ModalController,
    private alertCtrl: AlertController, 
    private nominasService: NominasService,
    private pdfService: PdfGeneratorService, // 👈 2. Inyectamos el servicio de PDF
    private exportaciones: ExportacionesService,
  ) { addIcons({closeOutline,shieldCheckmarkOutline,cashOutline,documentAttachOutline,arrowBackOutline,refreshOutline}); }

  ngOnInit() {
    this.cargarDetalleCompleto();
  }

  recalculando = false;
  exportando = false;

  /** Prenómina en CSV (se abre en Excel). */
  async exportarPrenomina() {
    if (!this.nomina || this.exportando) return;
    this.exportando = true;
    try {
      await this.exportaciones.prenomina(this.nomina.id);
    } catch {
      const alerta = await this.alertCtrl.create({ header: 'Exportar', message: 'No se pudo exportar la prenómina.', buttons: ['OK'] });
      await alerta.present();
    } finally {
      this.exportando = false;
    }
  }

  get diasSinSalida(): number {
    return (this.nomina?.detalles ?? []).reduce((s, d) => s + (d.dias_sin_salida || 0), 0);
  }

  /** Recalcula la nómina en borrador con las asistencias y correcciones actuales. */
  recalcular() {
    this.recalculando = true;
    this.nominasService.recalcularNomina(this.nominaId).subscribe({
      next: (data) => {
        this.nomina = data;
        this.recalculando = false;
      },
      error: (err) => {
        this.recalculando = false;
        this.mostrarAlertaError(err.error?.message || 'No se pudo recalcular la nómina.');
      },
    });
  }

  cargarDetalleCompleto() {
    this.cargando = true;
    this.nominasService.getDetalleNomina(this.nominaId).subscribe({
      next: (data) => {
        this.nomina = data;
        this.cargando = false;
      },
      error: (err) => {
        console.error('Error al recuperar el desglose financiero:', err);
        this.cargando = false;
        this.cerrar();
      }
    });
  }

  // 🚀 DISPARADOR DEL PDF: Llama a la librería pasándole la info acoplada
descargarPDF(detalle: NominaDetalleResponse) {
    if (this.nomina) {
      
      // 🛡️ DETECTOR DE FORMATO DE IMAGEN MULTI-TENANT
      let urlFinalLogotipo: string | undefined = undefined;

      if (this.nomina.empresa?.logo_url) {
        const logo = this.nomina.empresa.logo_url;
        
        // Si ya es un string Base64 limpio, lo pasamos directo sin alterar
        if (logo.startsWith('data:image/')) {
          urlFinalLogotipo = logo;
        } else {
          // Si es una ruta de archivo estático (ej: uploads/logos/logo.png), le pegamos el backend
          urlFinalLogotipo = urlArchivo(logo);
        }
      }

      const infoEmpresa = {
        nombre: this.nomina.empresa?.nombre || 'EMPRESA LOCAL S.A.',
        logo_url: urlFinalLogotipo
      };

      this.pdfService.generarReciboEmpleado(this.nomina, detalle, infoEmpresa);
    }
  }
 async cambiarEstado(nuevoEstatus: EstatusNomina) {
    const alert = await this.alertCtrl.create({
      header: 'Confirmar Acción',
      subHeader: `Cambiar estatus a: ${nuevoEstatus}`,
      mode: 'ios',
      message: `¿Estás seguro de que deseas marcar este período de nómina como ${nuevoEstatus.toLowerCase()}? Esta acción afectará el historial contable.`,
      backdropDismiss: false,
      buttons: [
        { 
          text: 'Cancelar', 
          role: 'cancel',
          cssClass: 'alert-button-cancel-red' 
        },
        {
          text: 'Confirmar',
          role: 'confirm',
          handler: () => { this.ejecutarCambioEstatus(nuevoEstatus); }
        }
      ]
    });
    await alert.present();
  }

  private ejecutarCambioEstatus(nuevoEstatus: EstatusNomina) {
    this.procesandoEstatus = true;
    this.nominasService.cambiarEstatusNomina(this.nominaId, nuevoEstatus).subscribe({
      next: (res) => {
        this.procesandoEstatus = false;
        if (this.nomina) {
          this.nomina.estatus = res.estatus; 
        }
      },
      error: (err) => {
        this.procesandoEstatus = false;
        console.error('Error al actualizar el estatus:', err);
        this.mostrarAlertaError(err.error?.message || 'Ocurrió un error al procesar el cambio de estado.');
      }
    });
  }

  async mostrarAlertaError(mensaje: string) {
    const alert = await this.alertCtrl.create({
      header: 'Error Operativo',
      message: mensaje,
      buttons: ['Entendido']
    });
    await alert.present();
  }

  getEstatusClass(estatus: EstatusNomina): string {
    switch (estatus) {
      case EstatusNomina.BORRADOR: return 'borrador-tag';
      case EstatusNomina.TIMBRADA: return 'timbrada-tag';
      case EstatusNomina.PAGADA: return 'pagada-tag';
      default: return 'neutral-tag';
    }
  }

  cerrar() {
    this.modalCtrl.dismiss({ estatusActualizado: this.nomina?.estatus });
  }
}