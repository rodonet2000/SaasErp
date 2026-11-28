'use client'

import { useState, useTransition } from 'react'
import { Search, ChevronDown, BarChart3 } from 'lucide-react'
import { getKardex } from '@/actions/inventario'
import { cn } from '@/shared/lib/utils'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Insumo, Sucursal } from '@/shared/types/database'

interface KardexRow {
  fecha: string; concepto: string; tipo: string
  cantidad: number; costo_unitario: number | null; costo_total: number | null
  notas: string | null; registrado_por_nombre: string | null; saldo_acumulado: number
}

interface Props { insumos: Insumo[]; sucursales: Sucursal[] }

export function KardexView({ insumos, sucursales }: Props) {
  const [insumoId, setInsumoId]   = useState('')
  const [sucursalId, setSucursalId] = useState('')
  const [desde, setDesde]         = useState('')
  const [hasta, setHasta]         = useState('')
  const [rows, setRows]           = useState<KardexRow[]>([])
  const [buscado, setBuscado]     = useState(false)
  const [isPending, start]        = useTransition()

  function handleBuscar() {
    start(async () => {
      const data = await getKardex(insumoId, sucursalId, desde || undefined, hasta || undefined)
      setRows(data as KardexRow[])
      setBuscado(true)
    })
  }

  const insumoSel = insumos.find(i => i.id === insumoId)
  const sucursalSel = sucursales.find(s => s.id === sucursalId)

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-xs font-medium text-gray-600 mb-1">Insumo *</label>
            <select value={insumoId} onChange={e => setInsumoId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Seleccionar insumo...</option>
              {insumos.map(i => <option key={i.id} value={i.id}>{i.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Almacén *</label>
            <select value={sucursalId} onChange={e => setSucursalId(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Seleccionar almacén...</option>
              {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐' : ''}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Desde</label>
            <input type="date" value={desde} onChange={e => setDesde(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Hasta</label>
            <input type="date" value={hasta} onChange={e => setHasta(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button onClick={handleBuscar} disabled={!insumoId || !sucursalId || isPending}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
            <Search className="h-4 w-4" />
            {isPending ? 'Consultando...' : 'Consultar kardex'}
          </button>
        </div>
      </div>

      {/* Encabezado del kardex */}
      {buscado && (
        <div>
          {insumoSel && sucursalSel && (
            <div className="flex items-center gap-3 mb-3">
              <BarChart3 className="h-5 w-5 text-brand-500" />
              <div>
                <p className="font-semibold text-gray-900">{insumoSel.nombre}</p>
                <p className="text-xs text-gray-500">{sucursalSel.nombre} · {insumoSel.unidad_medida}</p>
              </div>
              {rows.length > 0 && (
                <div className="ml-auto text-right">
                  <p className="text-xs text-gray-500">Saldo actual</p>
                  <p className="text-2xl font-bold text-brand-600">
                    {Number(rows[rows.length - 1]?.saldo_acumulado ?? 0).toFixed(2)}
                  </p>
                </div>
              )}
            </div>
          )}

          {rows.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200 text-gray-400">
              Sin movimientos en el período seleccionado
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
                    <th className="px-4 py-3 text-left">Fecha</th>
                    <th className="px-4 py-3 text-left">Concepto</th>
                    <th className="px-4 py-3 text-right text-green-600">Entrada</th>
                    <th className="px-4 py-3 text-right text-red-600">Salida</th>
                    <th className="px-4 py-3 text-right">Saldo</th>
                    <th className="px-4 py-3 text-right hidden sm:table-cell">Costo total</th>
                    <th className="px-4 py-3 text-left hidden lg:table-cell">Notas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {rows.map((r, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                        {format(new Date(r.fecha), 'd MMM yy', { locale: es })}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full',
                          r.tipo === 'entrada' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700')}>
                          {r.concepto.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-green-600">
                        {r.tipo === 'entrada' ? Number(r.cantidad).toFixed(2) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-red-600">
                        {r.tipo === 'salida' ? Number(r.cantidad).toFixed(2) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-gray-900">
                        {Number(r.saldo_acumulado).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right hidden sm:table-cell text-gray-500">
                        {r.costo_total ? `$${Number(r.costo_total).toFixed(2)}` : '—'}
                      </td>
                      <td className="px-4 py-3 hidden lg:table-cell text-gray-400 text-xs">{r.notas ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
