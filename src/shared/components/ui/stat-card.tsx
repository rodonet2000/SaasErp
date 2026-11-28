import { cn } from '@/shared/lib/utils'
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'

interface StatCardProps {
  label: string
  value: string
  trend?: 'up' | 'down' | 'neutral'
  trendValue?: string
  icon?: React.ReactNode
  className?: string
}

export function StatCard({ label, value, trend, trendValue, icon, className }: StatCardProps) {
  return (
    <div className={cn('rounded-bento bg-white border border-gray-100 shadow-sm p-6', className)}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
          {trend && trendValue && (
            <div className={cn('mt-2 flex items-center gap-1 text-sm',
              trend === 'up' && 'text-green-600',
              trend === 'down' && 'text-red-600',
              trend === 'neutral' && 'text-gray-500',
            )}>
              {trend === 'up' && <TrendingUp className="h-4 w-4" />}
              {trend === 'down' && <TrendingDown className="h-4 w-4" />}
              {trend === 'neutral' && <Minus className="h-4 w-4" />}
              <span>{trendValue}</span>
            </div>
          )}
        </div>
        {icon && <div className="text-brand-500">{icon}</div>}
      </div>
    </div>
  )
}
