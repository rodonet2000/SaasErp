'use client'

import { cn } from '@/shared/lib/utils'
import { TrendingUp, TrendingDown, Minus, Gem, Medal, Award, Star } from 'lucide-react'
import type { NivelFidelizacion, Tendencia, EstatusDoctor } from '@/shared/types/database'

// Valores que genera view_doctores_metricas: platino | oro | plata | bronce | inactivo
const NIVEL_CONFIG: Record<NivelFidelizacion, { style: string; label: string; icon: string }> = {
  platino: { style: 'bg-violet-100 text-violet-700 border border-violet-200', label: '💎 Platino',  icon: '💎' },
  oro:     { style: 'bg-amber-100  text-amber-700  border border-amber-200',  label: '🥇 Oro',     icon: '🥇' },
  plata:   { style: 'bg-slate-100  text-slate-600  border border-slate-200',  label: '🥈 Plata',   icon: '🥈' },
  bronce:  { style: 'bg-orange-100 text-orange-700 border border-orange-200', label: '🥉 Bronce',  icon: '🥉' },
  inactivo:{ style: 'bg-gray-100   text-gray-500   border border-gray-200',   label: '⚫ Inactivo', icon: '⚫' },
}

interface NivelBadgeProps {
  nivel: NivelFidelizacion
  className?: string
}

export function NivelBadge({ nivel, className }: NivelBadgeProps) {
  const config = NIVEL_CONFIG[nivel] ?? NIVEL_CONFIG['inactivo']
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        config.style,
        className
      )}
    >
      {config.label}
    </span>
  )
}

// Valores que genera view_doctores_metricas: subiendo | bajando | estable | sin_datos
const TENDENCIA_CONFIG: Record<Tendencia, {
  icon: typeof TrendingUp
  color: string
  label: string
}> = {
  subiendo:  { icon: TrendingUp,   color: 'text-green-600', label: '↑ Subiendo' },
  bajando:   { icon: TrendingDown, color: 'text-red-600',   label: '↓ Bajando'  },
  estable:   { icon: Minus,        color: 'text-gray-500',  label: '→ Estable'  },
  sin_datos: { icon: Minus,        color: 'text-gray-400',  label: 'Sin datos'  },
}

interface TendenciaBadgeProps {
  tendencia: Tendencia
  className?: string
}

export function TendenciaBadge({ tendencia, className }: TendenciaBadgeProps) {
  const config = TENDENCIA_CONFIG[tendencia] ?? TENDENCIA_CONFIG['sin_datos']
  const Icon = config.icon

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-sm font-medium',
        config.color,
        className
      )}
    >
      <Icon className="h-4 w-4" />
      {config.label}
    </span>
  )
}

// Valores que genera view_doctores_metricas: nuevo | activo | inactivo | critico
const ESTATUS_CONFIG: Record<string, {
  dotColor: string
  textColor: string
  label: string
}> = {
  nuevo:    { dotColor: 'bg-blue-400',   textColor: 'text-blue-600',   label: 'Nuevo'    },
  activo:   { dotColor: 'bg-green-500',  textColor: 'text-green-700',  label: 'Activo'   },
  inactivo: { dotColor: 'bg-yellow-500', textColor: 'text-yellow-700', label: 'Inactivo' },
  critico:  { dotColor: 'bg-red-500',    textColor: 'text-red-700',    label: 'Crítico'  },
}

interface EstatusBadgeProps {
  estatus: EstatusDoctor
  className?: string
}

export function EstatusBadge({ estatus, className }: EstatusBadgeProps) {
  const config = ESTATUS_CONFIG[estatus] ?? ESTATUS_CONFIG['nuevo']

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-medium',
        config.textColor,
        className
      )}
    >
      <span className={cn('h-2 w-2 rounded-full', config.dotColor)} />
      {config.label}
    </span>
  )
}
