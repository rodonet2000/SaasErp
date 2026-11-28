import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
  }).format(amount)
}

export function formatDate(date: string | Date): string {
  // Para campos TIMESTAMPTZ (created_at, fecha con hora) se convierte a zona México
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Monterrey',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date))
}

export function formatDateTime(date: string | Date): string {
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
}

export function formatTime(date: string | Date): string {
  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date))
}

// ── Fechas en zona horaria de México (Monterrey / Centro) ─────────────────────

/** Devuelve la fecha actual en México como YYYY-MM-DD (no UTC). */
export function fechaHoyMexico(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Monterrey' })
}

/** Devuelve el timestamp actual en México como YYYY-MM-DDTHH:MM:SS (para CFDI). */
export function fechaHoraMexico(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Monterrey',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? '00'
  const h = get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${h === '24' ? '00' : h}:${get('minute')}:${get('second')}`
}
