import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Router } from '@angular/router';

export type RolSesion = 'superadmin' | 'admin_empresa' | 'admin_sucursal';
export type AlcanceSupervisor = 'SUCURSAL' | 'EMPRESA';
export interface EmpresaBasica {
  id: string;
  nombre: string;
}

/** Llaves de la sesión en localStorage (todas empiezan con admin_). */
const LLAVES = [
  'admin_token',
  'admin_user',
  'admin_role',
  'admin_user_id',
  'admin_tenant_id',
  'admin_sucursal_id',
  'admin_empresa_nombre',
  'admin_sucursal_nombre',
  'admin_user_username',
  'admin_alcance',
  'admin_empresas',
  'admin_sucursal_propia',
];

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  // Cuentas de la tabla usuarios (superadmin y administradores) y supervisores (empleados)
  private usuariosUrl = `${environment.apiUrl}/usuarios/login`;
  private empleadoUrl = `${environment.apiUrl}/empleados/login`;

  private inactivityTimer: any;
  private readonly SESSION_TIMEOUT = 15 * 60 * 1000; // 15 minutos

  constructor(private http: HttpClient, private router: Router) {}

  /** Login de superadmin o administrador de empresas (tabla usuarios). */
  loginSuperadmin(user: string, password_hash: string): Observable<any> {
    return this.http.post<any>(this.usuariosUrl, { user, password_hash }).pipe(
      tap((res) => {
        if (!res?.token) return;
        this.limpiarSesion();
        const rol: RolSesion = res.rol === 'admin_empresa' ? 'admin_empresa' : 'superadmin';
        localStorage.setItem('admin_token', res.token);
        localStorage.setItem('admin_user', res.nombre || res.user || user);
        localStorage.setItem('admin_user_id', res.id ?? '');
        localStorage.setItem('admin_role', rol);
        if (rol === 'admin_empresa') {
          const empresas: EmpresaBasica[] = res.empresas ?? [];
          localStorage.setItem('admin_empresas', JSON.stringify(empresas));
          // Empieza con la primera empresa y todas sus sucursales
          if (empresas[0]) this.setEmpresaActiva(empresas[0]);
        }
      }),
    );
  }

  /** Login del supervisor (empleado con acceso). */
  loginEmpleadoAdmin(user: string, password_hash: string): Observable<any> {
    return this.http.post<any>(this.empleadoUrl, { user, password_hash }).pipe(
      tap((res) => {
        if (!res?.token) return;
        this.limpiarSesion();
        localStorage.setItem('admin_token', res.token);
        localStorage.setItem('admin_user', res.nombre_completo || user);
        localStorage.setItem('admin_user_id', res.id);
        localStorage.setItem('admin_role', 'admin_sucursal');
        localStorage.setItem('admin_alcance', res.alcance === 'EMPRESA' ? 'EMPRESA' : 'SUCURSAL');
        localStorage.setItem('admin_tenant_id', res.tenant_id);
        localStorage.setItem('admin_empresa_nombre', res.empresa_nombre);
        localStorage.setItem('admin_sucursal_propia', res.sucursal_id ?? '');
        // Contexto inicial: su propia sucursal
        localStorage.setItem('admin_sucursal_id', res.sucursal_id);
        localStorage.setItem('admin_sucursal_nombre', res.sucursal_nombre);
      }),
    );
  }

  private limpiarSesion() {
    for (const llave of LLAVES) localStorage.removeItem(llave);
  }

  logout() {
    this.limpiarSesion();
    this.stopInactivityTimer();
    this.router.navigate(['/login']);
  }

  resetInactivityTimer() {
    this.stopInactivityTimer();
    this.inactivityTimer = setTimeout(() => {
      console.warn('Sesión expirada por inactividad');
      this.logout();
    }, this.SESSION_TIMEOUT);
  }

  private stopInactivityTimer() {
    if (this.inactivityTimer) clearTimeout(this.inactivityTimer);
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('admin_token');
  }

  // ── Rol y alcance ──────────────────────────────────────────

  getUserRole(): RolSesion | null {
    return localStorage.getItem('admin_role') as RolSesion | null;
  }

  esSuperadmin(): boolean {
    return this.getUserRole() === 'superadmin';
  }

  esAdministrador(): boolean {
    return this.getUserRole() === 'admin_empresa';
  }

  /** Administrador y supervisor: comparten las pantallas operativas. */
  esOperativo(): boolean {
    const rol = this.getUserRole();
    return rol === 'admin_empresa' || rol === 'admin_sucursal';
  }

  getAlcance(): AlcanceSupervisor {
    return localStorage.getItem('admin_alcance') === 'EMPRESA' ? 'EMPRESA' : 'SUCURSAL';
  }

  /** Superadmin, administrador y supervisor con alcance de empresa. */
  veTodaLaEmpresa(): boolean {
    const rol = this.getUserRole();
    return rol === 'superadmin' || rol === 'admin_empresa' || this.getAlcance() === 'EMPRESA';
  }

  // ── Empresa y sucursal activas (administrador / supervisor de empresa) ──

  getEmpresas(): EmpresaBasica[] {
    try {
      return JSON.parse(localStorage.getItem('admin_empresas') || '[]');
    } catch {
      return [];
    }
  }

  getTenantId(): string | null {
    return localStorage.getItem('admin_tenant_id');
  }

  /** Sucursal activa; vacío = todas las sucursales de la empresa. */
  getSucursalId(): string | null {
    return localStorage.getItem('admin_sucursal_id');
  }

  getEmpresaNombre(): string {
    return localStorage.getItem('admin_empresa_nombre') || '';
  }

  getSucursalNombre(): string {
    return localStorage.getItem('admin_sucursal_nombre') || '';
  }

  setEmpresaActiva(empresa: EmpresaBasica) {
    localStorage.setItem('admin_tenant_id', empresa.id);
    localStorage.setItem('admin_empresa_nombre', empresa.nombre);
    this.setSucursalActiva(null);
  }

  /** null = todas las sucursales (solo quien ve toda la empresa). */
  setSucursalActiva(sucursal: EmpresaBasica | null) {
    localStorage.setItem('admin_sucursal_id', sucursal?.id ?? '');
    localStorage.setItem('admin_sucursal_nombre', sucursal?.nombre ?? 'Todas las sucursales');
  }
}
