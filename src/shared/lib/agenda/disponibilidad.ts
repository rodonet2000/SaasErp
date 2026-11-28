/**
 * Helpers compartidos para calcular horarios de operacion y disponibilidad de slots
 * en la agenda. Usados por los endpoints de citas (UI) y por el webhook externo.
 */

export interface SucursalHorario {
  hora_apertura: string       // 'HH:MM:SS' — Lunes a Viernes (NOT NULL)
  hora_cierre: string         // 'HH:MM:SS' — Lunes a Viernes (NOT NULL)
  hora_apertura_sab: string | null  // Sabado — null = cerrado
  hora_cierre_sab: string | null
}

export interface RangoHorario {
  apertura: string  // 'HH:MM'
  cierre: string    // 'HH:MM'
}

export interface SlotDisponibilidad {
  hora_inicio: string  // 'HH:MM'
  hora_fin: string     // 'HH:MM'
}

/** Convierte 'HH:MM' o 'HH:MM:SS' a minutos desde medianoche. */
export function toMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Convierte minutos desde medianoche a 'HH:MM'. */
export function toHHMM(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Suma minutos a una hora 'HH:MM'/'HH:MM:SS' y devuelve 'HH:MM'. */
export function sumarMinutos(hhmm: string, minutos: number): string {
  return toHHMM(toMin(hhmm) + minutos)
}

/** ¿Se solapan los rangos [aIni, aFin) y [bIni, bFin)? */
export function seSolapan(aIni: string, aFin: string, bIni: string, bFin: string): boolean {
  return toMin(aIni) < toMin(bFin) && toMin(bIni) < toMin(aFin)
}

/**
 * Devuelve el horario de operacion de una sucursal para una fecha dada,
 * o `null` si la sucursal esta cerrada ese dia.
 *
 * - Domingo (0): siempre cerrado, no hay columnas para este dia.
 * - Sabado (6): usa hora_apertura_sab/hora_cierre_sab; si alguna es null, cerrado.
 * - Lunes a Viernes (1-5): usa hora_apertura/hora_cierre (NOT NULL).
 */
export function horarioParaFecha(sucursal: SucursalHorario, fecha: string): RangoHorario | null {
  const [y, m, d] = fecha.split('-').map(Number)
  const diaSemana = new Date(Date.UTC(y, m - 1, d)).getUTCDay()

  if (diaSemana === 0) return null

  if (diaSemana === 6) {
    if (!sucursal.hora_apertura_sab || !sucursal.hora_cierre_sab) return null
    return { apertura: sucursal.hora_apertura_sab.slice(0, 5), cierre: sucursal.hora_cierre_sab.slice(0, 5) }
  }

  return { apertura: sucursal.hora_apertura.slice(0, 5), cierre: sucursal.hora_cierre.slice(0, 5) }
}

/**
 * Genera slots consecutivos de `duracionMin` minutos dentro del rango [apertura, cierre).
 * Solo incluye slots completos (hora_fin <= cierre).
 */
export function generarSlots(apertura: string, cierre: string, duracionMin: number): SlotDisponibilidad[] {
  const inicioMin = toMin(apertura)
  const finMin = toMin(cierre)
  const slots: SlotDisponibilidad[] = []

  for (let t = inicioMin; t + duracionMin <= finMin; t += duracionMin) {
    slots.push({ hora_inicio: toHHMM(t), hora_fin: toHHMM(t + duracionMin) })
  }
  return slots
}
