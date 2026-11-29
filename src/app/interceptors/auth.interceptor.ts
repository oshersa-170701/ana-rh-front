import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth';
import { CABECERA_KIOSCO } from '../services/kioscos';
import { environment } from 'src/environments/environment';

/**
 * Adjunta el JWT (y la empresa/sucursal activas) a cada petición y, si el backend responde 401
 * (token ausente, inválido o expirado), cierra la sesión.
 * Las peticiones del kiosco se autentican con su propio código y se dejan
 * intactas: un 401 del kiosco no debe cerrar la sesión de un usuario.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.headers.has(CABECERA_KIOSCO)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const token = localStorage.getItem('admin_token');

  const cabeceras: Record<string, string> = {};
  if (token) cabeceras['Authorization'] = `Bearer ${token}`;

  // Administrador y supervisor: empresa/sucursal activas. El backend las
  // valida contra su alcance; el superadmin elige en cada pantalla.
  if (token && auth.esOperativo() && req.url.startsWith(environment.apiUrl)) {
    const empresa = auth.getTenantId();
    const sucursal = auth.getSucursalId();
    if (empresa) cabeceras['X-Empresa-Id'] = empresa;
    if (sucursal) cabeceras['X-Sucursal-Id'] = sucursal;
  }

  const peticion = Object.keys(cabeceras).length ? req.clone({ setHeaders: cabeceras }) : req;

  return next(peticion).pipe(
    catchError((error: HttpErrorResponse) => {
      const esLogin = req.url.endsWith('/login');
      if (error.status === 401 && token && !esLogin) {
        auth.logout();
      }
      return throwError(() => error);
    }),
  );
};
