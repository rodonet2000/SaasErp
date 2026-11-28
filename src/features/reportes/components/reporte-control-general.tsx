'use client'

import { DoctoresListView } from '@/features/crm-doctores/components/doctores-list-view'

interface ReporteControlGeneralProps {
  userRole: string
}

export function ReporteControlGeneral({ userRole }: ReporteControlGeneralProps) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-400">
        Filtros combinables. Exportar Excel descarga todos los registros con los filtros aplicados.
      </p>
      <DoctoresListView userRole={userRole} />
    </div>
  )
}
