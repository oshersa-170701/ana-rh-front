import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { Router } from '@angular/router';

export type RolSesion = 'superadmin' | 'admin_empresa' | 'admin_sucursal';
export interface EmpresaBasica {
  id: string;
  nombre: string;
}

/** Empresa (sucursal_id null = toda) o sucursal que supervisa un supervisor. */
export interface AlcanceSupervisor {
  tenant_id: string;
  sucursal_id: string | null;
  empresa_nombre?: string;
  sucursal_nombre?: string | null;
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
  'admin_alcances',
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
        const alcances: AlcanceSupervisor[] = res.alcances ?? [];
        if (res.rol === 'admin_empresa') {
          // Administrador: empresas completas
          localStorage.setItem('admin_role', 'admin_empresa');
          const empresas = new Map<string, EmpresaBasica>();
          for (const a of alcances) empresas.set(a.tenant_id, { id: a.tenant_id, nombre: a.empresa_nombre ?? '' });
          localStorage.setItem('admin_empresas', JSON.stringify([...empresas.values()]));
          const inicial = empresas.get(res.tenant_id) ?? [...empresas.values()][0];
          if (inicial) this.setEmpresaActiva(inicial);
          return;
        }
        localStorage.setItem('admin_role', 'admin_sucursal');
        localStorage.setItem('admin_alcances', JSON.stringify(alcances));
        localStorage.setItem('admin_sucursal_propia', res.sucursal_id ?? '');
        // Contexto inicial: su propia sucursal si la supervisa; si no, su primer alcance
        const propio =
          alcances.find((a) => a.tenant_id === res.tenant_id && (a.sucursal_id === res.sucursal_id || a.sucursal_id === null)) ??
          alcances[0];
        if (propio) {
          this.setEmpresaActiva({ id: propio.tenant_id, nombre: propio.empresa_nombre ?? res.empresa_nombre });
          const sucursalInicial =
            propio.sucursal_id ?? (propio.tenant_id === res.tenant_id ? res.sucursal_id : null);
          const nombre = propio.sucursal_id ? propio.sucursal_nombre : res.sucursal_nombre;
          if (sucursalInicial) this.setSucursalActiva({ id: sucursalInicial, nombre: nombre ?? '' });
        }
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

  /** Alcances del supervisor (vacío para otros roles). */
  getAlcances(): AlcanceSupervisor[] {
    try {
      return JSON.parse(localStorage.getItem('admin_alcances') || '[]');
    } catch {
      return [];
    }
  }

  /**
   * Sucursales que puede ver en una empresa: null = todas (superadmin,
   * administrador o supervisor de toda la empresa); si no, la lista.
   */
  sucursalesPermitidas(tenantId: string | null = this.getTenantId()): EmpresaBasica[] | null {
    if (this.getUserRole() !== 'admin_sucursal') return null;
    const deEmpresa = this.getAlcances().filter((a) => a.tenant_id === tenantId);
    if (deEmpresa.some((a) => a.sucursal_id === null)) return null;
    return deEmpresa.map((a) => ({ id: a.sucursal_id!, nombre: a.sucursal_nombre ?? '' }));
  }

  /** Ve todas las sucursales de la empresa activa. */
  veTodaLaEmpresa(): boolean {
    return this.sucursalesPermitidas() === null;
  }

  // ── Empresa y sucursal activas (administrador / supervisor de empresa) ──

  /** Empresas entre las que puede elegir (administrador o supervisor). */
  getEmpresas(): EmpresaBasica[] {
    if (this.getUserRole() === 'admin_sucursal') {
      const unicas = new Map<string, EmpresaBasica>();
      for (const a of this.getAlcances()) unicas.set(a.tenant_id, { id: a.tenant_id, nombre: a.empresa_nombre ?? '' });
      return [...unicas.values()];
    }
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

  /** Cambia la empresa activa: todas sus sucursales o, si solo ve algunas, la primera. */
  setEmpresaActiva(empresa: EmpresaBasica) {
    localStorage.setItem('admin_tenant_id', empresa.id);
    localStorage.setItem('admin_empresa_nombre', empresa.nombre);
    const permitidas = this.sucursalesPermitidas(empresa.id);
    this.setSucursalActiva(permitidas?.[0] ?? null);
  }

  /** null = todas las sucursales (solo quien ve toda la empresa). */
  setSucursalActiva(sucursal: EmpresaBasica | null) {
    localStorage.setItem('admin_sucursal_id', sucursal?.id ?? '');
    localStorage.setItem('admin_sucursal_nombre', sucursal?.nombre ?? 'Todas las sucursales');
  }
}
