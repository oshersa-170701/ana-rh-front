import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ToastController } from '@ionic/angular/standalone';
import { catchError, map, of } from 'rxjs';
import { AuthService } from '../services/auth';
import { Permiso, PlanesService } from '../services/planes';

const NOMBRES: Partial<Record<Permiso, string>> = {
  personal: 'Mi personal',
  asistencias: 'Asistencias',
  horarios: 'Horarios',
  calendario: 'Calendario laboral',
  nomina: 'Nómina',
  supervisores: 'Supervisores',
};

/**
 * Deja entrar a un módulo solo si el plan de la sucursal (o de alguna sucursal
 * visible, cuando se ve toda la empresa) lo incluye. Si no, regresa al panel
 * con un aviso. El backend vuelve a validarlo en cada petición.
 */
export const planGuard = (permiso: Permiso): CanActivateFn => () => {
  const auth = inject(AuthService);
  if (auth.esSuperadmin()) return true;

  const router = inject(Router);
  const toast = inject(ToastController);
  return inject(PlanesService).actual().pipe(
    map((p) => {
      if (p.permisos[permiso]) return true;
      const motivo = p.plan?.vencido ? `El plan ${p.plan.nombre} venció` : `Tu plan no incluye ${NOMBRES[permiso] ?? 'este módulo'}`;
      toast.create({ message: `${motivo}. Pide al administrador del sistema que lo actualice.`, duration: 4000, color: 'warning', position: 'top' }).then((t) => t.present());
      return router.createUrlTree(['/dashboard/home-supervisor']);
    }),
    // Si no se puede consultar el plan, deja pasar: el backend decide.
    catchError(() => of(true)),
  );
};
