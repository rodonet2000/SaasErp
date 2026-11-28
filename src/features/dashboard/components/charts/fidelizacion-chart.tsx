import { cn } from '@/shared/lib/utils'
import { formatCurrency } from '@/shared/lib/utils'
import { NIVELES_FIDELIZACION } from '@/shared/lib/constants'
import type { DoctorConMetricas } from '@/shared/types/database'

interface FidelizacionChartProps {
  doctores: DoctorConMetricas[]
}

interface NivelRow {
  nivel: string
  label: string
  color: string
  count: number
  percent: number
  ingresos: number
}

export function FidelizacionChart({ doctores }: FidelizacionChartProps) {
  const total = doctores.length
  if (total === 0) return <p className="text-sm text-gray-400">Sin datos</p>

  const rows: NivelRow[] = NIVELES_FIDELIZACION.map((n) => {
    const docs = doctores.filter((d) => d.nivel_fidelizacion === n.value)
    const count = docs.length
    const ingresos = docs.reduce((sum, d) => sum + d.ingresos_mes_actual, 0)
    return {
      nivel: n.value,
      label: n.label,
      color: n.color,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
      ingresos,
    }
  })

  const maxCount = Math.max(...rows.map((r) => r.count), 1)

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.nivel} className="flex items-center gap-3">
          <div className={cn('h-3 w-3 rounded-full shrink-0', row.color)} />
          <span className="text-sm font-medium text-gray-700 w-20 shrink-0">
            {row.label}
          </span>
          <div className="flex-1 h-6 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={cn('h-full rounded-full', row.color)}
              style={{ width: `${(row.count / maxCount) * 100}%` }}
            />
          </div>
          <span className="text-sm text-gray-600 w-8 text-right shrink-0">
            {row.count}
          </span>
          <span className="text-xs text-gray-400 w-10 text-right shrink-0">
            {row.percent}%
          </span>
          <span className="text-xs text-gray-500 w-24 text-right shrink-0">
            {formatCurrency(row.ingresos)}
          </span>
        </div>
      ))}
    </div>
  )
}
