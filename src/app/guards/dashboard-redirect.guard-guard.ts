import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth';

export const dashboardRedirectGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const role = authService.getUserRole();

  if (authService.isLoggedIn()) {
    // 🏢 Supervisor y administrador van a su panel operativo
    if (role === 'admin_sucursal' || role === 'admin_empresa') {
      router.navigate(['/dashboard/home-supervisor']);
      return false;
    }
    // 👑 Si es superadmin, permitimos que pase al home-admin original (devuelve true)
    if (role === 'superadmin') {
      return true;
    }
  }

  router.navigate(['/login']);
  return false;
};