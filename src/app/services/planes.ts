import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export type CodigoPlan = 'BASICO' | 'INTEGRAL';

export interface PlanActual {
  tenant_id: string | null;
  /** null = empresa sin administrador (sin restricciones de plan). */
  plan: CodigoPlan | null;
  nombre: string | null;
  limite_empleados: number | null;
  funciones: { incidencias: boolean; horasExtra: boolean; nomina: boolean };
}

export const NOMBRES_PLAN: Record<CodigoPlan, string> = {
  BASICO: 'Integración básica',
  INTEGRAL: 'Solución integral',
};

/** Plan de la empresa activa (lo asigna el superadmin al administrador). */
@Injectable({ providedIn: 'root' })
export class PlanesService {
  constructor(private http: HttpClient) {}

  actual(): Observable<PlanActual> {
    return this.http.get<PlanActual>(`${environment.apiUrl}/planes/actual`);
  }
}
