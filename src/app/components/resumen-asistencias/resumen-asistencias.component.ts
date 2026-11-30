import { ImagenSeguraPipe } from 'src/app/pipes/imagen-segura.pipe';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonButton, IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { createOutline, documentTextOutline } from 'ionicons/icons';
import { AsistenciasService, DiaAsistencia, EstadoDia, ResumenAsistencias } from 'src/app/services/asistencias';
import { AlertController, ToastController } from '@ionic/angular/standalone';
import { FiltroBusquedaComponent } from 'src/app/components/filtro-busqueda/filtro-busqueda.component';
import { FiltroEstado, filtrarLista } from 'src/app/utils/filtro-personas';

const ESTADOS: Record<EstadoDia, { texto: string; clase: string }> = {
  COMPLETO: { texto: 'Completo', clase: 'estado-ok' },
  EN_CURSO: { texto: 'En curso', clase: 'estado-info' },
  SIN_SALIDA: { texto: 'Sin salida', clase: 'estado-alerta' },
  INCOMPLETO: { texto: 'Incompleto', clase: 'estado-alerta' },
  FALTA: { texto: 'Falta', clase: 'estado-falta' },
  FALTA_REPUESTA: { texto: 'Falta repuesta', clase: 'estado-neutro' },
  DESCANSO: { texto: 'Descanso', clase: 'estado-info' },
  INHABIL: { texto: 'Inhábil', clase: 'estado-info' },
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
  imports: [FiltroBusquedaComponent, ImagenSeguraPipe, CommonModule, IonButton, IonIcon],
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
  /** El plan incluye la aprobación de horas extra (Solución integral). */
  @Input() puedeAprobarExtra = true;

  @Output() verIncidencia = new EventEmitter<any>();
  @Output() corregir = new EventEmitter<DiaAsistencia>();
  @Output() registrarIncidencia = new EventEmitter<DiaAsistencia['empleado']>();
  /** Se aprobaron o rechazaron horas extra: el padre recarga el resumen. */
  @Output() cambio = new EventEmitter<void>();

  /** Fila con una decisión de horas extra en curso. */
  decidiendo = '';

  textoExtra(dia: DiaAsistencia): string {
    switch (dia.horas_extra_estado) {
      case 'APROBADA': return `aprobadas (${dia.horas_extra_aprobadas} h)`;
      case 'RECHAZADA': return 'rechazadas';
      case 'POR_APROBAR': return 'por aprobar';
      default: return '';
    }
  }

  /** Aprueba (todas o algunas horas) o rechaza el tiempo extra detectado. */
  async decidirExtra(dia: DiaAsistencia, aprobar: boolean) {
    const detectadas = Math.round(((dia.minutos_extra ?? 0) / 60) * 100) / 100;
    const alerta = await this.alertCtrl.create({
      header: aprobar ? 'Aprobar horas extra' : 'Rechazar horas extra',
      message: aprobar
        ? `${dia.empleado.nombre_completo} · ${this.fechaLegible(dia.fecha)}. Se detectaron ${detectadas} h; solo las aprobadas se pagan (las primeras 9 de la semana al doble, el resto al triple).`
        : `${dia.empleado.nombre_completo} · ${this.fechaLegible(dia.fecha)}. Las ${detectadas} h detectadas no se pagarán.`,
      inputs: aprobar
        ? [{ name: 'horas', type: 'number', value: detectadas, min: 0.01, max: detectadas, placeholder: 'Horas a aprobar' }]
        : [{ name: 'motivo', type: 'text', placeholder: 'Motivo (opcional)' }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: aprobar ? 'Aprobar' : 'Rechazar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss();
    if (role !== 'confirm') return;

    const horas = aprobar ? Number(data?.values?.horas) : undefined;
    if (aprobar && (!horas || horas <= 0 || horas > detectadas)) {
      return this.aviso(`Indica entre 0.01 y ${detectadas} horas`, 'danger');
    }
    this.decidiendo = this.claveFila(dia);
    this.asistenciasService
      .decidirHorasExtra({
        empleado_id: dia.empleado.id,
        fecha: dia.fecha,
        aprobar,
        ...(aprobar && { horas }),
        ...(!aprobar && data?.values?.motivo && { motivo: data.values.motivo }),
      })
      .subscribe({
        next: () => {
          this.decidiendo = '';
          this.aviso(aprobar ? 'Horas extra aprobadas' : 'Horas extra rechazadas', 'success');
          this.cambio.emit();
        },
        error: (err) => {
          this.decidiendo = '';
          const m = err?.error?.message;
          this.aviso(Array.isArray(m) ? m.join('. ') : m || 'No se pudo guardar', 'danger');
        },
      });
  }

  private async aviso(message: string, color: 'success' | 'danger') {
    const t = await this.toastCtrl.create({ message, color, duration: 2500, position: 'top' });
    await t.present();
  }


  constructor(
    private asistenciasService: AsistenciasService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
  ) {
    addIcons({ documentTextOutline, createOutline });
  }

  busqueda = '';
  /** Por defecto se ven todos: un inactivo con registros en el rango también cuenta. */
  estadoPersonal: FiltroEstado = 'todos';

  get dias(): DiaAsistencia[] {
    const todos = this.resumen?.dias ?? [];
    if (!this.mostrarEmpleado) return todos;
    return filtrarLista(todos, this.busqueda, this.estadoPersonal, {
      activo: (d) => d.empleado.estatus !== false,
      campos: (d) => [d.empleado.nombre_completo, d.empleado.puesto, d.empleado.sucursal_nombre],
    });
  }

  /** Etiqueta del calendario para días especiales trabajados o ajustados. */
  etiquetaDia(dia: DiaAsistencia): string | null {
    const trabajado = !!(dia.entrada && dia.salida);
    if (trabajado && dia.es_inhabil) return 'Festivo trabajado';
    switch (dia.tipo_dia) {
      case 'REPOSICION':
        return dia.excepcion?.repone_fecha ? `Reposición (${dia.excepcion.repone_fecha})` : 'Reposición';
      case 'DIA_EXTRA':
        return 'Día extra';
      case 'TURNO_ESPECIAL':
        return dia.horario ? `Turno ${dia.horario.hora_entrada}–${dia.horario.hora_salida}` : 'Turno especial';
      case 'DESCANSO_OTORGADO':
        return dia.excepcion?.con_goce ? 'Con goce' : 'Sin goce';
      case 'INHABIL':
        return dia.motivo_dia?.replace('Día inhábil: ', '') ?? null;
      default:
        return null;
    }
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
