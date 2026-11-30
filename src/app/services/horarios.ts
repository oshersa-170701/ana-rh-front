import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Horario {
  id: string;
  tenant_id: string;
  sucursal_id: string;
  nombre: string;
  /** 'HH:MM:SS' */
  hora_entrada: string;
  hora_salida: string;
  hora_inicio_comida: string | null;
  hora_fin_comida: string | null;
  /** 1 = lunes … 7 = domingo */
  dias_laborales: number[];
  tolerancia_min: number;
  anticipacion_min: number;
  minutos_minimos_extra?: number;
  empleados_asignados?: number;
  activo?: boolean;
  sucursal?: { id: string; nombre: string };
  empresa?: { id: string; nombre: string };
}

export interface HorarioPayload {
  sucursal_id?: string;
  nombre: string;
  hora_entrada: string;
  hora_salida: string;
  hora_inicio_comida: string | null;
  hora_fin_comida: string | null;
  dias_laborales: number[];
  tolerancia_min: number;
  anticipacion_min: number;
  minutos_minimos_extra?: number;
}

export const DIAS_SEMANA = [
  { valor: 1, corto: 'L', nombre: 'Lunes' },
  { valor: 2, corto: 'M', nombre: 'Martes' },
  { valor: 3, corto: 'X', nombre: 'Miércoles' },
  { valor: 4, corto: 'J', nombre: 'Jueves' },
  { valor: 5, corto: 'V', nombre: 'Viernes' },
  { valor: 6, corto: 'S', nombre: 'Sábado' },
  { valor: 7, corto: 'D', nombre: 'Domingo' },
];

@Injectable({ providedIn: 'root' })
export class HorariosService {
  private apiUrl = `${environment.apiUrl}/horarios`;

  constructor(private http: HttpClient) {}

  /** El backend limita al supervisor a su sucursal; el superadmin puede filtrar. */
  listar(filtro: { tenant_id?: string; sucursal_id?: string } = {}): Observable<Horario[]> {
    let params = new HttpParams();
    if (filtro.tenant_id) params = params.set('tenant_id', filtro.tenant_id);
    if (filtro.sucursal_id) params = params.set('sucursal_id', filtro.sucursal_id);
    return this.http.get<Horario[]>(this.apiUrl, { params });
  }

  crear(payload: HorarioPayload): Observable<Horario> {
    return this.http.post<Horario>(this.apiUrl, payload);
  }

  actualizar(id: string, payload: Partial<HorarioPayload>): Observable<Horario> {
    return this.http.patch<Horario>(`${this.apiUrl}/${id}`, payload);
  }

  /** Activa o inactiva el horario (nunca se borra). */
  cambiarEstado(id: string, activo: boolean): Observable<Horario> {
    return this.http.patch<Horario>(`${this.apiUrl}/${id}/estado`, { activo });
  }

  /** horarioId = null quita el horario del empleado. */
  /** Asigna desde `desde` (YYYY-MM-DD); los días anteriores conservan su horario. */
  asignar(empleadoId: string, horarioId: string | null, desde?: string): Observable<unknown> {
    return this.http.put(`${this.apiUrl}/asignaciones/${empleadoId}`, {
      horario_id: horarioId,
      ...(desde && { desde }),
    });
  }
}
