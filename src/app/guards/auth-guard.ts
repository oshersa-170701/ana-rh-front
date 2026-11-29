import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';

// 🛡️ CONTROL 1: Exclusivo para rutas de Super Admin (/dashboard, /empresas, etc.)
export const superadminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLoggedIn() && authService.getUserRole() === 'superadmin') {
    return true;
  }

  // Si no es superadmin, lo sacamos al login y limpiamos rastros
  console.warn('Acceso denegado: Se requería rol Superadmin');
  authService.logout();
  return false;
};

// 🛡️ Rutas compartidas por superadmin, administrador y supervisor (ej. Asistencias).
// El backend vuelve a validar el rol y limita a cada quien a su alcance.
export const staffGuard: CanActivateFn = () => {
  const authService = inject(AuthService);

  if (authService.isLoggedIn() && (authService.esSuperadmin() || authService.esOperativo())) {
    return true;
  }

  authService.logout();
  return false;
};

// 🛡️ CONTROL 2: Pantallas operativas (supervisor y administrador de empresas)
export const supervisorGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLoggedIn() && authService.esOperativo()) {
    return true;
  }

  // Si no es supervisor ni administrador, revocamos y mandamos al login
  console.warn('Acceso denegado: Se requería rol Supervisor o Administrador');
  authService.logout();
  return false;
};

// 🛡️ Alta de supervisores (y administradores): superadmin y administrador
export const gestionAccesosGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  if (authService.isLoggedIn() && (authService.esSuperadmin() || authService.esAdministrador())) {
    return true;
  }
  authService.logout();
  return false;
};