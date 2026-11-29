import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export type TipoInhabil = 'FESTIVO' | 'CIERRE';
export type TipoExcepcion = 'DESCANSO' | 'REPOSICION' | 'TURNO_ESPECIAL' | 'DIA_EXTRA';

export interface DiaInhabil {
  id: string;
  tenant_id: string;
  /** null = toda la empresa */
  sucursal_id: string | null;
  fecha: string;
  nombre: string;
  tipo: TipoInhabil;
  se_paga: boolean;
  sucursal?: { id: string; nombre: string } | null;
}

export interface ExcepcionCalendario {
  id: string;
  empleado_id: string;
  fecha: string;
  tipo: TipoExcepcion;
  con_goce: boolean | null;
  horario_id: string | null;
  repone_fecha: string | null;
  motivo: string;
  creado_por_nombre: string | null;
  created_at: string;
  horario?: { id: string; nombre: string; hora_entrada: string; hora_salida: string } | null;
}

export interface AsignacionHorario {
  id: string;
  horario_id: string;
  desde: string;
  hasta: string | null;
  horario?: { nombre: string; hora_entrada: string; hora_salida: string };
}

export const TIPOS_EXCEPCION: { valor: TipoExcepcion; texto: string; ayuda: string }[] = [
  { valor: 'DESCANSO', texto: 'Descanso otorgado', ayuda: 'Un día laboral que se le da libre. No cuenta como falta.' },
  { valor: 'REPOSICION', texto: 'Día de reposición', ayuda: 'Trabaja un día que no le toca para reponer una falta.' },
  { valor: 'TURNO_ESPECIAL', texto: 'Turno especial', ayuda: 'Ese día trabaja con otro horario.' },
  { valor: 'DIA_EXTRA', texto: 'Día extra', ayuda: 'Trabaja su día de descanso o un festivo; se paga aparte.' },
];

@Injectable({ providedIn: 'root' })
export class CalendarioService {
  private url = `${environment.apiUrl}/calendario`;

  constructor(private http: HttpClient) {}

  // ── Días inhábiles ──
  listarInhabiles(filtro: { desde: string; hasta: string; tenant_id?: string; sucursal_id?: string }): Observable<DiaInhabil[]> {
    let params = new HttpParams().set('desde', filtro.desde).set('hasta', filtro.hasta);
    if (filtro.tenant_id) params = params.set('tenant_id', filtro.tenant_id);
    if (filtro.sucursal_id) params = params.set('sucursal_id', filtro.sucursal_id);
    return this.http.get<DiaInhabil[]>(`${this.url}/inhabiles`, { params });
  }

  crearInhabil(datos: {
    fecha: string;
    nombre: string;
    tipo: TipoInhabil;
    se_paga: boolean;
    alcance?: 'EMPRESA' | 'SUCURSAL';
    tenant_id?: string;
    sucursal_id?: string;
  }): Observable<DiaInhabil> {
    return this.http.post<DiaInhabil>(`${this.url}/inhabiles`, datos);
  }

  cargarFestivosOficiales(tenantId: string | undefined, anio: number): Observable<{ agregados: number; omitidos: number }> {
    return this.http.post<{ agregados: number; omitidos: number }>(`${this.url}/inhabiles/festivos-oficiales`, {
      ...(tenantId && { tenant_id: tenantId }),
      anio,
    });
  }

  eliminarInhabil(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/inhabiles/${id}`);
  }

  // ── Excepciones por empleado ──
  listarExcepciones(empleadoId: string, desde: string, hasta: string): Observable<ExcepcionCalendario[]> {
    const params = new HttpParams().set('empleado_id', empleadoId).set('desde', desde).set('hasta', hasta);
    return this.http.get<ExcepcionCalendario[]>(`${this.url}/excepciones`, { params });
  }

  crearExcepcion(datos: {
    empleado_id: string;
    fecha: string;
    tipo: TipoExcepcion;
    con_goce?: boolean;
    horario_id?: string;
    repone_fecha?: string;
    motivo: string;
  }): Observable<ExcepcionCalendario> {
    return this.http.post<ExcepcionCalendario>(`${this.url}/excepciones`, datos);
  }

  eliminarExcepcion(id: string): Observable<unknown> {
    return this.http.delete(`${this.url}/excepciones/${id}`);
  }

  // ── Historial de horarios ──
  historialHorarios(empleadoId: string): Observable<AsignacionHorario[]> {
    return this.http.get<AsignacionHorario[]>(`${this.url}/historial-horarios/${empleadoId}`);
  }
}
