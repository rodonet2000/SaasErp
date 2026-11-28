'use client'

import { useEffect, useState, useCallback } from 'react'
import { Users, AlertTriangle, TrendingUp, Loader2 } from 'lucide-react'
import { StatCard } from '@/shared/components/ui/stat-card'
import { BentoCard } from '@/shared/components/ui/bento-card'
import { getDoctoresConMetricas, getDoctoresEnRiesgo } from '@/actions/doctores'
import { cn } from '@/shared/lib/utils'
import type { DoctorConMetricas } from '@/shared/types/database'
import type { Profile } from '@/shared/types/database'

interface DashboardAsesorProps {
  profile: Profile
}

export function DashboardAsesor({ profile }: DashboardAsesorProps) {
  const [doctores, setDoctores] = useState<DoctorConMetricas[]>([])
  const [enRiesgo, setEnRiesgo] = useState<DoctorConMetricas[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    try {
      const [docResult, riesgoResult] = await Promise.all([
        getDoctoresConMetricas({ per_page: 500 }),
        getDoctoresEnRiesgo(),
      ])
      setDoctores((docResult.data ?? []) as DoctorConMetricas[])
      setEnRiesgo((riesgoResult ?? []) as DoctorConMetricas[])
    } catch {
      // Error silencioso
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
      </div>
    )
  }

  const totalDocs = doctores.length
  const activos = doctores.filter((d) => d.estatus === 'activo').length
  const inactivos = doctores.filter((d) => d.estatus === 'inactivo').length
  const criticos = doctores.filter((d) => d.estatus === 'critico').length
  // node-postgres devuelve bigint como string; Number() evita concatenación
  const pacientesMes = doctores.reduce((sum, d) => sum + Number(d.pacientes_mes_actual), 0)

  const subio = doctores.filter((d) => d.tendencia === 'subiendo').length
  const bajo  = doctores.filter((d) => d.tendencia === 'bajando').length
  const igual = doctores.filter((d) => d.tendencia === 'estable').length

  function daysSince(dateStr: string | null): number {
    if (!dateStr) return 999
    const diff = Date.now() - new Date(dateStr).getTime()
    return Math.floor(diff / (1000 * 60 * 60 * 24))
  }

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* Row 1: Mi Cartera */}
      <StatCard
        label="Total doctores"
        value={String(totalDocs)}
        icon={<Users className="h-6 w-6" />}
      />
      <StatCard
        label="Activos"
        value={String(activos)}
        trend="up"
        trendValue={`${totalDocs > 0 ? Math.round((activos / totalDocs) * 100) : 0}% del total`}
      />
      <StatCard
        label="Inactivos"
        value={String(inactivos)}
        trend={inactivos > 0 ? 'down' : 'neutral'}
        trendValue={inactivos > 0 ? 'Requieren atencion' : 'Todo bien'}
      />
      <StatCard
        label="Criticos"
        value={String(criticos)}
        trend={criticos > 0 ? 'down' : 'neutral'}
        trendValue={criticos > 0 ? 'Accion inmediata' : 'Sin criticos'}
        icon={criticos > 0 ? <AlertTriangle className="h-6 w-6 text-red-500" /> : undefined}
      />

      {/* Row 2: Doctores en riesgo */}
      <BentoCard
        title="Doctores en riesgo"
        subtitle="Platino y Oro con baja actividad"
        className="col-span-1"
      >
        {enRiesgo.length === 0 ? (
          <p className="text-sm text-gray-400">Sin doctores en riesgo</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {enRiesgo.slice(0, 10).map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-gray-800">{d.nombre}</p>
                  <p className={cn('text-xs',
                    d.nivel_fidelizacion === 'platino' ? 'text-blue-600' : 'text-amber-600'
                  )}>
                    {d.nivel_fidelizacion === 'platino' ? 'Platino' : 'Oro'}
                  </p>
                </div>
                <span className="text-xs text-gray-500">
                  {daysSince(d.ultima_visita)} dias sin visita
                </span>
              </div>
            ))}
          </div>
        )}
      </BentoCard>

      {/* Row 2: Tendencias */}
      <BentoCard title="Tendencias" subtitle="Comportamiento del mes" className="col-span-1">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500" />
              <span className="text-sm text-gray-700">Subieron</span>
            </div>
            <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-700">
              {subio}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-500" />
              <span className="text-sm text-gray-700">Bajaron</span>
            </div>
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
              {bajo}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-gray-400" />
              <span className="text-sm text-gray-700">Igual</span>
            </div>
            <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
              {igual}
            </span>
          </div>
        </div>
      </BentoCard>

      {/* Row 3: Rendimiento */}
      <StatCard
        label="Pacientes este mes"
        value={pacientesMes.toLocaleString()}
        trend="up"
        trendValue="Mi cartera"
        icon={<TrendingUp className="h-6 w-6" />}
        className="col-span-2"
      />
    </div>
  )
}
