import { cn } from '@/shared/lib/utils'

interface BarRow {
  label: string
  value: number
  color?: string
}

interface HorizontalBarChartProps {
  rows: BarRow[]
  emptyText?: string
  formatValue?: (v: number) => string
}

const BAR_COLORS = [
  'bg-brand-500', 'bg-accent-500', 'bg-green-500',
  'bg-amber-500', 'bg-purple-500', 'bg-pink-500',
]

export function HorizontalBarChart({ rows, emptyText = 'Sin datos', formatValue }: HorizontalBarChartProps) {
  if (rows.length === 0) return <p className="text-sm text-gray-400">{emptyText}</p>

  const maxVal = Math.max(...rows.map(r => r.value), 1)

  return (
    <div className="space-y-2.5">
      {rows.map((row, i) => (
        <div key={row.label} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-sm font-medium text-gray-700 capitalize" title={row.label}>
            {row.label}
          </span>
          <div className="flex-1 h-5 rounded-full bg-gray-100 overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all duration-500', row.color ?? BAR_COLORS[i % BAR_COLORS.length])}
              style={{ width: `${Math.max((row.value / maxVal) * 100, 2)}%` }}
            />
          </div>
          <span className="w-10 shrink-0 text-right text-sm tabular-nums text-gray-600">
            {formatValue ? formatValue(row.value) : row.value}
          </span>
        </div>
      ))}
    </div>
  )
}
