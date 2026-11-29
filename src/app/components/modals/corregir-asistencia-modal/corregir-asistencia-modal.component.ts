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
  ToastController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { closeOutline } from 'ionicons/icons';
import { forkJoin, Observable } from 'rxjs';
import {
  AsistenciasService,
  CorreccionAsistencia,
  EventoDia,
  TipoEventoAsistencia,
  fechaLocalISO,
} from 'src/app/services/asistencias';

interface FilaEvento {
  tipo: TipoEventoAsistencia;
  etiqueta: string;
  evento: EventoDia | null;
  /** Valor del input 'HH:MM'. */
  hora: string;
}

const EVENTOS: { tipo: TipoEventoAsistencia; etiqueta: string }[] = [
  { tipo: 'ENTRADA', etiqueta: 'Entrada' },
  { tipo: 'INICIO_ALMUERZO', etiqueta: 'Salida a comer' },
  { tipo: 'FIN_ALMUERZO', etiqueta: 'Regreso de comer' },
  { tipo: 'SALIDA', etiqueta: 'Salida' },
];

/**
 * Corrección auditada de las checadas de un empleado en un día.
 * Devuelve { cambios: true } si se guardó algo.
 */
@Component({
  selector: 'app-corregir-asistencia-modal',
  templateUrl: './corregir-asistencia-modal.component.html',
  styleUrls: ['./corregir-asistencia-modal.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon, IonContent, IonSpinner],
})
export class CorregirAsistenciaModalComponent implements OnInit {
  /** Empleado fijo (al corregir un día de la tabla). */
  @Input() empleado: { id: string; nombre_completo: string } | null = null;
  /** Fecha fija (al corregir un día de la tabla). */
  @Input() fecha = '';
  /** Lista para elegir empleado cuando no viene fijo. */
  @Input() empleados: { id?: string; nombre_completo: string }[] = [];

  readonly hoy = fechaLocalISO();

  empleadoId = '';
  motivo = '';
  filas: FilaEvento[] = EVENTOS.map((e) => ({ ...e, evento: null, hora: '' }));
  historial: CorreccionAsistencia[] = [];

  cargando = false;
  /** Tipo de evento que se está guardando. */
  guardando: TipoEventoAsistencia | null = null;
  error = '';
  private huboCambios = false;

  constructor(
    private modalCtrl: ModalController,
    private toastCtrl: ToastController,
    private asistenciasService: AsistenciasService,
  ) {
    addIcons({ closeOutline });
  }

  get empleadoFijo(): boolean {
    return !!this.empleado;
  }

  get nombreEmpleado(): string {
    return (
      this.empleado?.nombre_completo ??
      this.empleados.find((e) => e.id === this.empleadoId)?.nombre_completo ??
      ''
    );
  }

  get motivoValido(): boolean {
    return this.motivo.trim().length >= 10;
  }

  ngOnInit() {
    this.empleadoId = this.empleado?.id ?? '';
    this.fecha = this.fecha || this.hoy;
    this.cargar();
  }

  cargar() {
    if (!this.empleadoId || !this.fecha) return;
    this.cargando = true;
    this.error = '';
    forkJoin({
      resumen: this.asistenciasService.getResumen({
        desde: this.fecha,
        hasta: this.fecha,
        empleado_id: this.empleadoId,
      }),
      historial: this.asistenciasService.getCorrecciones(this.empleadoId, this.fecha, this.fecha),
    }).subscribe({
      next: ({ resumen, historial }) => {
        const eventos = resumen.dias[0]?.eventos ?? [];
        this.filas = EVENTOS.map((e) => {
          const evento = eventos.find((x) => x.tipo_evento === e.tipo) ?? null;
          return { ...e, evento, hora: evento ? evento.hora.slice(0, 5) : '' };
        });
        this.historial = historial;
        this.cargando = false;
      },
      error: (err) => {
        this.error = this.mensaje(err, 'No se pudo cargar el día');
        this.cargando = false;
      },
    });
  }

  horaCambiada(fila: FilaEvento): boolean {
    return !!fila.evento && !!fila.hora && fila.hora !== fila.evento.hora.slice(0, 5);
  }

  agregar(fila: FilaEvento) {
    if (!fila.hora) {
      this.error = `Indica la hora de ${fila.etiqueta.toLowerCase()}.`;
      return;
    }
    this.ejecutar(
      fila,
      this.asistenciasService.crearCorreccion({
        empleado_id: this.empleadoId,
        fecha: this.fecha,
        tipo_evento: fila.tipo,
        hora: fila.hora,
        motivo: this.motivo.trim(),
      }),
      `${fila.etiqueta} agregada`,
    );
  }

  guardarHora(fila: FilaEvento) {
    if (!fila.evento) return;
    this.ejecutar(
      fila,
      this.asistenciasService.editarCorreccion(fila.evento.id, fila.hora, this.motivo.trim()),
      `${fila.etiqueta} corregida`,
    );
  }

  eliminar(fila: FilaEvento) {
    if (!fila.evento) return;
    if (!confirm(`¿Eliminar la checada de ${fila.etiqueta.toLowerCase()} (${fila.evento.hora.slice(0, 5)})?`)) return;
    this.ejecutar(
      fila,
      this.asistenciasService.eliminarCorreccion(fila.evento.id, this.motivo.trim()),
      `${fila.etiqueta} eliminada`,
    );
  }

  private ejecutar(fila: FilaEvento, peticion: Observable<unknown>, exito: string) {
    if (!this.motivoValido) {
      this.error = 'Escribe el motivo de la corrección (mínimo 10 caracteres) antes de guardar.';
      return;
    }
    this.error = '';
    this.guardando = fila.tipo;
    peticion.subscribe({
      next: async () => {
        this.guardando = null;
        this.huboCambios = true;
        const t = await this.toastCtrl.create({ message: exito, color: 'success', duration: 1800, position: 'top' });
        await t.present();
        this.cargar();
      },
      error: (err) => {
        this.guardando = null;
        this.error = this.mensaje(err, 'No se pudo guardar la corrección');
      },
    });
  }

  accionTexto(c: CorreccionAsistencia): string {
    return c.accion === 'CREAR' ? 'Agregó' : c.accion === 'EDITAR' ? 'Cambió' : 'Eliminó';
  }

  etiqueta(tipo: TipoEventoAsistencia): string {
    return EVENTOS.find((e) => e.tipo === tipo)?.etiqueta ?? tipo;
  }

  private mensaje(err: any, porDefecto: string): string {
    const m = err?.error?.message;
    return Array.isArray(m) ? m.join('. ') : m || porDefecto;
  }

  cerrar() {
    this.modalCtrl.dismiss({ cambios: this.huboCambios });
  }
}
