'use client'

import { useState, useTransition } from 'react'
import {
  Download, RefreshCw, ArrowDownCircle, ArrowUpCircle,
  Filter, TrendingUp, TrendingDown, Minus
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { CONCEPTOS_ENTRADA, CONCEPTOS_SALIDA } from '@/shared/lib/constants'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Insumo, Sucursal } from '@/shared/types/database'

interface MovRow {
  fecha: string
  almacen: string
  insumo: string
  categoria: string
  unidad: string
  tipo: string
  concepto: string
  cantidad: string
  costo_unitario: string | null
  costo_total: string | null
  notas: string | null
  registrado_por: string | null
  referencia_tipo: string | null
}

interface Props { insumos: Insumo[]; sucursales: Sucursal[] }

const todayStr = () => new Date().toISOString().slice(0, 10)
const primerDiaMes = () => {
  const d = new Date(); d.setDate(1); return d.toISOString().slice(0, 10)
}

const TODOS_CONCEPTOS = [
  ...CONCEPTOS_ENTRADA.map(c => ({ ...c, tipo: 'entrada' })),
  ...CONCEPTOS_SALIDA.map(c => ({ ...c, tipo: 'salida' })),
]

export function ReporteMovimientosDetalle({ insumos, sucursales }: Props) {
  const [sucursalId, setSucursalId] = useState('')
  const [insumoId, setInsumoId]     = useState('')
  const [tipo, setTipo]             = useState('')
  const [concepto, setConcepto]     = useState('')
  const [desde, setDesde]           = useState(primerDiaMes())
  const [hasta, setHasta]           = useState(todayStr())
  const [rows, setRows]             = useState<MovRow[]>([])
  const [buscado, setBuscado]       = useState(false)
  const [descargando, setDescargando] = useState(false)
  const [isPending, start]          = useTransition()

  function buildParams() {
    const p = new URLSearchParams()
    if (sucursalId) p.set('sucursal_id', sucursalId)
    if (insumoId)   p.set('insumo_id', insumoId)
    if (tipo)       p.set('tipo', tipo)
    if (concepto)   p.set('concepto', concepto)
    if (desde)      p.set('desde', desde)
    if (hasta)      p.set('hasta', hasta)
    return p
  }

  function handleConsultar() {
    start(async () => {
      const res = await fetch(`/api/inventario/reporte-movimientos?${buildParams()}&formato=json`)
      if (res.ok) { setRows(await res.json()); setBuscado(true) }
    })
  }

  async function handleDescargar() {
    setDescargando(true)
    try {
      const res = await fetch(`/api/inventario/reporte-movimientos?${buildParams()}&formato=xlsx`)
      if (!res.ok) return
      const blob = await res.blob()
      const url  = URL.createObjectURL(blob)
      const a    = document.createElement('a')
      a.href     = url
      a.download = `movimientos-inventario-${desde}_al_${hasta}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setDescargando(false)
    }
  }

  // Estadísticas
  const totalEntradas     = rows.filter(r => r.tipo === 'entrada').reduce((s, r) => s + parseFloat(r.cantidad), 0)
  const totalSalidas      = rows.filter(r => r.tipo === 'salida').reduce((s, r) => s + parseFloat(r.cantidad), 0)
  const costoTotalEntradas = rows.filter(r => r.tipo === 'entrada').reduce((s, r) => s + (parseFloat(r.costo_total ?? '0') || 0), 0)
  const costoTotalSalidas  = rows.filter(r => r.tipo === 'salida').reduce((s, r) => s + (parseFloat(r.costo_total ?? '0') || 0), 0)
  const numMovimientos    = rows.length

  const conceptosFiltrados = tipo
    ? TODOS_CONCEPTOS.filter(c => c.tipo === tipo)
    : TODOS_CONCEPTOS

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-4">
        <p className="text-xs font-semibold uppercase text-gray-500 flex items-center gap-1.5">
          <Filter className="h-3.5 w-3.5" /> Filtros del reporte
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Desde *</label>
            <input type="date" value={desde} onChange={e => setDesde(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Hasta *</label>
            <input type="date" value={hasta} onChange={e => setHasta(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Almacén</label>
            <select value={sucursalId} onChange={e => setSucursalId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Todos</option>
              {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐' : ''}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Insumo</label>
            <select value={insumoId} onChange={e => setInsumoId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Todos</option>
              {insumos.map(i => <option key={i.id} value={i.id}>{i.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo</label>
            <select value={tipo} onChange={e => { setTipo(e.target.value); setConcepto('') }}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Ambos</option>
              <option value="entrada">Solo Entradas</option>
              <option value="salida">Solo Salidas</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Concepto</label>
            <select value={concepto} onChange={e => setConcepto(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Todos</option>
              {conceptosFiltrados.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={handleConsultar} disabled={isPending}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
            <RefreshCw className={cn('h-4 w-4', isPending && 'animate-spin')} />
            {isPending ? 'Consultando...' : 'Consultar'}
          </button>
          {buscado && rows.length > 0 && (
            <button onClick={handleDescargar} disabled={descargando}
              className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40">
              <Download className="h-4 w-4" />
              {descargando ? 'Generando...' : 'Descargar Excel'}
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      {buscado && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500 font-medium uppercase">Movimientos</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{numMovimientos}</p>
          </div>
          <div className="rounded-xl border border-green-200 bg-green-50 p-4">
            <p className="text-xs text-gray-500 font-medium uppercase flex items-center gap-1">
              <TrendingUp className="h-3.5 w-3.5 text-green-600" /> Total entradas
            </p>
            <p className="text-2xl font-bold text-green-700 mt-1">{totalEntradas.toFixed(2)}</p>
            {costoTotalEntradas > 0 && (
              <p className="text-xs text-green-600 mt-0.5">${costoTotalEntradas.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
            )}
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs text-gray-500 font-medium uppercase flex items-center gap-1">
              <TrendingDown className="h-3.5 w-3.5 text-red-600" /> Total salidas
            </p>
            <p className="text-2xl font-bold text-red-700 mt-1">{totalSalidas.toFixed(2)}</p>
            {costoTotalSalidas > 0 && (
              <p className="text-xs text-red-600 mt-0.5">${costoTotalSalidas.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
            )}
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <p className="text-xs text-gray-500 font-medium uppercase flex items-center gap-1">
              <Minus className="h-3.5 w-3.5 text-gray-500" /> Neto
            </p>
            <p className={cn('text-2xl font-bold mt-1', (totalEntradas - totalSalidas) >= 0 ? 'text-gray-900' : 'text-red-700')}>
              {(totalEntradas - totalSalidas).toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {/* Tabla detallada */}
      {buscado && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          {rows.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              Sin movimientos en el período y filtros seleccionados
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
                  <th className="px-4 py-3 text-left">Fecha</th>
                  <th className="px-4 py-3 text-left hidden lg:table-cell">Almacén</th>
                  <th className="px-4 py-3 text-left">Insumo</th>
                  <th className="px-4 py-3 text-left hidden sm:table-cell">Categoría</th>
                  <th className="px-4 py-3 text-center">Tipo</th>
                  <th className="px-4 py-3 text-left hidden md:table-cell">Concepto</th>
                  <th className="px-4 py-3 text-right">Cantidad</th>
                  <th className="px-4 py-3 text-right hidden sm:table-cell">Costo unit.</th>
                  <th className="px-4 py-3 text-right hidden md:table-cell">Costo total</th>
                  <th className="px-4 py-3 text-left hidden xl:table-cell">Notas</th>
                  <th className="px-4 py-3 text-left hidden xl:table-cell">Registró</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((r, i) => (
                  <tr key={i} className="hover:bg-gray-50/80">
                    <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap text-xs">
                      {r.fecha ? format(new Date(r.fecha), 'd MMM yy', { locale: es }) : '—'}
                    </td>
                    <td className="px-4 py-2.5 hidden lg:table-cell text-gray-500 text-xs">{r.almacen}</td>
                    <td className="px-4 py-2.5 font-medium text-gray-900">{r.insumo}
                      <span className="text-xs text-gray-400 ml-1">({r.unidad})</span>
                    </td>
                    <td className="px-4 py-2.5 hidden sm:table-cell text-gray-400 text-xs">{r.categoria || '—'}</td>
                    <td className="px-4 py-2.5 text-center">
                      {r.tipo === 'entrada'
                        ? <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                            <ArrowDownCircle className="h-3 w-3" /> Entrada
                          </span>
                        : <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                            <ArrowUpCircle className="h-3 w-3" /> Salida
                          </span>
                      }
                    </td>
                    <td className="px-4 py-2.5 hidden md:table-cell text-gray-500 text-xs">{r.concepto}</td>
                    <td className={cn('px-4 py-2.5 text-right font-semibold',
                      r.tipo === 'entrada' ? 'text-green-700' : 'text-red-700')}>
                      {r.tipo === 'entrada' ? '+' : '-'}{parseFloat(r.cantidad).toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-right hidden sm:table-cell text-gray-500">
                      {r.costo_unitario ? `$${parseFloat(r.costo_unitario).toFixed(2)}` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right hidden md:table-cell text-gray-600 font-medium">
                      {r.costo_total ? `$${parseFloat(r.costo_total).toFixed(2)}` : '—'}
                    </td>
                    <td className="px-4 py-2.5 hidden xl:table-cell text-gray-400 text-xs truncate max-w-[140px]">{r.notas ?? '—'}</td>
                    <td className="px-4 py-2.5 hidden xl:table-cell text-gray-400 text-xs">{r.registrado_por ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
