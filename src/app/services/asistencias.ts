import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface AsistenciaResponse {
  id: string;
  tenant_id: string;
  empleado_id: string;
  fecha: string;
  tipo_evento: 'ENTRADA' | 'INICIO_ALMUERZO' | 'FIN_ALMUERZO' | 'SALIDA';
  hora: string;
  metodo_validacion: string;
  score_confianza_ia?: number;
  created_at: string;
  empleado?: {
    nombre_completo: string;
    puesto: string;
    foto_perfil_url?: string;
  };
}

export type TipoEventoAsistencia = 'ENTRADA' | 'INICIO_ALMUERZO' | 'FIN_ALMUERZO' | 'SALIDA';

export interface EventoDia {
  id: string;
  tipo_evento: TipoEventoAsistencia;
  hora: string;
  metodo_validacion: 'FACIAL' | 'MANUAL';
  motivo_correccion: string | null;
}

export interface CorreccionAsistencia {
  id: string;
  asistencia_id: string;
  fecha: string;
  tipo_evento: TipoEventoAsistencia;
  accion: 'CREAR' | 'EDITAR' | 'ELIMINAR';
  hora_anterior: string | null;
  hora_nueva: string | null;
  motivo: string;
  realizado_por_nombre: string | null;
  realizado_por_rol: string;
  created_at: string;
}

export type EstadoDia =
  | 'COMPLETO'
  | 'EN_CURSO'
  | 'SIN_SALIDA'
  | 'INCOMPLETO'
  | 'FALTA'
  | 'FALTA_REPUESTA'
  | 'VACACIONES'
  | 'PERMISO'
  | 'DESCANSO'
  | 'INHABIL'
  | 'SIN_REGISTRO';

/** Cómo quedó el día en el calendario laboral. */
export type TipoDia =
  | 'LABORAL'
  | 'DESCANSO_SEMANAL'
  | 'INHABIL'
  | 'DESCANSO_OTORGADO'
  | 'REPOSICION'
  | 'TURNO_ESPECIAL'
  | 'DIA_EXTRA'
  | 'SIN_HORARIO';

/** Una fila del resumen: un empleado en un día. */
export interface DiaAsistencia {
  fecha: string;
  empleado: {
    id: string;
    nombre_completo: string;
    puesto: string | null;
    foto_perfil_url: string | null;
    tenant_id: string | null;
    sucursal_id: string | null;
    sucursal_nombre: string | null;
    estatus?: boolean;
  };
  entrada: string | null;
  inicio_almuerzo: string | null;
  fin_almuerzo: string | null;
  salida: string | null;
  minutos_almuerzo: number | null;
  minutos_trabajados: number | null;
  horario: { nombre: string; hora_entrada: string; hora_salida: string } | null;
  minutos_retardo: number | null;
  /** Minutos antes de la hora de salida (informativo). */
  minutos_salida_anticipada: number | null;
  /** Minutos después de la hora de salida, si pasan del mínimo del horario. */
  minutos_extra: number | null;
  horas_extra_estado: 'POR_APROBAR' | 'APROBADA' | 'RECHAZADA' | null;
  horas_extra_aprobadas: number;
  metodo: 'FACIAL' | 'MANUAL' | 'MIXTO' | null;
  eventos: EventoDia[];
  corregido: boolean;
  tipo_dia: TipoDia;
  motivo_dia: string | null;
  es_inhabil: boolean;
  pagado_sin_trabajar: boolean;
  excepcion: { id: string; tipo: string; con_goce: boolean | null; repone_fecha: string | null; motivo: string } | null;
  estado: EstadoDia;
  incidencias: any[];
}

export interface ResumenAsistencias {
  desde: string;
  hasta: string;
  totales: {
    dias_con_asistencia: number;
    dias_completos: number;
    dias_sin_salida: number;
    dias_incompletos: number;
    minutos_trabajados: number;
    incidencias: number;
    retardos: number;
    salidas_anticipadas: number;
    horas_extra_por_aprobar: number;
    faltas: number;
    faltas_repuestas: number;
    dias_descanso: number;
    dias_inhabiles: number;
    dias_vacaciones: number;
    dias_permiso: number;
    empleados: number;
  };
  dias: DiaAsistencia[];
}

export interface FiltrosResumen {
  desde: string;
  hasta: string;
  tenant_id?: string;
  sucursal_id?: string;
  empleado_id?: string;
}

/** Fecha local en formato YYYY-MM-DD (no UTC). */
export function fechaLocalISO(fecha = new Date()): string {
  const dd = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dd(fecha.getMonth() + 1)}-${dd(fecha.getDate())}`;
}

/** Rango que termina hoy y abarca `dias` días (1 = solo hoy). */
export function rangoUltimosDias(dias: number): { desde: string; hasta: string } {
  const hoy = new Date();
  const inicio = new Date(hoy);
  inicio.setDate(hoy.getDate() - (dias - 1));
  return { desde: fechaLocalISO(inicio), hasta: fechaLocalISO(hoy) };
}

/** Del día 1 del mes actual a hoy. */
export function rangoMesActual(): { desde: string; hasta: string } {
  const hoy = new Date();
  return {
    desde: fechaLocalISO(new Date(hoy.getFullYear(), hoy.getMonth(), 1)),
    hasta: fechaLocalISO(hoy),
  };
}

@Injectable({
  providedIn: 'root'
})
export class AsistenciasService {
  private apiUrl = `${environment.apiUrl}/asistencias`;

  constructor(private http: HttpClient) { }

  getAsistenciasPorSucursal(tenantId: string, sucursalId: string): Observable<AsistenciaResponse[]> {
    return this.http.get<AsistenciaResponse[]>(`${this.apiUrl}/sucursal/${tenantId}/${sucursalId}`);
  }

  /** Resumen diario (una fila por empleado por día). El backend limita al supervisor a su sucursal. */
  /** Aprueba o rechaza las horas extra detectadas de un día. */
  decidirHorasExtra(datos: { empleado_id: string; fecha: string; aprobar: boolean; horas?: number; motivo?: string }) {
    return this.http.post<{ estado: string; horas: number; detectadas: number }>(`${this.apiUrl}/horas-extra`, datos);
  }

  getResumen(filtros: FiltrosResumen): Observable<ResumenAsistencias> {
    let params = new HttpParams();
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) params = params.set(clave, valor);
    }
    return this.http.get<ResumenAsistencias>(`${this.apiUrl}/resumen`, { params });
  }

  // ── Correcciones auditadas ──────────────────────────────

  getCorrecciones(empleadoId: string, desde: string, hasta: string): Observable<CorreccionAsistencia[]> {
    const params = new HttpParams().set('empleado_id', empleadoId).set('desde', desde).set('hasta', hasta);
    return this.http.get<CorreccionAsistencia[]>(`${this.apiUrl}/correcciones`, { params });
  }

  crearCorreccion(payload: {
    empleado_id: string;
    fecha: string;
    tipo_evento: TipoEventoAsistencia;
    hora: string;
    motivo: string;
  }): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/correcciones`, payload);
  }

  editarCorreccion(asistenciaId: string, hora: string, motivo: string): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/correcciones/${asistenciaId}`, { hora, motivo });
  }

  eliminarCorreccion(asistenciaId: string, motivo: string): Observable<unknown> {
    return this.http.delete(`${this.apiUrl}/correcciones/${asistenciaId}`, { body: { motivo } });
  }
}
