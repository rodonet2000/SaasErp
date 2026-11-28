'use client'

import { useState, useTransition } from 'react'
import {
  Download, RefreshCw, AlertTriangle, CheckCircle2,
  ChevronDown, Package, Filter
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import type { Sucursal } from '@/shared/types/database'

interface ExistenciaRow {
  almacen: string
  es_central: string
  insumo: string
  codigo: string
  categoria: string
  unidad: string
  existencia_actual: string
  stock_minimo: string
  alerta: string
  costo_unitario: string
  valor_inventario: string
  ultima_actualizacion: string
}

interface Props { sucursales: Sucursal[] }

export function ReporteExistencias({ sucursales }: Props) {
  const [sucursalId, setSucursalId] = useState('')
  const [soloAlerta, setSoloAlerta] = useState(false)
  const [rows, setRows]             = useState<ExistenciaRow[]>([])
  const [buscado, setBuscado]       = useState(false)
  const [descargando, setDescargando] = useState(false)
  const [isPending, start]          = useTransition()

  function buildParams() {
    const p = new URLSearchParams()
    if (sucursalId) p.set('sucursal_id', sucursalId)
    if (soloAlerta) p.set('solo_alerta', '1')
    return p
  }

  function handleConsultar() {
    start(async () => {
      const res = await fetch(`/api/inventario/reporte-existencias?${buildParams()}&formato=json`)
      if (res.ok) { setRows(await res.json()); setBuscado(true) }
    })
  }

  async function handleDescargar() {
    setDescargando(true)
    try {
      const res = await fetch(`/api/inventario/reporte-existencias?${buildParams()}&formato=xlsx`)
      if (!res.ok) return
      const blob = await res.blob()
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href = url
      a.download = `existencias-inventario-${new Date().toISOString().slice(0, 10)}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setDescargando(false)
    }
  }

  // Estadísticas rápidas
  const total      = rows.length
  const alertas    = rows.filter(r => r.alerta === 'BAJO MÍNIMO').length
  const valorTotal = rows.reduce((s, r) => s + (parseFloat(r.valor_inventario) || 0), 0)

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <p className="text-xs font-semibold uppercase text-gray-500 mb-3 flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5" /> Filtros
        </p>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Almacén</label>
            <div className="relative">
              <select value={sucursalId} onChange={e => setSucursalId(e.target.value)}
                className="rounded-lg border border-gray-300 pl-3 pr-8 py-2 text-sm focus:border-brand-500 focus:outline-none appearance-none bg-white">
                <option value="">Todos los almacenes</option>
                {sucursales.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}{s.es_almacen_central ? ' ⭐ Central' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={soloAlerta} onChange={e => setSoloAlerta(e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500" />
            <span className="text-sm text-gray-700">Solo insumos con alerta</span>
            {soloAlerta && <AlertTriangle className="h-4 w-4 text-amber-500" />}
          </label>
          <div className="flex gap-2 ml-auto">
            <button onClick={handleConsultar} disabled={isPending}
              className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
              <RefreshCw className={cn('h-4 w-4', isPending && 'animate-spin')} />
              {isPending ? 'Consultando...' : 'Consultar'}
            </button>
            {buscado && (
              <button onClick={handleDescargar} disabled={descargando}
                className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40">
                <Download className="h-4 w-4" />
                {descargando ? 'Generando...' : 'Descargar Excel'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* KPIs */}
      {buscado && (
        <div className="grid grid-cols-3 gap-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500 font-medium uppercase">Total insumos</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{total}</p>
          </div>
          <div className={cn('rounded-xl border p-4', alertas > 0 ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-white')}>
            <p className="text-xs text-gray-500 font-medium uppercase flex items-center gap-1">
              <AlertTriangle className={cn('h-3.5 w-3.5', alertas > 0 ? 'text-amber-500' : 'text-gray-400')} />
              Bajo mínimo
            </p>
            <p className={cn('text-3xl font-bold mt-1', alertas > 0 ? 'text-amber-600' : 'text-gray-900')}>{alertas}</p>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500 font-medium uppercase">Valor inventario</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">${valorTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
          </div>
        </div>
      )}

      {/* Tabla */}
      {buscado && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          {rows.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Package className="h-8 w-8 mx-auto mb-2 opacity-30" />
              No hay existencias con los filtros aplicados
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
                  <th className="px-4 py-3 text-left">Almacén</th>
                  <th className="px-4 py-3 text-left">Insumo</th>
                  <th className="px-4 py-3 text-left hidden sm:table-cell">Categoría</th>
                  <th className="px-4 py-3 text-left">U.M.</th>
                  <th className="px-4 py-3 text-right">Existencia</th>
                  <th className="px-4 py-3 text-right hidden sm:table-cell">Mínimo</th>
                  <th className="px-4 py-3 text-center">Estado</th>
                  <th className="px-4 py-3 text-right hidden md:table-cell">Costo Unit.</th>
                  <th className="px-4 py-3 text-right hidden md:table-cell">Valor $</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((r, i) => {
                  const alerta = r.alerta === 'BAJO MÍNIMO'
                  return (
                    <tr key={i} className={cn('hover:bg-gray-50/80', alerta && 'bg-amber-50/40')}>
                      <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap">
                        {r.almacen}
                        {r.es_central === 'Sí' && <span className="ml-1 text-xs">⭐</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-gray-900">{r.insumo}</p>
                        {r.codigo && <p className="text-xs text-gray-400">{r.codigo}</p>}
                      </td>
                      <td className="px-4 py-2.5 hidden sm:table-cell text-gray-500 text-xs">{r.categoria || '—'}</td>
                      <td className="px-4 py-2.5 text-gray-500 text-xs">{r.unidad}</td>
                      <td className={cn('px-4 py-2.5 text-right font-bold', alerta ? 'text-amber-600' : 'text-gray-900')}>
                        {parseFloat(r.existencia_actual).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right hidden sm:table-cell text-gray-400">
                        {parseFloat(r.stock_minimo).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {alerta
                          ? <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                              <AlertTriangle className="h-3 w-3" /> Bajo mín.
                            </span>
                          : <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                              <CheckCircle2 className="h-3 w-3" /> OK
                            </span>
                        }
                      </td>
                      <td className="px-4 py-2.5 text-right hidden md:table-cell text-gray-500">
                        ${parseFloat(r.costo_unitario || '0').toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right hidden md:table-cell font-medium text-gray-700">
                        ${parseFloat(r.valor_inventario || '0').toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-200 bg-gray-50">
                  <td colSpan={7} className="px-4 py-2.5 text-right text-sm font-semibold text-gray-600 hidden md:table-cell">Total valor inventario:</td>
                  <td colSpan={2} className="px-4 py-2.5 text-right font-bold text-gray-900 hidden md:table-cell">
                    ${valorTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
