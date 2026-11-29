import { environment } from 'src/environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

// Definimos la interfaz local para el tipado de la tabla y las relaciones
export interface Empleado {
  id?: string;
  tenant_id: string;
  sucursal_id: string;
  nombre_completo: string;
  curp: string;
  nss?: string;
  salario_diario: number;
  puesto: string;
  foto_perfil_url?: string;
  face_embedding?: string;
  estatus: number; // 1: Activo, 0: Inactivo
  created_at?: Date;
  empresa?: { nombre: string };
  sucursal?: { nombre: string };
  horario_id?: string | null; // Horario asignado (módulo Horarios)
  user?: string | null; // 👈 Nombre de usuario para el login de sistema
  password_hash?: string | null; // 👈 Hash de contraseña para el login de sistema
}

@Injectable({
  providedIn: 'root'
})
export class EmpleadosService {
  private apiUrl = `${environment.apiUrl}/empleados`;

  constructor(private http: HttpClient) { }

  // ✨ Trae todos los empleados (con sus relaciones cargadas desde NestJS)
  getEmpleados(): Observable<Empleado[]> {
    return this.http.get<Empleado[]>(this.apiUrl);
  }

  // ✨ Trae un solo empleado por su UUID
  getEmpleadoById(id: string): Observable<Empleado> {
    return this.http.get<Empleado>(`${`${this.apiUrl}/${id}`}`);
  }

  // 🚀 Tu método original: Envía FormData (Campos + Archivo de Imagen)
  crearEmpleado(formData: FormData): Observable<any> {
    return this.http.post(this.apiUrl, formData);
  }

  // 🔄 Actualiza al empleado. Nota: Si mandas imagen nueva usas FormData, si solo editas texto un objeto Partial<Empleado>
  updateEmpleado(id: string, data: any): Observable<any> {
    return this.http.patch(`${`${this.apiUrl}/${id}`}`, data);
  }

  /** Activa o inactiva al empleado (nunca se borra). */
  cambiarEstatus(id: string, activo: boolean): Observable<any> {
    return this.http.patch(`${this.apiUrl}/${id}/estatus`, { activo });
  }

  // El reconocimiento y el registro del kiosco viven en KioscoDispositivoService
  // (services/kioscos.ts), que envía el código de la tableta.

  getSucursalesByTenant(tenantId: string): Observable<any[]> {
    return this.http.get<any[]>(`${environment.apiUrl}/sucursales/tenant/${tenantId}`);
  }
}