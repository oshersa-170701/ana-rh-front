import { Pipe, PipeTransform } from '@angular/core';
import { environment } from 'src/environments/environment';

/**
 * URL completa de un archivo servido por el backend (fotos, logos).
 * Deja intactas las URLs data: y http(s): (por ejemplo, un logo en base64).
 */
export function urlArchivo(ruta: string | null | undefined): string {
  if (!ruta) return '';
  if (/^(data:|https?:)/.test(ruta)) return ruta;
  return `${environment.apiUrl}/${ruta.replace(/^\/+/, '')}`;
}

@Pipe({ name: 'archivoUrl', standalone: true })
export class ArchivoUrlPipe implements PipeTransform {
  transform(ruta: string | null | undefined): string {
    return urlArchivo(ruta);
  }
}
