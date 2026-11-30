export { AsistenciaResponse } from '../services/asistencias';

export enum EstatusNomina {
  BORRADOR = 'BORRADOR',
  TIMBRADA = 'TIMBRADA',
  PAGADA = 'PAGADA',
  /** Las nóminas no se borran: se cancelan. */
  CANCELADA = 'CANCELADA'
}

// 🏢 Estructura de la empresa vinculada al Tenant
export interface EmpresaResponse {
  id: string;
 nombre: string; // 👈 ¡Cambiado de nombre_comercial a nombre!
  razon_social?: string;
  rfc?: string;
  logo_url?: string;
}

export interface EmpleadoDetalleNomina {
  id: string;
  nombre_completo: string;
  puesto: string;
  salario_diario: number;
  foto_perfil_url?: string;
  curp: string;
  nss?: string;
}

export interface NominaDetalleResponse {
  id: string;
  nomina_id: string;
  empleado_id: string;
  dias_asistidos: number;
  dias_vacaciones: number;
  dias_permiso: number;
  /** Festivos/cierres pagados y descansos con goce. */
  dias_pagados_sin_trabajar: number;
  faltas_repuestas: number;
  /** Días de descanso trabajados (2×). */
  dias_extra: number;
  /** Festivos trabajados (3×). */
  festivos_trabajados: number;
  pago_dias_especiales: number;
  faltas: number;
  /** Días con entrada sin salida: no se pagan y bloquean el timbrado. */
  dias_sin_salida: number;
  retardos: number;
  minutos_retardo: number;
  horas_extra: number;
  /** Primeras 9 h extra de cada semana (2×). */
  horas_extra_dobles?: number;
  /** Horas extra que pasan de 9 en la semana (3×). */
  horas_extra_triples?: number;
  /** Detectadas y no aprobadas (no se pagan). */
  horas_extra_por_aprobar?: number;
  /** Salidas antes de la hora (informativo). */
  salidas_anticipadas?: number;
  minutos_salida_anticipada?: number;
  pago_base: number;
  pago_horas_extra: number;
  total_neto: number;
  created_at: string;
  empleado?: EmpleadoDetalleNomina;
}

export interface NominaResponse {
  id: string;
  tenant_id: string;
  periodo_inicio: string;
  periodo_fin: string;
  estatus: EstatusNomina;
  created_at: string;
  empresa?: EmpresaResponse; // 🚀 ¡COMPLEMENTO DE TIPADO FRONTEND!
  detalles?: NominaDetalleResponse[];
}