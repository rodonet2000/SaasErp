'use client'

import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, ChevronsUpDown, Users, Pencil } from 'lucide-react'
import { NivelBadge, TendenciaBadge, EstatusBadge } from './metric-badges'
import { formatDate } from '@/shared/lib/utils'
import { cn } from '@/shared/lib/utils'
import type { DoctorConMetricas, DoctorFilters } from '@/shared/types/database'

interface DoctorTableProps {
  data: DoctorConMetricas[]
  count: number
  filters: DoctorFilters
  onFiltersChange: (filters: DoctorFilters) => void
  onEdit?: (doctor: DoctorConMetricas) => void
  isLoading?: boolean
}

const SORTABLE_COLUMNS: Array<{
  key: string
  label: string
  className?: string
}> = [
  { key: 'nombre', label: 'Nombre' },
  { key: 'especialidad_nombre', label: 'Especialidad' },
  { key: 'zona_nombre', label: 'Zona' },
  { key: 'nivel_fidelizacion', label: 'Nivel' },
  { key: 'tendencia', label: 'Tendencia' },
  { key: 'estatus', label: 'Estatus' },
  { key: 'pacientes_mes_actual', label: 'Pac. Mes', className: 'text-right' },
  { key: 'pacientes_promedio_3m', label: 'Prom. 3M', className: 'text-right' },
  { key: 'ultima_visita', label: 'Ultima Visita' },
  { key: 'asesor_nombre', label: 'Asesor' },
]

export function DoctorTable({
  data,
  count,
  filters,
  onFiltersChange,
  onEdit,
  isLoading,
}: DoctorTableProps) {
  const router = useRouter()
  const page = filters.page ?? 1
  const perPage = filters.per_page ?? 25
  const totalPages = Math.ceil(count / perPage)

  function handleSort(column: string) {
    const isCurrentSort = filters.sort_by === column
    const newDir =
      isCurrentSort && filters.sort_dir === 'asc' ? 'desc' : 'asc'
    onFiltersChange({ ...filters, sort_by: column, sort_dir: newDir })
  }

  function handlePageChange(newPage: number) {
    if (newPage < 1 || newPage > totalPages) return
    onFiltersChange({ ...filters, page: newPage })
  }

  if (isLoading) {
    return (
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="animate-pulse p-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="mb-3 h-10 rounded bg-gray-100"
            />
          ))}
        </div>
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
        <Users className="mb-4 h-12 w-12 text-gray-300" />
        <p className="mb-2 text-lg font-medium text-gray-500">
          Sin doctores
        </p>
        <p className="text-sm text-gray-400">
          No se encontraron doctores con los filtros seleccionados
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {SORTABLE_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  onClick={() => handleSort(col.key)}
                  className={cn(
                    'cursor-pointer px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500 hover:text-gray-700',
                    col.className
                  )}
                >
                  <div className="flex items-center gap-1">
                    {col.label}
                    <ChevronsUpDown
                      className={cn(
                        'h-3 w-3',
                        filters.sort_by === col.key
                          ? 'text-brand-500'
                          : 'text-gray-300'
                      )}
                    />
                  </div>
                </th>
              ))}
              {onEdit && (
                <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                  Editar
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {data.map((doctor) => (
              <tr
                key={doctor.id}
                onClick={() => router.push(`/doctores/${doctor.id}`)}
                className="cursor-pointer hover:bg-gray-50"
              >
                <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">
                  {doctor.nombre}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                  {doctor.especialidad_nombre ?? '---'}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                  {doctor.zona_nombre ?? '---'}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <NivelBadge nivel={doctor.nivel_fidelizacion} />
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <TendenciaBadge tendencia={doctor.tendencia} />
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <EstatusBadge estatus={doctor.estatus} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                  {doctor.pacientes_mes_actual}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-sm text-gray-900">
                  {doctor.pacientes_promedio_3m}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                  {doctor.ultima_visita
                    ? formatDate(doctor.ultima_visita)
                    : 'Sin visitas'}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                  {doctor.asesor_nombre ?? 'Sin asignar'}
                </td>
                {onEdit && (
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button
                      onClick={(e) => { e.stopPropagation(); onEdit(doctor) }}
                      className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-brand-500"
                      title="Editar doctor"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between border-t border-gray-200 px-4 py-3">
        <p className="text-sm text-gray-500">
          Mostrando {(page - 1) * perPage + 1} a{' '}
          {Math.min(page * perPage, count)} de {count} doctores
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handlePageChange(page - 1)}
            disabled={page <= 1}
            className="rounded-lg border border-gray-300 p-2 text-gray-500 hover:bg-gray-50 disabled:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm text-gray-700">
            Pagina {page} de {totalPages}
          </span>
          <button
            onClick={() => handlePageChange(page + 1)}
            disabled={page >= totalPages}
            className="rounded-lg border border-gray-300 p-2 text-gray-500 hover:bg-gray-50 disabled:opacity-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
