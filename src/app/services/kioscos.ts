import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { EmpleadoIdentificado, TipoEvento } from '../models1/empleado.interface';
import type { ChecadaPendiente, PadronKiosco } from './kiosco-offline';

/** Cabecera con la que la tableta se identifica ante el backend. */
export const CABECERA_KIOSCO = 'X-Kiosco-Token';
const CLAVE_CODIGO = 'kiosco_codigo';

export interface Kiosco {
  id: string;
  tenant_id: string;
  sucursal_id: string;
  nombre: string;
  token_pista: string;
  /** false = suspendido por el superadmin. */
  activo: boolean;
  ultimo_uso: string | null;
  created_at: string;
  sucursal?: { id: string; nombre: string };
  empresa?: { id: string; nombre: string };
}

export interface SesionKiosco {
  id: string;
  nombre: string;
  sucursal_nombre: string | null;
  empresa_nombre: string | null;
}

/** Lo que usa la tableta: su código de activación y las llamadas del kiosco. */
@Injectable({ providedIn: 'root' })
export class KioscoDispositivoService {
  private url = environment.apiUrl;

  constructor(private http: HttpClient) {}

  get codigo(): string | null {
    try {
      return localStorage.getItem(CLAVE_CODIGO);
    } catch {
      return null;
    }
  }

  guardarCodigo(codigo: string) {
    localStorage.setItem(CLAVE_CODIGO, codigo.trim().toUpperCase());
  }

  olvidarCodigo() {
    localStorage.removeItem(CLAVE_CODIGO);
  }

  private headers(codigo = this.codigo ?? ''): HttpHeaders {
    return new HttpHeaders({ [CABECERA_KIOSCO]: codigo });
  }

  /** Valida un código (el guardado o uno recién tecleado). */
  sesion(codigo?: string): Observable<SesionKiosco> {
    return this.http.get<SesionKiosco>(`${this.url}/kioscos/sesion`, { headers: this.headers(codigo) });
  }

  reconocer(descriptor: number[]): Observable<EmpleadoIdentificado | { reconocido: false }> {
    return this.http.post<EmpleadoIdentificado | { reconocido: false }>(
      `${this.url}/empleados/reconocer`,
      { descriptor },
      { headers: this.headers() },
    );
  }

  registrar(payload: { empleado_id: string; tipo_evento: TipoEvento; score_confianza_ia: number; id_cliente: string }) {
    return this.http.post(`${this.url}/asistencias/kiosco`, payload, { headers: this.headers() });
  }

  /** Rostros y estado del día del personal de la sucursal (para trabajar sin internet). */
  padron(): Observable<PadronKiosco> {
    return this.http.get<PadronKiosco>(`${this.url}/asistencias/kiosco/padron`, { headers: this.headers() });
  }

  /** Envía las checadas capturadas sin internet. */
  sincronizar(registros: ChecadaPendiente[]) {
    const cuerpo = registros.map(({ nombre, ...r }) => r);
    return this.http.post<{
      registradas: number;
      duplicadas: number;
      rechazadas: number;
      resultados: { id_cliente: string; estado: string; motivo?: string }[];
    }>(`${this.url}/asistencias/kiosco/sincronizar`, { registros: cuerpo }, { headers: this.headers() });
  }
}

/** Administración de kioscos: solo superadmin (la activación está ligada al cobro). */
@Injectable({ providedIn: 'root' })
export class KioscosService {
  private url = `${environment.apiUrl}/kioscos`;

  constructor(private http: HttpClient) {}

  listar(filtro: { tenant_id?: string; sucursal_id?: string } = {}): Observable<Kiosco[]> {
    let params = new HttpParams();
    if (filtro.tenant_id) params = params.set('tenant_id', filtro.tenant_id);
    if (filtro.sucursal_id) params = params.set('sucursal_id', filtro.sucursal_id);
    return this.http.get<Kiosco[]>(this.url, { params });
  }

  /** Devuelve el código de activación: solo se muestra esta vez. */
  crear(nombre: string, sucursalId: string): Observable<{ kiosco: Kiosco; codigo: string }> {
    return this.http.post<{ kiosco: Kiosco; codigo: string }>(this.url, { nombre, sucursal_id: sucursalId });
  }

  /** Activa o suspende el kiosco; su código no cambia. */
  cambiarEstado(id: string, activo: boolean): Observable<unknown> {
    return this.http.patch(`${this.url}/${id}/estado`, { activo });
  }

  regenerar(id: string): Observable<{ kiosco_id: string; codigo: string }> {
    return this.http.post<{ kiosco_id: string; codigo: string }>(`${this.url}/${id}/regenerar`, {});
  }

}
