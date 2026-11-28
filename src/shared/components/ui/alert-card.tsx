import { cn } from '@/shared/lib/utils'
import { AlertTriangle, AlertCircle, Info } from 'lucide-react'
import type { Alerta } from '@/shared/types/database'

interface AlertCardProps {
  alerts: Alerta[]
  className?: string
}

export function AlertCard({ alerts, className }: AlertCardProps) {
  if (alerts.length === 0) return null

  return (
    <div className={cn('rounded-bento bg-white border border-gray-100 shadow-sm p-6', className)}>
      <h3 className="text-sm font-medium text-gray-500 mb-4">Alertas</h3>
      <div className="space-y-3">
        {alerts.map((alert, i) => (
          <div key={i} className={cn('flex items-start gap-3 rounded-lg p-3 text-sm',
            alert.severidad === 'critica' && 'bg-red-50 text-red-800',
            alert.severidad === 'advertencia' && 'bg-amber-50 text-amber-800',
            alert.severidad === 'info' && 'bg-blue-50 text-blue-800',
          )}>
            {alert.severidad === 'critica' && <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />}
            {alert.severidad === 'advertencia' && <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />}
            {alert.severidad === 'info' && <Info className="h-5 w-5 shrink-0 mt-0.5" />}
            <span>{alert.mensaje}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
