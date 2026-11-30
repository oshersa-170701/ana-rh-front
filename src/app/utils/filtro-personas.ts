/** Estado a mostrar en listas de personas y catálogos. */
export type FiltroEstado = 'activos' | 'inactivos' | 'todos';

/** Minúsculas y sin acentos, para buscar "jose" y encontrar "José". */
export function normalizarTexto(valor: unknown): string {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra por texto (todas las palabras deben aparecer en alguno de los campos)
 * y por estado activo/inactivo.
 */
export function filtrarLista<T>(
  lista: T[] | null | undefined,
  texto: string,
  estado: FiltroEstado,
  opciones: {
    /** true si el registro está activo. */
    activo: (x: T) => boolean;
    /** Campos donde buscar (nombre, CURP, puesto, usuario...). */
    campos: (x: T) => unknown[];
  },
): T[] {
  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean);
  return (lista ?? []).filter((x) => {
    const activo = opciones.activo(x);
    if (estado === 'activos' && !activo) return false;
    if (estado === 'inactivos' && activo) return false;
    if (!palabras.length) return true;
    const texto = opciones.campos(x).map(normalizarTexto).join(' ');
    return palabras.every((p) => texto.includes(p));
  });
}

/** El backend manda estatus como boolean o 0/1 según el endpoint. */
export function estaActivo(valor: unknown): boolean {
  return valor === true || valor === 1 || valor === '1' || valor === 'true';
}

/** Filtro estándar para empleados/colaboradores. */
export function filtrarEmpleados<T extends { estatus?: unknown; nombre_completo?: string }>(
  lista: T[] | null | undefined,
  texto: string,
  estado: FiltroEstado,
): T[] {
  return filtrarLista(lista, texto, estado, {
    activo: (e) => estaActivo(e.estatus),
    campos: (e: any) => [e.nombre_completo, e.curp, e.nss, e.puesto, e.user, e.sucursal?.nombre, e.empresa?.nombre],
  });
}
