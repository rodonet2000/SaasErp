'use client'

import { useEffect, useRef, useState, useTransition, type MouseEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Clock, AlertTriangle, Search, X, Calendar, Paperclip, Globe2 } from 'lucide-react'
import { updateOrdenEstado, getOrdenesDelDia, buscarOrdenesGlobal } from '@/actions/ordenes'
import { ESTADOS_ORDEN } from '@/shared/lib/constants'
import { cn, fechaHoyMexico, formatCurrency, formatDate, formatTime } from '@/shared/lib/utils'
import type { EstadoOrden } from '@/shared/types/database'

interface OrdenItemData {
  id: string
  estudio_id: string
  cantidad: number
  precio_unitario: number
  importe: number
  estudios: { nombre: string } | null
}

interface OrdenData {
  id: string
  fecha: string
  folio_ticket: string | null
  prioridad: string
  metodo_pago: string | null
  subtotal: number
  descuento: number
  total: number
  pago_recibido: number
  cambio: number
  estado: EstadoOrden
  created_at: string
  notas: string | null
  fecha_entrega: string | null
  pacientes: { id: string; nombre: string } | null
  doctores: { id: string; nombre: string } | null
  orden_items: OrdenItemData[]
}

interface OrdenListProps {
  ordenes: OrdenData[]
}

const ESTADO_COLORS: Record<EstadoOrden, string> = {
  pendiente: 'bg-yellow-100 text-yellow-800',
  en_proceso: 'bg-blue-100 text-blue-800',
  entregado: 'bg-green-100 text-green-800',
  cancelado: 'bg-red-100 text-red-800',
}

const FILTER_TABS = [
  { value: 'todos', label: 'Todos' },
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'en_proceso', label: 'En Proceso' },
  { value: 'entregado', label: 'Entregados' },
] as const

type FilterTab = (typeof FILTER_TABS)[number]['value']

export function OrdenList({ ordenes: initialOrdenes }: OrdenListProps) {
  const router = useRouter()
  const hoy = fechaHoyMexico()
  const [ordenes, setOrdenes] = useState(initialOrdenes)
  const [activeFilter, setActiveFilter] = useState<FilterTab>('todos')
  const [busqueda, setBusqueda] = useState('')
  const [fechaInicio, setFechaInicio] = useState(hoy)
  const [fechaFin, setFechaFin] = useState(hoy)
  const [isPending, startTransition] = useTransition()

  // Resultados de busqueda global (sin restriccion de fechas). null = no hay
  // busqueda activa, se usa el listado del rango de fechas seleccionado.
  const [busquedaResultados, setBusquedaResultados] = useState<OrdenData[] | null>(null)
  const [buscandoGlobal, setBuscandoGlobal] = useState(false)
  const busquedaSeq = useRef(0)

  useEffect(() => {
    const term = busqueda.trim()
    if (term.length < 2) {
      setBusquedaResultados(null)
      setBuscandoGlobal(false)
      return
    }

    setBuscandoGlobal(true)
    const seq = ++busquedaSeq.current
    const timeout = setTimeout(async () => {
      const result = await buscarOrdenesGlobal(term)
      if (seq !== busquedaSeq.current) return // respuesta obsoleta, ya hay una busqueda mas nueva
      setBusquedaResultados(result.data ? (result.data as unknown as OrdenData[]) : [])
      setBuscandoGlobal(false)
    }, 400)

    return () => clearTimeout(timeout)
  }, [busqueda])

  const query = busqueda.trim().toUpperCase()
  const buscandoActivo = query.length >= 2

  // Mientras se espera la respuesta del servidor, se filtra localmente sobre
  // el rango cargado para dar respuesta instantanea; al llegar la respuesta
  // global se reemplaza por el resultado sin restriccion de fechas.
  const fuente = buscandoActivo && busquedaResultados !== null ? busquedaResultados : ordenes

  const filtered = fuente
    .filter(o => activeFilter === 'todos' || o.estado === activeFilter)
    .filter(o => {
      if (!query) return true
      const folio = (o.folio_ticket ?? '').toUpperCase()
      return folio.includes(query) || o.pacientes?.nombre.toUpperCase().includes(query)
    })

  function handleEstadoChange(ordenId: string, newEstado: string) {
    startTransition(async () => {
      const result = await updateOrdenEstado(ordenId, newEstado)
      if (!result.error) {
        const patch = (list: OrdenData[]) =>
          list.map((o) => (o.id === ordenId ? { ...o, estado: newEstado as EstadoOrden } : o))
        setOrdenes(patch)
        setBusquedaResultados((prev) => (prev ? patch(prev) : prev))
      }
    })
  }

  function handleRangoChange(nuevoInicio: string, nuevoFin: string) {
    setFechaInicio(nuevoInicio)
    setFechaFin(nuevoFin)
    startTransition(async () => {
      const result = await getOrdenesDelDia(undefined, nuevoInicio, nuevoFin)
      if (result.data) {
        setOrdenes(result.data as unknown as OrdenData[])
      }
    })
  }

  function handleRowClick(ordenId: string) {
    router.push(`/recepcion/${ordenId}`)
  }

  function handleArchivosClick(e: MouseEvent, ordenId: string) {
    e.stopPropagation()
    router.push(`/recepcion/${ordenId}#archivos`)
  }

  return (
    <div className="space-y-4">
      {/* Filtro por rango de fechas */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Calendar className="h-4 w-4" />
          <span className="font-medium text-gray-700">Rango de fechas</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={fechaInicio}
            max={fechaFin}
            onChange={e => { if (e.target.value) handleRangoChange(e.target.value, fechaFin) }}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          <span className="text-gray-400">a</span>
          <input
            type="date"
            value={fechaFin}
            min={fechaInicio}
            onChange={e => { if (e.target.value) handleRangoChange(fechaInicio, e.target.value) }}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        {(fechaInicio !== hoy || fechaFin !== hoy) && (
          <button
            type="button"
            onClick={() => handleRangoChange(hoy, hoy)}
            className="text-xs font-medium text-brand-600 hover:text-brand-700"
          >
            Volver a hoy
          </button>
        )}
        {isPending && <span className="text-xs text-gray-400">Cargando…</span>}
      </div>

      {/* Barra de filtros + búsqueda */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Tabs de estado */}
        <div className="flex gap-1 rounded-lg bg-gray-100 p-1 flex-1 min-w-[280px]">
          {FILTER_TABS.map((tab) => {
            const count =
              tab.value === 'todos'
                ? fuente.length
                : fuente.filter((o) => o.estado === tab.value).length
            return (
              <button
                key={tab.value}
                onClick={() => setActiveFilter(tab.value)}
                className={cn(
                  'flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  activeFilter === tab.value
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                )}
              >
                {tab.label}
                <span className="ml-1 text-xs text-gray-400">({count})</span>
              </button>
            )
          })}
        </div>

        {/* Búsqueda por folio / paciente — busca en todo el historico, no solo en el rango */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400 pointer-events-none" />
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar serie, folio o paciente (cualquier fecha)..."
            className="rounded-lg border border-gray-300 pl-9 pr-8 py-2 text-sm w-72 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Aviso: la busqueda dejo de estar limitada al rango de fechas */}
      {buscandoActivo && (
        <div className="flex items-center gap-2 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2 text-xs text-blue-700">
          <Globe2 className="h-3.5 w-3.5 shrink-0" />
          {buscandoGlobal
            ? 'Buscando en todo el histórico…'
            : `Mostrando resultados de todo el histórico para "${busqueda.trim()}" (no limitado al rango de fechas)`}
        </div>
      )}

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-gray-200 p-12 text-center">
          <Clock className="mx-auto h-8 w-8 text-gray-400" />
          <p className="mt-2 text-sm text-gray-500">
            {buscandoActivo && !buscandoGlobal
              ? `No se encontraron órdenes para "${busqueda.trim()}" en ninguna fecha`
              : 'No hay órdenes para mostrar'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-600 whitespace-nowrap">Fecha</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600 whitespace-nowrap">Folio</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Paciente</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Doctor</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Estudio(s)</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">Estado</th>
                <th className="px-4 py-3 text-right font-medium text-gray-600">Total</th>
                <th className="px-4 py-3 text-center font-medium text-gray-600">Archivos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((orden) => (
                <tr
                  key={orden.id}
                  onClick={() => handleRowClick(orden.id)}
                  className="cursor-pointer hover:bg-gray-50 transition-colors"
                >
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                    <div className="text-xs font-medium text-gray-800">{formatDate(orden.created_at)}</div>
                    <div className="flex items-center gap-1 text-xs text-gray-500">
                      {formatTime(orden.created_at)}
                      {orden.prioridad === 'urgente' && (
                        <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {orden.folio_ticket
                      ? (
                        <span className="font-mono text-xs font-semibold text-brand-700 bg-brand-50 rounded px-2 py-0.5">
                          {orden.folio_ticket}
                        </span>
                      )
                      : <span className="text-gray-300 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {orden.pacientes?.nombre ?? 'Sin paciente'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    {orden.doctores?.nombre ?? 'Sin doctor'}
                  </td>
                  <td className="px-4 py-3 text-gray-600">
                    <div className="max-w-[200px] truncate">
                      {orden.orden_items
                        .map(
                          (item) =>
                            `${item.estudios?.nombre ?? 'Estudio'}${item.cantidad > 1 ? ` x${item.cantidad}` : ''}`
                        )
                        .join(', ')}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={orden.estado}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => handleEstadoChange(orden.id, e.target.value)}
                      disabled={isPending}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium border-0 cursor-pointer',
                        ESTADO_COLORS[orden.estado]
                      )}
                    >
                      {ESTADOS_ORDEN.map((estado) => (
                        <option key={estado.value} value={estado.value}>
                          {estado.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-900">
                    {formatCurrency(orden.total)}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={(e) => handleArchivosClick(e, orden.id)}
                      title="Ver / agregar archivos de estudio"
                      className="inline-flex items-center justify-center rounded-lg border border-gray-200 p-1.5 text-gray-500 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600 transition-colors"
                    >
                      <Paperclip className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
