'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { ClipboardList, Receipt, FileText, Plus, Loader2, Calculator } from 'lucide-react'
import { StatCard } from '@/shared/components/ui/stat-card'
import { BentoCard } from '@/shared/components/ui/bento-card'
import { getOrdenesDelDia } from '@/actions/ordenes'
import { cn, formatTime } from '@/shared/lib/utils'
import { ESTADOS_ORDEN } from '@/shared/lib/constants'
import type { EstadoOrden, Profile } from '@/shared/types/database'

interface DashboardRecepcionProps {
  profile: Profile
}

interface OrdenRow {
  id: string
  created_at: string
  estado: EstadoOrden
  pacientes: { nombre: string } | null
  doctores: { nombre: string } | null
}

const ESTADO_BADGE: Record<EstadoOrden, string> = {
  pendiente: 'bg-yellow-100 text-yellow-800',
  en_proceso: 'bg-blue-100 text-blue-800',
  entregado: 'bg-green-100 text-green-800',
  cancelado: 'bg-red-100 text-red-800',
}

export function DashboardRecepcion({ profile }: DashboardRecepcionProps) {
  const [ordenes, setOrdenes] = useState<OrdenRow[]>([])
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    try {
      const result = await getOrdenesDelDia(profile.sucursal_id ?? undefined)
      const data = (result.data ?? []) as unknown as OrdenRow[]
      setOrdenes(data)
    } catch {
      // Error silencioso
    } finally {
      setLoading(false)
    }
  }, [profile.sucursal_id])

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

  const totalOrdenes = ordenes.length
  const porEstado = ESTADOS_ORDEN.map((e) => ({
    ...e,
    count: ordenes.filter((o) => o.estado === e.value).length,
  }))

  const ultimas = ordenes.slice(0, 10)

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* Row 1 */}
      <StatCard
        label="Ordenes hoy"
        value={String(totalOrdenes)}
        icon={<ClipboardList className="h-6 w-6" />}
      />

      <BentoCard title="Acciones rapidas" className="col-span-1">
        <div className="grid grid-cols-1 gap-3">
          <Link
            href="/recepcion/nueva-orden"
            className="flex items-center gap-3 rounded-lg bg-brand-50 p-4 text-brand-700 hover:bg-brand-100 transition-colors"
          >
            <Plus className="h-5 w-5" />
            <span className="text-sm font-medium">Nueva Orden</span>
          </Link>
          <Link
            href="/finanzas/caja-chica"
            className="flex items-center gap-3 rounded-lg bg-amber-50 p-4 text-amber-700 hover:bg-amber-100 transition-colors"
          >
            <Receipt className="h-5 w-5" />
            <span className="text-sm font-medium">Gasto Caja Chica</span>
          </Link>
          <Link
            href="/finanzas/corte-caja"
            className="flex items-center gap-3 rounded-lg bg-blue-50 p-4 text-blue-700 hover:bg-blue-100 transition-colors"
          >
            <Calculator className="h-5 w-5" />
            <span className="text-sm font-medium">Corte de Caja</span>
          </Link>
          <Link
            href="/facturacion"
            className="flex items-center gap-3 rounded-lg bg-green-50 p-4 text-green-700 hover:bg-green-100 transition-colors"
          >
            <FileText className="h-5 w-5" />
            <span className="text-sm font-medium">Facturar</span>
          </Link>
        </div>
      </BentoCard>

      {/* Row 2: Status breakdown */}
      <BentoCard title="Estado de ordenes" className="col-span-2">
        <div className="flex gap-4 mb-4">
          {porEstado.map((e) => (
            <div key={e.value} className="flex items-center gap-2">
              <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium', ESTADO_BADGE[e.value as EstadoOrden])}>
                {e.label}
              </span>
              <span className="text-sm font-semibold text-gray-700">{e.count}</span>
            </div>
          ))}
        </div>
      </BentoCard>

      {/* Row 3: Ultimas ordenes */}
      <BentoCard title="Ultimas ordenes" subtitle="Hoy" className="col-span-2">
        {ultimas.length === 0 ? (
          <p className="text-sm text-gray-400">Sin ordenes hoy</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                  <th className="pb-2 font-medium">Hora</th>
                  <th className="pb-2 font-medium">Paciente</th>
                  <th className="pb-2 font-medium">Doctor</th>
                  <th className="pb-2 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {ultimas.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50">
                    <td className="py-2 text-gray-600">{formatTime(o.created_at)}</td>
                    <td className="py-2 font-medium text-gray-800">
                      {o.pacientes?.nombre ?? 'N/A'}
                    </td>
                    <td className="py-2 text-gray-600">
                      {o.doctores?.nombre ?? 'N/A'}
                    </td>
                    <td className="py-2">
                      <span className={cn(
                        'inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                        ESTADO_BADGE[o.estado]
                      )}>
                        {ESTADOS_ORDEN.find((e) => e.value === o.estado)?.label ?? o.estado}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </BentoCard>
    </div>
  )
}
