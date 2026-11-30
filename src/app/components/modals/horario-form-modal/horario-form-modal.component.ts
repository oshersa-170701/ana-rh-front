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
import { DIAS_SEMANA, Horario, HorarioPayload, HorariosService } from 'src/app/services/horarios';
import { Sucursal } from 'src/app/services/sucursales';

/** Alta y edición de un horario. Devuelve { guardado: true } al cerrar con éxito. */
@Component({
  selector: 'app-horario-form-modal',
  templateUrl: './horario-form-modal.component.html',
  styleUrls: ['./horario-form-modal.component.scss'],
  standalone: true,
  imports: [CommonModule, FormsModule, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonIcon, IonContent, IonSpinner],
})
export class HorarioFormModalComponent implements OnInit {
  /** Si viene, se edita; si no, se crea. */
  @Input() horario: Horario | null = null;
  /** Solo superadmin: sucursales entre las que puede elegir al crear. */
  @Input() sucursales: Sucursal[] = [];
  /** Sucursal preseleccionada (superadmin con filtro activo). */
  @Input() sucursalId = '';

  readonly dias = DIAS_SEMANA;

  nombre = '';
  horaEntrada = '09:00';
  horaSalida = '18:00';
  conComida = true;
  horaInicioComida = '14:00';
  horaFinComida = '15:00';
  diasLaborales = new Set<number>([1, 2, 3, 4, 5]);
  toleranciaMin = 10;
  anticipacionMin = 30;
  /** Minutos después de la salida a partir de los cuales se detecta tiempo extra. */
  minimoExtraMin = 30;

  guardando = false;
  error = '';

  constructor(private modalCtrl: ModalController, private horariosService: HorariosService) {
    addIcons({ closeOutline });
  }

  get esEdicion(): boolean {
    return !!this.horario;
  }

  get eligeSucursal(): boolean {
    return !this.esEdicion && this.sucursales.length > 0;
  }

  ngOnInit() {
    const h = this.horario;
    if (!h) return;
    this.nombre = h.nombre;
    this.horaEntrada = h.hora_entrada.slice(0, 5);
    this.horaSalida = h.hora_salida.slice(0, 5);
    this.conComida = !!(h.hora_inicio_comida && h.hora_fin_comida);
    if (this.conComida) {
      this.horaInicioComida = h.hora_inicio_comida!.slice(0, 5);
      this.horaFinComida = h.hora_fin_comida!.slice(0, 5);
    }
    this.diasLaborales = new Set(h.dias_laborales);
    this.toleranciaMin = h.tolerancia_min;
    this.anticipacionMin = h.anticipacion_min;
    this.minimoExtraMin = h.minutos_minimos_extra ?? 30;
  }

  alternarDia(dia: number) {
    if (this.diasLaborales.has(dia)) this.diasLaborales.delete(dia);
    else this.diasLaborales.add(dia);
  }

  /** Validación local (el backend vuelve a validar). */
  private validar(): string {
    if (!this.nombre.trim()) return 'Escribe un nombre para el horario.';
    if (this.eligeSucursal && !this.sucursalId) return 'Selecciona la sucursal.';
    if (!this.horaEntrada || !this.horaSalida) return 'Indica la hora de entrada y de salida.';
    if (this.horaSalida <= this.horaEntrada) return 'La salida debe ser posterior a la entrada.';
    if (this.conComida) {
      if (!this.horaInicioComida || !this.horaFinComida) return 'Indica la salida y el regreso de comida.';
      if (!(this.horaEntrada < this.horaInicioComida && this.horaInicioComida < this.horaFinComida && this.horaFinComida < this.horaSalida)) {
        return 'La comida debe quedar dentro de la jornada (entrada < salida a comer < regreso < salida).';
      }
    }
    if (this.diasLaborales.size === 0) return 'Selecciona al menos un día laboral.';
    return '';
  }

  guardar() {
    this.error = this.validar();
    if (this.error) return;

    const payload: HorarioPayload = {
      nombre: this.nombre.trim(),
      hora_entrada: this.horaEntrada,
      hora_salida: this.horaSalida,
      hora_inicio_comida: this.conComida ? this.horaInicioComida : null,
      hora_fin_comida: this.conComida ? this.horaFinComida : null,
      dias_laborales: [...this.diasLaborales].sort(),
      tolerancia_min: Number(this.toleranciaMin) || 0,
      anticipacion_min: Number(this.anticipacionMin) || 0,
      minutos_minimos_extra: Number(this.minimoExtraMin) || 0,
    };
    if (this.eligeSucursal) payload.sucursal_id = this.sucursalId;

    this.guardando = true;
    const peticion = this.horario
      ? this.horariosService.actualizar(this.horario.id, payload)
      : this.horariosService.crear(payload);

    peticion.subscribe({
      next: () => this.modalCtrl.dismiss({ guardado: true }),
      error: (err) => {
        const mensaje = err?.error?.message;
        this.error = Array.isArray(mensaje) ? mensaje.join('. ') : mensaje || 'No se pudo guardar el horario.';
        this.guardando = false;
      },
    });
  }

  cerrar() {
    this.modalCtrl.dismiss();
  }
}
