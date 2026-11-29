import { ImagenSeguraPipe } from 'src/app/pipes/imagen-segura.pipe';
import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ModalController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { closeOutline } from 'ionicons/icons';

import { ResumenAsistenciasComponent } from '../../resumen-asistencias/resumen-asistencias.component';
import { VerIncidenciaModalComponent } from '../ver-indicencia-modal/ver-indicencia-modal.component';
import { CorregirAsistenciaModalComponent } from '../corregir-asistencia-modal/corregir-asistencia-modal.component';
import {
  AsistenciasService,
  DiaAsistencia,
  ResumenAsistencias,
  rangoMesActual,
  rangoUltimosDias,
} from 'src/app/services/asistencias';

type Preset = '15' | 'mes' | '30' | '90' | null;

/** Historial de asistencia diaria de un solo empleado. */
@Component({
  selector: 'app-historial-asistencias-modal',
  templateUrl: './historial-asistencias-modal.component.html',
  styleUrls: ['./historial-asistencias-modal.component.scss'],
  standalone: true,
  imports: [ImagenSeguraPipe, 
    CommonModule, FormsModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
    IonIcon, IonContent, IonSpinner, ResumenAsistenciasComponent,
  ],
})
export class HistorialAsistenciasModalComponent implements OnInit {
  @Input() empleado!: { id?: string; nombre_completo: string; puesto?: string | null; foto_perfil_url?: string | null };


  desde = '';
  hasta = '';
  preset: Preset = '30';
  cargando = false;
  error = '';
  resumen: ResumenAsistencias | null = null;

  constructor(
    private modalCtrl: ModalController,
    private asistenciasService: AsistenciasService,
  ) {
    addIcons({ closeOutline });
  }

  ngOnInit() {
    this.aplicarPreset('30');
  }

  aplicarPreset(preset: Exclude<Preset, null>) {
    const rango = preset === 'mes' ? rangoMesActual() : rangoUltimosDias(Number(preset));
    this.preset = preset;
    this.desde = rango.desde;
    this.hasta = rango.hasta;
    this.cargar();
  }

  cambioFechas() {
    this.preset = null;
    this.cargar();
  }

  cargar() {
    if (!this.empleado?.id || !this.desde || !this.hasta) return;
    if (this.desde > this.hasta) {
      this.error = 'La fecha inicial no puede ser posterior a la final.';
      return;
    }
    this.cargando = true;
    this.error = '';
    this.asistenciasService
      .getResumen({ desde: this.desde, hasta: this.hasta, empleado_id: this.empleado.id })
      .subscribe({
        next: (data) => {
          this.resumen = data;
          this.cargando = false;
        },
        error: (err) => {
          const mensaje = err?.error?.message;
          this.error = Array.isArray(mensaje) ? mensaje.join('. ') : mensaje || 'No se pudo cargar el historial.';
          this.resumen = null;
          this.cargando = false;
        },
      });
  }

  async verIncidencia(incidencia: any) {
    const modal = await this.modalCtrl.create({
      component: VerIncidenciaModalComponent,
      mode: 'ios',
      componentProps: { incidenciaData: incidencia },
    });
    await modal.present();
  }

  async corregir(dia: DiaAsistencia) {
    const modal = await this.modalCtrl.create({
      component: CorregirAsistenciaModalComponent,
      cssClass: 'modal-historial',
      componentProps: { empleado: dia.empleado, fecha: dia.fecha },
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.cambios) this.cargar();
  }

  cerrar() {
    this.modalCtrl.dismiss();
  }
}
