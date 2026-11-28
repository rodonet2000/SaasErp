'use client'

import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { Sucursal } from '@/shared/types/database'

interface DashboardFiltersBarProps {
  sucursales: Sucursal[]
  fechaDesde: string
  fechaHasta: string
  sucursalId: string | undefined
  onFechaDesde: (v: string) => void
  onFechaHasta: (v: string) => void
  onSucursal: (v: string | undefined) => void
  onReset: () => void
}

export function DashboardFiltersBar({
  sucursales,
  fechaDesde,
  fechaHasta,
  sucursalId,
  onFechaDesde,
  onFechaHasta,
  onSucursal,
  onReset,
}: DashboardFiltersBarProps) {
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
      <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
        <SlidersHorizontal className="h-4 w-4 text-brand-500" />
        Filtros
      </div>

      <div className="flex flex-wrap items-end gap-3">
        {/* Fecha desde */}
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Desde</label>
          <input
            type="date"
            value={fechaDesde}
            max={fechaHasta}
            onChange={e => onFechaDesde(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {/* Fecha hasta */}
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Hasta</label>
          <input
            type="date"
            value={fechaHasta}
            min={fechaDesde}
            onChange={e => onFechaHasta(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {/* Sucursal */}
        {sucursales.length > 1 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Sucursal</label>
            <select
              value={sucursalId ?? ''}
              onChange={e => onSucursal(e.target.value || undefined)}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map(s => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}

        {/* Reset */}
        <button
          onClick={onReset}
          title="Restablecer filtros"
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-500 hover:bg-gray-50 hover:text-gray-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Limpiar
        </button>
      </div>
    </div>
  )
}
