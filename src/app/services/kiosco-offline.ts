import { Injectable } from '@angular/core';
import { EmpleadoIdentificado, EstadoBoton, TipoEvento } from '../models1/empleado.interface';
import { SesionKiosco } from './kioscos';

/** Colaborador del padrón que la tableta guarda para trabajar sin internet. */
export interface EmpleadoPadron {
  id: string;
  nombre: string;
  puesto: string;
  descriptor: number[];
  tipo_dia: string;
  motivo_dia: string | null;
  registros: { tipo_evento: TipoEvento; hora: string }[];
}

export interface PadronKiosco {
  generado_en: string;
  fecha: string;
  empleados: EmpleadoPadron[];
}

/** Checada capturada sin internet, pendiente de enviar. */
export interface ChecadaPendiente {
  id_cliente: string;
  empleado_id: string;
  nombre: string;
  tipo_evento: TipoEvento;
  fecha: string;
  hora: string;
  score_confianza_ia?: number;
}

export interface ChecadaRechazada extends ChecadaPendiente {
  motivo: string;
}

const CLAVES = {
  padron: 'kiosco_padron',
  cola: 'kiosco_cola',
  rechazadas: 'kiosco_rechazadas',
  sesion: 'kiosco_sesion',
};

/** Igual que el servidor: distancia euclidiana máxima para aceptar un rostro. */
const UMBRAL_DISTANCIA = 0.6;
const ORDEN: TipoEvento[] = ['ENTRADA', 'INICIO_ALMUERZO', 'FIN_ALMUERZO', 'SALIDA'];
const NOMBRES: Record<TipoEvento, string> = {
  ENTRADA: 'tu entrada',
  INICIO_ALMUERZO: 'tu salida a comer',
  FIN_ALMUERZO: 'tu regreso de comer',
  SALIDA: 'tu salida',
};
const DIAS_NO_LABORALES = ['INHABIL', 'DESCANSO_SEMANAL', 'DESCANSO_OTORGADO'];

function leer<T>(clave: string, porDefecto: T): T {
  try {
    const v = localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : porDefecto;
  } catch {
    return porDefecto;
  }
}

function guardar(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    // Sin espacio o almacenamiento bloqueado: la tableta sigue en línea
  }
}

/** Fecha y hora de la tableta (zona local), como las guarda el servidor. */
export function ahoraTableta(d = new Date()) {
  const dos = (n: number) => String(n).padStart(2, '0');
  return {
    fecha: `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`,
    hora: `${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`,
  };
}

export function nuevoIdCliente(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  // Respaldo para WebViews sin randomUUID (UUID v4)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Modo sin internet del kiosco: guarda en la tableta el padrón de su
 * sucursal (rostros y estado del día) y una cola de checadas por enviar.
 */
@Injectable({ providedIn: 'root' })
export class KioscoOfflineService {
  // ── Sesión del kiosco (para arrancar sin internet) ──
  get sesion(): SesionKiosco | null {
    return leer<SesionKiosco | null>(CLAVES.sesion, null);
  }

  guardarSesion(sesion: SesionKiosco) {
    guardar(CLAVES.sesion, sesion);
  }

  // ── Padrón ──
  get padron(): PadronKiosco | null {
    return leer<PadronKiosco | null>(CLAVES.padron, null);
  }

  guardarPadron(padron: PadronKiosco) {
    guardar(CLAVES.padron, padron);
  }

  /** Borra todo lo del kiosco (al perder la autorización). */
  olvidarTodo() {
    for (const clave of [CLAVES.padron, CLAVES.sesion]) {
      try {
        localStorage.removeItem(clave);
      } catch {}
    }
  }

  // ── Cola de checadas ──
  get cola(): ChecadaPendiente[] {
    return leer<ChecadaPendiente[]>(CLAVES.cola, []);
  }

  encolar(checada: ChecadaPendiente) {
    const cola = this.cola;
    if (!cola.some((c) => c.id_cliente === checada.id_cliente)) cola.push(checada);
    guardar(CLAVES.cola, cola);
  }

  /** Aplica la respuesta del servidor: quita lo enviado y guarda lo rechazado. */
  aplicarResultados(resultados: { id_cliente: string; estado: string; motivo?: string }[]) {
    const porId = new Map(resultados.map((r) => [r.id_cliente, r]));
    const cola = this.cola;
    const rechazadas = this.rechazadas;
    const pendientes: ChecadaPendiente[] = [];
    for (const c of cola) {
      const r = porId.get(c.id_cliente);
      if (!r) pendientes.push(c);
      else if (r.estado === 'RECHAZADA') rechazadas.unshift({ ...c, motivo: r.motivo ?? 'Rechazada' });
    }
    guardar(CLAVES.cola, pendientes);
    guardar(CLAVES.rechazadas, rechazadas.slice(0, 50));
  }

  get rechazadas(): ChecadaRechazada[] {
    return leer<ChecadaRechazada[]>(CLAVES.rechazadas, []);
  }

  limpiarRechazadas() {
    guardar(CLAVES.rechazadas, []);
  }

  // ── Reconocimiento y reglas locales ──

  /** Colaborador más parecido del padrón (null si nadie pasa el umbral). */
  reconocerLocal(descriptor: Float32Array | number[]): EmpleadoPadron | null {
    let mejor: EmpleadoPadron | null = null;
    let menor = Infinity;
    for (const e of this.padron?.empleados ?? []) {
      if (e.descriptor?.length !== descriptor.length) continue;
      let suma = 0;
      for (let i = 0; i < descriptor.length; i++) {
        const d = descriptor[i] - e.descriptor[i];
        suma += d * d;
      }
      const distancia = Math.sqrt(suma);
      if (distancia < menor) {
        menor = distancia;
        mejor = e;
      }
    }
    return mejor && menor < UMBRAL_DISTANCIA ? mejor : null;
  }

  /**
   * Estado del día sin internet: secuencia (entrada → comida → regreso →
   * salida) con lo que trajo el padrón más lo capturado aquí; los días no
   * laborales del padrón bloquean. Los horarios se revisan al sincronizar.
   */
  estadoLocal(e: EmpleadoPadron): EmpleadoIdentificado {
    const { fecha } = ahoraTableta();
    const padronDeHoy = this.padron?.fecha === fecha;
    const registros = [
      ...(padronDeHoy ? e.registros : []),
      ...this.cola
        .filter((c) => c.empleado_id === e.id && c.fecha === fecha)
        .map((c) => ({ tipo_evento: c.tipo_evento, hora: c.hora.slice(0, 5) })),
    ];
    const tiene = (t: TipoEvento) => registros.some((r) => r.tipo_evento === t);
    const ultimo = Math.max(-1, ...registros.map((r) => ORDEN.indexOf(r.tipo_evento)));
    const no = (motivo: string): EstadoBoton => ({ habilitado: false, motivo });

    const botones = {} as Record<TipoEvento, EstadoBoton>;
    for (const t of ORDEN) {
      if (tiene(t)) botones[t] = no(`Ya registraste ${NOMBRES[t]} hoy`);
      else if (t !== 'ENTRADA' && !tiene('ENTRADA')) botones[t] = no('Primero registra tu entrada');
      else if (ORDEN.indexOf(t) <= ultimo) botones[t] = no('Ya registraste un evento posterior');
      else botones[t] = { habilitado: true };
    }
    if (!tiene('INICIO_ALMUERZO') && botones.FIN_ALMUERZO.habilitado) botones.FIN_ALMUERZO = no('Primero registra tu salida a comer');
    if (tiene('INICIO_ALMUERZO') && !tiene('FIN_ALMUERZO') && botones.SALIDA.habilitado) {
      botones.SALIDA = no('Primero registra tu regreso de comer');
    }
    if (padronDeHoy && DIAS_NO_LABORALES.includes(e.tipo_dia)) {
      for (const t of ORDEN) botones[t] = no(e.motivo_dia ?? 'Hoy no es día laboral');
    }

    return {
      reconocido: true,
      id: e.id,
      tenant_id: '',
      nombre: e.nombre,
      puesto: e.puesto,
      fecha,
      tipo_dia: padronDeHoy ? e.tipo_dia : 'LABORAL',
      motivo_dia: padronDeHoy ? e.motivo_dia : null,
      horario: null,
      registros,
      botones,
    };
  }
}
