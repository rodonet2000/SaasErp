'use client'

import { useState } from 'react'
import { BarChart3, LayoutList, Settings2 } from 'lucide-react'
import { ReportePorNivel } from './reporte-por-nivel'
import { ReporteResumen } from './reporte-resumen'
import { NivelConfigTable } from './nivel-config'
import type { NivelConfig } from '@/actions/reportes-fidelizacion'
import { cn } from '@/shared/lib/utils'

type Tab = 'por_nivel' | 'resumen' | 'config'

interface FidelizacionTabsProps {
  niveles: NivelConfig[]
  userRole: string
}

export function FidelizacionTabs({ niveles, userRole }: FidelizacionTabsProps) {
  const [tab, setTab] = useState<Tab>('por_nivel')

  const tabs = [
    { id: 'por_nivel' as Tab, label: 'Reporte por Nivel',  icon: BarChart3,  always: true },
    { id: 'resumen'   as Tab, label: 'Reporte Resumen',    icon: LayoutList, always: true },
    { id: 'config'    as Tab, label: 'Parámetros Niveles', icon: Settings2,  always: false, onlyDir: true },
  ].filter(t => t.always || (t.onlyDir && userRole === 'direccion'))

  return (
    <div className="space-y-5">
      <div className="flex gap-1 rounded-xl border border-gray-200 bg-gray-100 p-1">
        {tabs.map(t => {
          const Icon = t.icon
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                tab === t.id ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              )}>
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          )
        })}
      </div>

      {tab === 'por_nivel' && <ReportePorNivel />}
      {tab === 'resumen'   && <ReporteResumen />}
      {tab === 'config'    && userRole === 'direccion' && (
        <NivelConfigTable niveles={niveles} userRole={userRole} />
      )}
    </div>
  )
}
