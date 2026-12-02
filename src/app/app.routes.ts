import { Routes } from '@angular/router';
import { gestionAccesosGuard, staffGuard, superadminGuard, supervisorGuard } from './guards/auth-guard';
import { planGuard } from './guards/plan-guard';
import { dashboardRedirectGuard } from './guards/dashboard-redirect.guard-guard';
export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.page').then(m => m.LoginPage)
  },
  // 🤖 ✨ RUTA RESTAURADA: Libre de guards para que la tablet/kiosco pueda escanear rostros de inmediato
  {
    path: 'reconocimiento-facial',
    loadComponent: () => import('./reconocimiento-facial/reconocimiento-facial.page').then(m => m.ReconocimientoFacialPage)
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./pages/dashboard/dashboard.page').then(m => m.DashboardPage),
    children: [
      // 🛡️ RUTAS EXCLUSIVAS DEL SUPERVISOR DE SUCURSAL
      {
        path: 'empleados-supervisor',
        loadComponent: () => import('./pages/admin/empleados-supervisor/empleados-supervisor.page').then(m => m.EmpleadosSupervisorPage),
        canActivate: [supervisorGuard, planGuard('personal')], // 👈 Solo entra el supervisor
        data: { title: 'Mi Personal', isHome: false }
      },
      {
        path: 'nominas',
        loadComponent: () => import('./pages/admin/nominas/nominas.page').then(m => m.NominasPage),
        canActivate: [supervisorGuard, planGuard('nomina')], // 👈 Solo entra el supervisor
        data: { title: 'Nóminas', isHome: false }
      },
      {
        path: 'asistencias',
        loadComponent: () => import('./pages/admin/asistencias/asistencias.page').then(m => m.AsistenciasPage),
        canActivate: [staffGuard, planGuard('asistencias')], // 👈 Superadmin (todas las sucursales) y supervisor (la suya)
        data: { title: 'Asistencias', isHome: false }
      },
      {
        path: 'kioscos',
        loadComponent: () => import('./pages/admin/kioscos/kioscos.page').then(m => m.KioscosPage),
        canActivate: [superadminGuard], // 👈 Solo superadmin: la activación de kioscos está ligada al cobro
        data: { title: 'Kioscos', isHome: false }
      },
      {
        path: 'accesos',
        loadComponent: () => import('./pages/admin/accesos/accesos.page').then((m) => m.AccesosPage),
        canActivate: [gestionAccesosGuard, planGuard('supervisores')], // 👈 Superadmin (administradores y supervisores) y administrador (sus supervisores)
        data: { title: 'Accesos', isHome: false }
      },
      {
        path: 'calendario',
        loadComponent: () => import('./pages/admin/calendario/calendario.page').then(m => m.CalendarioPage),
        canActivate: [staffGuard, planGuard('calendario')], // 👈 Supervisor (su sucursal) y superadmin (toda la empresa)
        data: { title: 'Calendario laboral', isHome: false }
      },
      {
        path: 'horarios',
        loadComponent: () => import('./pages/admin/horarios/horarios.page').then(m => m.HorariosPage),
        canActivate: [staffGuard, planGuard('horarios')], // 👈 Supervisor (su sucursal) y superadmin (todas)
        data: { title: 'Horarios', isHome: false }
      },
      {
        path: 'home-supervisor',
        loadComponent: () => import('./pages/admin/home-supervisor/home-supervisor.page').then(m => m.HomeSupervisorPage),
        canActivate: [supervisorGuard], // 👈 Solo entra el supervisor
        data: { title: 'Panel Supervisor', isHome: true }
      },

      // 🛡️ RUTAS EXCLUSIVAS DEL SUPER ADMIN
      {
        path: 'empresas',
        loadComponent: () => import('./pages/admin/empresas/empresas.page').then(m => m.EmpresasPage),
        canActivate: [superadminGuard], // 👈 Solo entra el superadmin
        data: { title: 'Gestión de Empresas', isHome: false }
      },
      {
        path: 'sucursales',
        loadComponent: () => import('./pages/admin/sucursales/sucursales.page').then(m => m.SucursalesPage),
        canActivate: [superadminGuard], // 👈 Solo entra el superadmin
        data: { title: 'Gestión de Sucursales', isHome: false }
      },
      {
        path: 'planes',
        loadComponent: () => import('./pages/admin/planes/planes.page').then(m => m.PlanesPage),
        canActivate: [superadminGuard], // 👈 Solo superadmin: planes por sucursal (cobro)
        data: { title: 'Planes', isHome: false }
      },
      {
        path: 'empleados',
        loadComponent: () => import('./pages/admin/accesos/accesos.page').then(m => m.AccesosPage),
        canActivate: [superadminGuard], // 👈 Superadmin: supervisores y administradores (pantalla unificada)
        data: { title: 'Gestión de Empleados', isHome: false }
      },

      // 🔄 RUTA DE REDIRECCIÓN INTELIGENTE AL ENTRAR AL PARENT PATH
      {
        path: '', 
        loadComponent: () => import('./pages/admin/home-admin/home-admin.page').then(m => m.HomeAdminPage),
        canActivate: [dashboardRedirectGuard], // 🔥 Desvía al supervisor a su panel y deja pasar al superadmin
        data: { title: 'Panel de Control', isHome: true }
      }
    ]
  },
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  // Debe ser la última ruta: todo lo que no coincida regresa al login
  {
    path: '**',
    redirectTo: 'login'
  },
];