import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

/** Módulos que el plan deja ver y funciones incluidas. */
export type Permiso =
  | 'personal'
  | 'asistencias'
  | 'horarios'
  | 'calendario'
  | 'nomina'
  | 'supervisores'
  | 'incidencias'
  | 'horasExtra'
  | 'exportacion'
  | 'kioscoSinConexion';

export type Permisos = Record<Permiso, boolean>;

export const TODOS_LOS_PERMISOS: Permisos = {
  personal: true,
  asistencias: true,
  horarios: true,
  calendario: true,
  nomina: true,
  supervisores: true,
  incidencias: true,
  horasExtra: true,
  exportacion: true,
  kioscoSinConexion: true,
};

/** Plan y permisos de la empresa/sucursal activa del usuario. */
export interface PlanActual {
  tenant_id: string | null;
  sucursal_id: string | null;
  /** null = sin plan (sin restricciones) o vista de varias sucursales. */
  plan: { nombre: string; vigente_hasta: string | null; vencido: boolean; limite_empleados: number } | null;
  permisos: Permisos;
}

export const PLAN_SIN_RESTRICCIONES: PlanActual = {
  tenant_id: null,
  sucursal_id: null,
  plan: null,
  permisos: { ...TODOS_LOS_PERMISOS },
};

export interface Plan {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio_configuracion: number | string;
  precio_mensual: number | string;
  limite_empleados: number;
  funciones: Permisos;
  activo: boolean;
  sucursales_asignadas?: number;
}

export interface PlanDatos {
  nombre: string;
  descripcion?: string;
  precio_configuracion: number;
  precio_mensual: number;
  limite_empleados: number;
  funciones: Permisos;
}

export interface SucursalConPlan {
  id: string;
  nombre: string;
  activo: boolean;
  tenant_id: string;
  empresa: string;
  administradores: string | null;
  colaboradores: number;
  plan: {
    plan_id: string;
    nombre: string;
    limite_empleados: number;
    vigente_desde: string;
    vigente_hasta: string | null;
    vencido: boolean;
    notas: string | null;
  } | null;
}

export interface CatalogoPermisos {
  modulos: { clave: Permiso; nombre: string }[];
  funciones: { clave: Permiso; nombre: string }[];
}

/** Planes por sucursal: el superadmin los crea y los asigna. */
@Injectable({ providedIn: 'root' })
export class PlanesService {
  private url = `${environment.apiUrl}/planes`;

  constructor(private http: HttpClient) {}

  actual(): Observable<PlanActual> {
    return this.http.get<PlanActual>(`${this.url}/actual`);
  }

  catalogoPermisos(): Observable<CatalogoPermisos> {
    return this.http.get<CatalogoPermisos>(`${this.url}/catalogo-permisos`);
  }

  listar(): Observable<Plan[]> {
    return this.http.get<Plan[]>(this.url);
  }

  crear(datos: PlanDatos): Observable<Plan> {
    return this.http.post<Plan>(this.url, datos);
  }

  actualizar(id: string, datos: Partial<PlanDatos>): Observable<Plan> {
    return this.http.patch<Plan>(`${this.url}/${id}`, datos);
  }

  cambiarEstado(id: string, activo: boolean): Observable<Plan> {
    return this.http.patch<Plan>(`${this.url}/${id}/estado`, { activo });
  }

  sucursales(): Observable<SucursalConPlan[]> {
    return this.http.get<SucursalConPlan[]>(`${this.url}/sucursales`);
  }

  asignar(sucursalId: string, datos: { plan_id: string; vigente_hasta?: string | null; notas?: string }) {
    return this.http.put(`${this.url}/sucursales/${sucursalId}`, datos);
  }

  quitar(sucursalId: string) {
    return this.http.patch(`${this.url}/sucursales/${sucursalId}/quitar`, {});
  }
}
