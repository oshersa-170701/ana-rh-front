import { environment } from 'src/environments/environment';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';


export interface Sucursal {
  id?: string;
  tenant_id: string;
  nombre: string;
  direccion?: string;
  activo?: boolean;
  created_at?: Date;
  empresa?: {
    id: string;
    nombre: string;
  };
}

@Injectable({
  providedIn: 'root'
})
export class SucursalesService {
   private apiUrl = `${environment.apiUrl}/sucursales`;

  constructor(private http: HttpClient) {}

  getSucursales(): Observable<Sucursal[]> {
    return this.http.get<Sucursal[]>(this.apiUrl);
  }

  getSucursalById(id: string): Observable<Sucursal> {
    return this.http.get<Sucursal>(`${this.apiUrl}/${id}`);
  }

  createSucursal(sucursal: Sucursal): Observable<Sucursal> {
    return this.http.post<Sucursal>(this.apiUrl, sucursal);
  }

  updateSucursal(id: string, sucursal: Partial<Sucursal>): Observable<Sucursal> {
    return this.http.patch<Sucursal>(`${this.apiUrl}/${id}`, sucursal);
  }

  /** Activa o inactiva la sucursal (nunca se borra). */
  cambiarEstado(id: string, activo: boolean): Observable<Sucursal> {
    return this.http.patch<Sucursal>(`${this.apiUrl}/${id}/estado`, { activo });
  }
}