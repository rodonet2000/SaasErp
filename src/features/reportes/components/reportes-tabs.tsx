'use client'

import { useState } from 'react'
import { BarChart3, MapPin, Star, AlertTriangle, List, Users2 } from 'lucide-react'
import { ReporteServicios } from './reporte-servicios'
import { ReporteDoctoresZona } from './reporte-doctores-zona'
import { ReporteDoctoresFidelizacion } from './reporte-doctores-fidelizacion'
import { ReporteDoctoresRiesgo } from './reporte-doctores-riesgo'
import { ReporteControlGeneral } from './reporte-control-general'
import { AsignacionMasiva } from '@/features/crm-doctores/components/asignacion-masiva'
import type { Sucursal } from '@/shared/types/database'
import { cn } from '@/shared/lib/utils'

type Tab = 'servicios' | 'control_general' | 'zona' | 'fidelizacion' | 'riesgo' | 'cartera'

interface TabDef {
  id: Tab
  label: string
  icon: React.ElementType
  desc: string
  onlyDireccion?: boolean
}

const TABS: TabDef[] = [
  { id: 'servicios',       label: 'Por Servicio',       icon: BarChart3,     desc: 'Ingresos y pacientes por estudio' },
  { id: 'control_general', label: 'Control General',     icon: List,          desc: 'Tabla completa de doctores con 8 filtros combinables y exportación a Excel' },
  { id: 'zona',            label: 'Por Zona',            icon: MapPin,        desc: 'Doctores y volumen por zona geográfica' },
  { id: 'fidelizacion',    label: 'Por Fidelización',    icon: Star,          desc: 'Métricas por nivel: PLATINO / ORO / PLATA / BRONCE / INACTIVO' },
  { id: 'riesgo',          label: 'En Riesgo',           icon: AlertTriangle, desc: 'Doctores PLATINO y ORO sin actividad en el período' },
  { id: 'cartera',         label: 'Asignación Cartera',  icon: Users2,        desc: 'Asignar y gestionar carteras de doctores por asesor', onlyDireccion: true },
]

interface ReportesTabsProps {
  sucursales: Sucursal[]
  defaultSucursalId: string
  userRole?: string
}

export function ReportesTabs({ sucursales, defaultSucursalId, userRole = 'direccion' }: ReportesTabsProps) {
  const [activeTab, setActiveTab] = useState<Tab>('servicios')

  const visibleTabs = TABS.filter(t => !t.onlyDireccion || userRole === 'direccion')
  const current = visibleTabs.find(t => t.id === activeTab) ?? visibleTabs[0]

  // Si la tab activa ya no está disponible (cambio de rol), ir a la primera
  if (!visibleTabs.find(t => t.id === activeTab)) {
    setActiveTab(visibleTabs[0].id)
  }

  return (
    <div className="space-y-5">
      {/* Tab navigation */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-gray-100 p-1">
        {visibleTabs.map(tab => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                isActive
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              )}
            >
              <Icon className={cn(
                'h-4 w-4',
                tab.id === 'riesgo' && isActive && 'text-red-500',
                tab.id === 'cartera' && isActive && 'text-brand-500',
              )} />
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Subtitle contextual */}
      <p className="text-sm text-gray-500">{current.desc}</p>

      {/* Paneles */}
      {activeTab === 'servicios' && (
        <ReporteServicios sucursales={sucursales} defaultSucursalId={defaultSucursalId} isDireccion />
      )}
      {activeTab === 'control_general' && (
        <ReporteControlGeneral userRole={userRole} />
      )}
      {activeTab === 'zona' && (
        <ReporteDoctoresZona sucursales={sucursales} />
      )}
      {activeTab === 'fidelizacion' && (
        <ReporteDoctoresFidelizacion sucursales={sucursales} />
      )}
      {activeTab === 'riesgo' && (
        <ReporteDoctoresRiesgo sucursales={sucursales} />
      )}
      {activeTab === 'cartera' && userRole === 'direccion' && (
        <AsignacionMasiva />
      )}
    </div>
  )
}
