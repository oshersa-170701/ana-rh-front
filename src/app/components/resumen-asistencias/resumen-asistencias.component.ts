import { ImagenSeguraPipe } from 'src/app/pipes/imagen-segura.pipe';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonButton, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { createOutline, documentTextOutline } from 'ionicons/icons';
import { DiaAsistencia, EstadoDia, ResumenAsistencias } from 'src/app/services/asistencias';

const ESTADOS: Record<EstadoDia, { texto: string; clase: string }> = {
  COMPLETO: { texto: 'Completo', clase: 'estado-ok' },
  EN_CURSO: { texto: 'En curso', clase: 'estado-info' },
  SIN_SALIDA: { texto: 'Sin salida', clase: 'estado-alerta' },
  INCOMPLETO: { texto: 'Incompleto', clase: 'estado-alerta' },
  FALTA: { texto: 'Falta', clase: 'estado-falta' },
  VACACIONES: { texto: 'Vacaciones', clase: 'estado-info' },
  PERMISO: { texto: 'Permiso', clase: 'estado-neutro' },
  SIN_REGISTRO: { texto: 'Sin registro', clase: 'estado-neutro' },
};

/**
 * Tabla de asistencia diaria (una fila por empleado por día) con indicadores.
 * Se usa en la página de Asistencias y en el historial de un empleado.
 */
@Component({
  selector: 'app-resumen-asistencias',
  templateUrl: './resumen-asistencias.component.html',
  styleUrls: ['./resumen-asistencias.component.scss'],
  standalone: true,
  imports: [ImagenSeguraPipe, CommonModule, IonButton, IonIcon],
})
export class ResumenAsistenciasComponent {
  @Input() resumen: ResumenAsistencias | null = null;
  /** Muestra la columna de colaborador (oculta en el historial de un solo empleado). */
  @Input() mostrarEmpleado = true;
  /** Muestra la sucursal bajo el nombre (vista del superadmin). */
  @Input() mostrarSucursal = false;
  /** Solo el supervisor puede registrar incidencias. */
  @Input() puedeRegistrarIncidencia = false;

  /** Supervisor y superadmin pueden corregir checadas (con motivo y bitácora). */
  @Input() puedeCorregir = false;

  @Output() verIncidencia = new EventEmitter<any>();
  @Output() corregir = new EventEmitter<DiaAsistencia>();
  @Output() registrarIncidencia = new EventEmitter<DiaAsistencia['empleado']>();


  constructor() {
    addIcons({ documentTextOutline, createOutline });
  }

  get dias(): DiaAsistencia[] {
    return this.resumen?.dias ?? [];
  }

  estado(dia: DiaAsistencia) {
    return ESTADOS[dia.estado] ?? ESTADOS.SIN_REGISTRO;
  }

  /** '09:05:33' → '09:05' */
  hora(valor: string | null): string {
    return valor ? valor.slice(0, 5) : '—';
  }

  duracion(minutos: number | null | undefined): string {
    if (minutos === null || minutos === undefined) return '—';
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
  }

  fechaLegible(fecha: string): string {
    const texto = new Date(`${fecha}T00:00:00`)
      .toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short' })
      .replace(/\./g, '');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  claveFila(dia: DiaAsistencia): string {
    return `${dia.empleado.id}|${dia.fecha}`;
  }
}
