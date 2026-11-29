export type TipoEvento = 'ENTRADA' | 'INICIO_ALMUERZO' | 'FIN_ALMUERZO' | 'SALIDA';

export interface EstadoBoton {
  habilitado: boolean;
  /** Por qué está deshabilitado. */
  motivo?: string;
  /** Hora ('HH:MM') a partir de la cual se habilita. */
  desde?: string;
}

/** Respuesta de POST /empleados/reconocer: empleado + estado del día para el kiosco. */
export interface EmpleadoIdentificado {
  reconocido: true;
  id: string;
  tenant_id: string;
  nombre: string;
  puesto: string;
  fecha: string;
  /** Cómo quedó hoy en el calendario (LABORAL, REPOSICION, INHABIL…). */
  tipo_dia: string;
  motivo_dia: string | null;
  horario: {
    nombre: string;
    hora_entrada: string;
    hora_salida: string;
    hora_inicio_comida: string | null;
    hora_fin_comida: string | null;
    dias_laborales: number[];
  } | null;
  registros: { tipo_evento: TipoEvento; hora: string }[];
  botones: Record<TipoEvento, EstadoBoton>;
}
