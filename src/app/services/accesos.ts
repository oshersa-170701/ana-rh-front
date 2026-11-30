import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AlcanceSupervisor, EmpresaBasica } from './auth';

/** Tipo de acceso guardado en el empleado. */
export type TipoAcceso = 'SUPERVISOR' | 'ADMINISTRADOR';

/** Empleado con acceso al panel (supervisor o administrador). */
export interface Supervisor {
  id: string;
  nombre_completo: string;
  puesto: string | null;
  curp?: string;
  foto_perfil_url?: string | null;
  tipo_acceso: TipoAcceso | null;
  /** Administrador: plan y tope de colaboradores por sucursal. */
  plan?: 'BASICO' | 'INTEGRAL' | null;
  limite_empleados?: number | null;
  /** Supervisor: administradores a cargo. */
  jefes?: { id: string; nombre: string }[];
  user: string;
  estatus: boolean;
  acceso_activo: boolean;
  /** Empresas (sucursal_id null = toda) y sucursales que supervisa o administra. */
  alcances: AlcanceSupervisor[];
  tenant_id: string;
  sucursal_id: string;
  empresa?: EmpresaBasica;
  sucursal?: EmpresaBasica;
}

/** Accesos al panel: supervisores y administradores (ambos son empleados). */
@Injectable({ providedIn: 'root' })
export class AccesosService {
  private empleados = `${environment.apiUrl}/empleados`;

  constructor(private http: HttpClient) {}

  /** Supervisores y administradores; tipo filtra en el servidor. */
  listarSupervisores(tipo?: TipoAcceso): Observable<Supervisor[]> {
    return this.http.get<Supervisor[]>(`${this.empleados}/supervisores`, tipo ? { params: { tipo } } : {});
  }

  asignarAcceso(
    empleadoId: string,
    datos: {
      tipo: TipoAcceso;
      user: string;
      password?: string;
      alcances: { tenant_id: string; sucursal_id: string | null }[];
      jefes?: string[];
      plan?: 'BASICO' | 'INTEGRAL';
      limite_empleados?: number;
    },
  ) {
    return this.http.put<{ id: string }>(`${this.empleados}/${empleadoId}/acceso`, datos);
  }

  /** Suspende o reactiva el acceso (el usuario se conserva). */
  cambiarAcceso(empleadoId: string, activo: boolean) {
    return this.http.patch(`${this.empleados}/${empleadoId}/acceso/estado`, { activo });
  }
}
