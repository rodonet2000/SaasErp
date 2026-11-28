'use client'

import { useState, useEffect } from 'react'
import { Search, X, Download } from 'lucide-react'
import { getEspecialidades, getZonas, getAsesores } from '@/actions/doctores'
import { NIVELES_FIDELIZACION } from '@/shared/lib/constants'
import type { DoctorFilters } from '@/shared/types/database'

interface SelectOption {
  id: string
  nombre?: string
  full_name?: string
}

interface DoctorFiltersProps {
  filters: DoctorFilters
  onFilterChange: (key: keyof DoctorFilters, value: string | undefined) => void
  onClear: () => void
  userRole: string
}

export function DoctorFiltersBar({
  filters,
  onFilterChange,
  onClear,
  userRole,
}: DoctorFiltersProps) {
  const [especialidades, setEspecialidades] = useState<SelectOption[]>([])
  const [zonas, setZonas] = useState<SelectOption[]>([])
  const [asesores, setAsesores] = useState<SelectOption[]>([])

  useEffect(() => {
    async function loadCatalogs() {
      const [esp, zon, ase] = await Promise.all([
        getEspecialidades(),
        getZonas(),
        userRole === 'direccion' ? getAsesores() : Promise.resolve([]),
      ])
      setEspecialidades(esp)
      setZonas(zon)
      setAsesores(ase)
    }
    loadCatalogs()
  }, [userRole])

  function handleExport() {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value))
      }
    })
    window.open(`/api/reportes/export-excel?${params.toString()}`, '_blank')
  }

  const hasActiveFilters =
    filters.status ||
    filters.nivel ||
    filters.zona ||
    filters.tendencia ||
    filters.especialidad ||
    filters.asesor_id ||
    filters.search

  return (
    <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar por nombre o teléfono..."
            value={filters.search ?? ''}
            onChange={(e) =>
              onFilterChange('search', e.target.value || undefined)
            }
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>

        {/* Status */}
        <select
          value={filters.status ?? ''}
          onChange={(e) =>
            onFilterChange('status', e.target.value || undefined)
          }
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Estatus</option>
          <option value="activo">Activo</option>
          <option value="inactivo">Inactivo</option>
          <option value="critico">Critico</option>
        </select>

        {/* Nivel */}
        <select
          value={filters.nivel ?? ''}
          onChange={(e) =>
            onFilterChange('nivel', e.target.value || undefined)
          }
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Nivel</option>
          {NIVELES_FIDELIZACION.map((n) => (
            <option key={n.value} value={n.value}>
              {n.label}
            </option>
          ))}
        </select>

        {/* Zona */}
        <select
          value={filters.zona ?? ''}
          onChange={(e) =>
            onFilterChange('zona', e.target.value || undefined)
          }
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Zona</option>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre}
            </option>
          ))}
        </select>

        {/* Tendencia */}
        <select
          value={filters.tendencia ?? ''}
          onChange={(e) =>
            onFilterChange('tendencia', e.target.value || undefined)
          }
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Tendencia</option>
          <option value="subio">Subio</option>
          <option value="bajo">Bajo</option>
          <option value="igual">Igual</option>
        </select>

        {/* Especialidad */}
        <select
          value={filters.especialidad ?? ''}
          onChange={(e) =>
            onFilterChange('especialidad', e.target.value || undefined)
          }
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Especialidad</option>
          {especialidades.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
        </select>

        {/* Asesor (solo direccion) */}
        {userRole === 'direccion' && (
          <select
            value={filters.asesor_id ?? ''}
            onChange={(e) =>
              onFilterChange('asesor_id', e.target.value || undefined)
            }
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">Asesor</option>
            {asesores.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-between">
        <div>
          {hasActiveFilters && (
            <button
              onClick={onClear}
              className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
            >
              <X className="h-4 w-4" />
              Limpiar filtros
            </button>
          )}
        </div>
        <button
          onClick={handleExport}
          className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <Download className="h-4 w-4" />
          Exportar Excel
        </button>
      </div>
    </div>
  )
}
