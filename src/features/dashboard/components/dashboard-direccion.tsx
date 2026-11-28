'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Users, UserCheck, Loader2,
  Scan, Building2, Activity, Box, Crosshair,
} from 'lucide-react'
import { StatCard } from '@/shared/components/ui/stat-card'
import { BentoCard } from '@/shared/components/ui/bento-card'
import { AlertCard } from '@/shared/components/ui/alert-card'
import { FidelizacionChart } from './charts/fidelizacion-chart'
import { ZonaChart } from './charts/zona-chart'
import { HorizontalBarChart } from './charts/horizontal-bar-chart'
import { DashboardFiltersBar } from './dashboard-filters-bar'
import { useDashboardFilters } from '../hooks/use-dashboard-filters'
import { getDashboardMetrics } from '@/actions/dashboard'
import { getDoctoresConMetricas } from '@/actions/doctores'
import { getCorteDeCaja } from '@/actions/gastos'
import { formatCurrency } from '@/shared/lib/utils'
import type {
  DoctorConMetricas, Alerta, CorteDeCaja, Sucursal,
} from '@/shared/types/database'
import type { DashboardMetrics } from '../types/dashboard.types'
import type { Profile } from '@/shared/types/database'

interface DashboardDireccionProps {
  profile: Profile
  sucursales: Sucursal[]
}

export function DashboardDireccion({ profile, sucursales }: DashboardDireccionProps) {
  const { filters, fechaDesde, setFechaDesde, fechaHasta, setFechaHasta, sucursalId, setSucursalId, reset } =
    useDashboardFilters(profile.sucursal_id ?? undefined)

  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [doctores, setDoctores] = useState<DoctorConMetricas[]>([])
  const [corte, setCorte] = useState<CorteDeCaja | null>(null)
  const [loading, setLoading] = useState(true)

  // Dependencias primitivas — evita loop infinito por objeto filters nuevo en cada render
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const effectiveSucursal = sucursalId || profile.sucursal_id || undefined

      const [metricsData, docResult] = await Promise.all([
        getDashboardMetrics(filters),
        getDoctoresConMetricas({ per_page: 500 }),
      ])

      setMetrics(metricsData)
      setDoctores((docResult.data ?? []) as DoctorConMetricas[])

      if (effectiveSucursal) {
        const corteData = await getCorteDeCaja(effectiveSucursal, fechaHasta)
        setCorte(corteData as CorteDeCaja)
      } else {
        setCorte(null)
      }
    } catch {
      // Error silencioso — dashboard muestra estado vacío en lugar de crash
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.fechaDesde, filters.fechaHasta, filters.sucursalId, profile.sucursal_id])

  useEffect(() => { fetchData() }, [fetchData])

  // Alertas calculadas desde doctores (niveles correctos: platino/oro)
  const alerts: Alerta[] = []
  const platinoSinPacientes = doctores.filter(
    d => d.nivel_fidelizacion === 'platino' && d.pacientes_mes_actual === 0
  )
  for (const d of platinoSinPacientes) {
    alerts.push({
      tipo: 'platino_inactivo',
      mensaje: `💎 ${d.nombre} (PLATINO) sin pacientes este mes`,
      severidad: 'critica',
      doctor_id: d.id,
    })
  }
  const oroInactivos = doctores.filter(
    d => d.nivel_fidelizacion === 'oro' && d.estatus === 'inactivo'
  )
  for (const d of oroInactivos) {
    alerts.push({
      tipo: 'oro_inactivo',
      mensaje: `🥇 ${d.nombre} (ORO) inactivo`,
      severidad: 'advertencia',
      doctor_id: d.id,
    })
  }
  const criticosDoctores = doctores.filter(d => d.estatus === 'critico').length

  // KPIs doctores para resumen de fidelización
  const totalDoctores   = doctores.length
  const activosDocs     = doctores.filter(d => d.estatus === 'activo').length
  const inactivosDocs   = doctores.filter(d => d.estatus === 'inactivo').length
  const criticosDocs    = doctores.filter(d => d.estatus === 'critico').length
  const pacientesMes    = doctores.reduce((s, d) => s + Number(d.pacientes_mes_actual ?? 0), 0)

  return (
    <div className="space-y-4">
      {/* ── Filtros ── */}
      <DashboardFiltersBar
        sucursales={sucursales}
        fechaDesde={fechaDesde}
        fechaHasta={fechaHasta}
        sucursalId={sucursalId}
        onFechaDesde={setFechaDesde}
        onFechaHasta={setFechaHasta}
        onSucursal={setSucursalId}
        onReset={reset}
      />

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-4">
          {/* ── Row 1: KPIs operativos ── */}
          <StatCard
            label="Pacientes únicos"
            value={String(metrics?.totalPacientes ?? 0)}
            icon={<Users className="h-6 w-6" />}
            trendValue={`${fechaDesde} → ${fechaHasta}`}
          />
          <StatCard
            label="Doctores activos"
            value={String(metrics?.doctoresActivos ?? 0)}
            icon={<UserCheck className="h-6 w-6" />}
          />
          <StatCard
            label="Tomos"
            value={String(metrics?.categorias.tomo ?? 0)}
            icon={<Scan className="h-6 w-6" />}
          />
          <StatCard
            label="Escaneos"
            value={String(metrics?.categorias.escaneo ?? 0)}
            icon={<Activity className="h-6 w-6" />}
          />
          <StatCard
            label="Modelos 3D"
            value={String(metrics?.categorias.modelo_3d ?? 0)}
            icon={<Box className="h-6 w-6" />}
          />
          <StatCard
            label="Guías quirúrgicas"
            value={String(metrics?.categorias.guia ?? 0)}
            icon={<Crosshair className="h-6 w-6" />}
          />

          {/* ── Resumen doctores (FEATURES.docx §4) ── */}
          <BentoCard title="📊 Resumen — Doctores" subtitle="Estado del catálogo" className="col-span-4">
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              <div className="text-center">
                <p className="text-3xl font-bold text-gray-900">{totalDoctores.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">Total doctores</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-green-600">{activosDocs.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">✅ Activos ({totalDoctores > 0 ? Math.round(activosDocs / totalDoctores * 100) : 0}%)</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-yellow-600">{inactivosDocs.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">⚠️ Inactivos ({totalDoctores > 0 ? Math.round(inactivosDocs / totalDoctores * 100) : 0}%)</p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-bold text-red-600">{criticosDocs.toLocaleString()}</p>
                <p className="text-xs text-gray-500 mt-1">🔴 Críticos ({totalDoctores > 0 ? Math.round(criticosDocs / totalDoctores * 100) : 0}%)</p>
              </div>
            </div>
            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-6 text-sm text-gray-600">
              <span>Pacientes este mes: <strong className="text-gray-900">{pacientesMes.toLocaleString()}</strong></span>
              <span>💎 Platino sin actividad: <strong className="text-red-600">{platinoSinPacientes.length}</strong></span>
            </div>
          </BentoCard>

          {/* ── Row 2: Por sucursal ── */}
          <BentoCard
            title="Pacientes por sucursal"
            subtitle={`${fechaDesde} → ${fechaHasta}`}
            className="col-span-2"
          >
            <HorizontalBarChart
              rows={(metrics?.porSucursal ?? []).map(s => ({ label: s.nombre, value: s.pacientes }))}
              emptyText="Sin datos en el período"
            />
          </BentoCard>

          <BentoCard
            title="Estudios por sucursal"
            subtitle="Estudios realizados"
            className="col-span-2"
          >
            <HorizontalBarChart
              rows={(metrics?.porSucursal ?? []).map(s => ({
                label: s.nombre,
                value: s.estudios,
                color: 'bg-accent-500',
              }))}
              emptyText="Sin datos en el período"
            />
          </BentoCard>

          {/* ── Row 3: Fidelización y Alertas ── */}
          <BentoCard
            title="Nivel de fidelización"
            subtitle="Distribución de doctores"
            className="col-span-2"
          >
            <FidelizacionChart doctores={doctores} />
          </BentoCard>

          <AlertCard alerts={alerts} className="col-span-2" />

          {/* ── Row 4: Zonas y Corte ── */}
          <BentoCard
            title="Pacientes por zona"
            subtitle="Distribución geográfica del período"
            className="col-span-2"
          >
            <ZonaChart pacientesPorZona={metrics?.porZona ?? []} />
          </BentoCard>

          <BentoCard
            title="Corte de caja"
            subtitle={fechaHasta}
            className="col-span-2"
          >
            {corte ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Entradas</span>
                  <span className="text-sm font-semibold text-green-600">
                    {formatCurrency(corte.total_entradas)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">Salidas</span>
                  <span className="text-sm font-semibold text-red-600">
                    {formatCurrency(corte.total_salidas)}
                  </span>
                </div>
                <div className="border-t pt-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">Neto</span>
                  <span className="text-lg font-bold text-gray-900">
                    {formatCurrency(corte.neto)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400">
                Selecciona una sucursal para ver el corte de caja
              </p>
            )}
          </BentoCard>
        </div>
      )}
    </div>
  )
}
