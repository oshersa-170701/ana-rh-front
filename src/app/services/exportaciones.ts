import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface FiltrosExportacion {
  desde: string;
  hasta: string;
  tenant_id?: string;
  sucursal_id?: string;
  empleado_id?: string;
}

/** Nombre que manda el servidor en Content-Disposition (o uno por defecto). */
function nombreDe(res: HttpResponse<Blob>, porDefecto: string): string {
  const cabecera = res.headers.get('Content-Disposition') ?? '';
  const m = /filename="?([^";]+)"?/i.exec(cabecera);
  return m?.[1] ?? porDefecto;
}

/**
 * Descargas CSV (se abren en Excel). Van con la sesión del usuario y el
 * backend las acota a su empresa/sucursal.
 */
@Injectable({ providedIn: 'root' })
export class ExportacionesService {
  private api = environment.apiUrl;

  constructor(private http: HttpClient) {}

  private params(f: FiltrosExportacion): HttpParams {
    let p = new HttpParams().set('desde', f.desde).set('hasta', f.hasta);
    if (f.tenant_id) p = p.set('tenant_id', f.tenant_id);
    if (f.sucursal_id) p = p.set('sucursal_id', f.sucursal_id);
    if (f.empleado_id) p = p.set('empleado_id', f.empleado_id);
    return p;
  }

  private async descargar(url: string, params: HttpParams | undefined, porDefecto: string) {
    const res = await firstValueFrom(this.http.get(url, { params, responseType: 'blob', observe: 'response' }));
    const blob = res.body ?? new Blob([]);
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = nombreDe(res, porDefecto);
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 5000);
  }

  /** Archivo de eventos: una fila por checada. */
  checadas(f: FiltrosExportacion) {
    return this.descargar(`${this.api}/asistencias/exportar/checadas`, this.params(f), 'checadas.csv');
  }

  /** Resumen diario: una fila por colaborador y día. */
  resumen(f: FiltrosExportacion) {
    return this.descargar(`${this.api}/asistencias/exportar/resumen`, this.params(f), 'asistencia.csv');
  }

  /** Prenómina de un periodo. */
  prenomina(nominaId: string) {
    return this.descargar(`${this.api}/nominas/${nominaId}/exportar`, undefined, 'prenomina.csv');
  }
}
