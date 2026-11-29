import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AlcanceSupervisor, EmpresaBasica } from './auth';

export interface Supervisor {
  id: string;
  nombre_completo: string;
  puesto: string | null;
  user: string;
  estatus: boolean;
  acceso_activo: boolean;
  /** Empresas (sucursal_id null = toda) y sucursales que supervisa. */
  alcances: AlcanceSupervisor[];
  tenant_id: string;
  sucursal_id: string;
  empresa?: EmpresaBasica;
  sucursal?: EmpresaBasica;
}

export interface Administrador {
  id: string;
  user: string;
  nombre: string | null;
  rol: 'superadmin' | 'admin_empresa';
  activo: boolean;
  empresas: EmpresaBasica[];
  created_at: string;
}

/** Accesos al panel: supervisores (empleados) y administradores (cuentas de usuarios). */
@Injectable({ providedIn: 'root' })
export class AccesosService {
  private empleados = `${environment.apiUrl}/empleados`;
  private usuarios = `${environment.apiUrl}/usuarios`;

  constructor(private http: HttpClient) {}

  // ── Supervisores ──
  listarSupervisores(): Observable<Supervisor[]> {
    return this.http.get<Supervisor[]>(`${this.empleados}/supervisores`);
  }

  asignarAcceso(
    empleadoId: string,
    datos: { user: string; password?: string; alcances: { tenant_id: string; sucursal_id: string | null }[] },
  ) {
    return this.http.put<{ id: string }>(`${this.empleados}/${empleadoId}/acceso`, datos);
  }

  /** Suspende o reactiva el acceso (el usuario se conserva). */
  cambiarAcceso(empleadoId: string, activo: boolean) {
    return this.http.patch(`${this.empleados}/${empleadoId}/acceso/estado`, { activo });
  }

  // ── Administradores (solo superadmin) ──
  listarUsuarios(): Observable<Administrador[]> {
    return this.http.get<Administrador[]>(this.usuarios);
  }

  crearAdministrador(datos: { user: string; password_hash: string; nombre?: string; tenant_ids: string[] }) {
    return this.http.post<Administrador>(this.usuarios, { ...datos, rol: 'admin_empresa' });
  }

  actualizarUsuario(
    id: string,
    datos: { password_hash?: string; nombre?: string; activo?: boolean; tenant_ids?: string[] },
  ) {
    return this.http.patch<Administrador>(`${this.usuarios}/${id}`, datos);
  }

}
