import { Injectable, Pipe, PipeTransform } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of, shareReplay } from 'rxjs';
import { environment } from 'src/environments/environment';

const PREFIJO_PERFILES = 'uploads/perfiles/';

/**
 * Descarga las fotos de perfil con la sesión del usuario (el interceptor añade
 * el JWT) y las expone como blob: URL. Las fotos ya no son públicas.
 * Cada foto se descarga una sola vez por sesión del navegador.
 */
@Injectable({ providedIn: 'root' })
export class ImagenesService {
  private cache = new Map<string, Observable<string>>();

  constructor(private http: HttpClient) {}

  /** URL utilizable en <img src>: blob: para fotos protegidas, la misma para data:/http(s). */
  url(ruta: string | null | undefined): Observable<string> {
    if (!ruta) return of('');
    if (/^(data:|https?:|blob:)/.test(ruta)) return of(ruta);

    const limpia = ruta.replace(/^\/+/, '');
    if (!limpia.startsWith(PREFIJO_PERFILES)) {
      return of(`${environment.apiUrl}/${limpia}`);
    }

    let foto = this.cache.get(limpia);
    if (!foto) {
      const nombre = limpia.slice(PREFIJO_PERFILES.length);
      foto = this.http
        .get(`${environment.apiUrl}/archivos/perfiles/${encodeURIComponent(nombre)}`, { responseType: 'blob' })
        .pipe(
          map((blob) => URL.createObjectURL(blob)),
          catchError(() => {
            this.cache.delete(limpia); // permitir reintento (por ejemplo, tras iniciar sesión)
            return of('');
          }),
          shareReplay(1),
        );
      this.cache.set(limpia, foto);
    }
    return foto;
  }
}

/** Uso: <img [src]="foto | imagenSegura | async"> */
@Pipe({ name: 'imagenSegura', standalone: true })
export class ImagenSeguraPipe implements PipeTransform {
  constructor(private imagenes: ImagenesService) {}

  transform(ruta: string | null | undefined): Observable<string> {
    return this.imagenes.url(ruta);
  }
}
