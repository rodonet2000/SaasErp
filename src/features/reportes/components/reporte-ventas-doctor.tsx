'use client'

import { useState, useCallback, useEffect } from 'react'
import { Download, Loader2, FileSpreadsheet, BarChart3, TableProperties } from 'lucide-react'
import { getReporteVentasDoctor } from '@/actions/reporte-ventas-doctor'
import type { ReporteVentasData } from '@/actions/reporte-ventas-doctor'
import { formatCurrency } from '@/shared/lib/utils'
import { cn } from '@/shared/lib/utils'
import type { Sucursal } from '@/shared/types/database'
import { APP_LEGAL_NAME } from '@/shared/lib/constants'

interface Props {
  sucursales: Sucursal[]
  userRole: string
}

// Primer y último día del mes actual
const hoy = new Date()
const primerDia = new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10)
const ultimoDia = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).toISOString().slice(0, 10)

export function ReporteVentasDoctor({ sucursales, userRole }: Props) {
  const [fechaInicio, setFechaInicio] = useState(primerDia)
  const [fechaFin,    setFechaFin]    = useState(ultimoDia)
  const [sucursalId,  setSucursal]    = useState<string | undefined>(undefined)
  const [data,        setData]        = useState<ReporteVentasData | null>(null)
  const [loading,     setLoading]     = useState(false)
  const [view,        setView]        = useState<'detalle' | 'ranking'>('detalle')

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      setData(await getReporteVentasDoctor(fechaInicio, fechaFin, sucursalId))
    } catch { setData(null) }
    finally { setLoading(false) }
  }, [fechaInicio, fechaFin, sucursalId])

  useEffect(() => { fetchData() }, [fetchData])

  async function exportarExcel() {
    if (!data) return
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()

    // ── Hoja Detalle ────────────────────────────────────────────────────────
    const aoa: unknown[][] = []
    const titulo = `Reporte de Ventas del periodo ${data.fecha_inicio} al ${data.fecha_fin}`
    aoa.push([titulo])
    aoa.push([APP_LEGAL_NAME])
    aoa.push([data.sucursal_nombre])
    aoa.push([])
    aoa.push(['Cantidad', 'Concepto', 'Descto.', 'Importe'])

    for (const doc of data.doctores) {
      // Nombre del doctor como encabezado de grupo
      aoa.push(['', doc.doctor_nombre])
      for (const item of doc.items) {
        aoa.push([item.cantidad, item.concepto, item.descuento, item.importe])
      }
      aoa.push([
        `Cantidad: ${doc.total_cantidad.toFixed(2)}`,
        '',
        `Descto: ${doc.total_descuento.toFixed(2)}`,
        `Total: ${doc.total_importe.toFixed(2)}`,
      ])
      aoa.push([]) // separador
    }

    aoa.push([
      `Cantidad: ${data.grand_total_cantidad}`,
      'TOTALES GLOBALES:',
      `Descto: ${data.grand_total_descuento.toFixed(2)}`,
      `Total: ${data.grand_total_importe.toFixed(2)}`,
    ])

    const wsDetalle = XLSX.utils.aoa_to_sheet(aoa)
    wsDetalle['!cols'] = [{ wch: 12 }, { wch: 60 }, { wch: 12 }, { wch: 14 }]
    XLSX.utils.book_append_sheet(wb, wsDetalle, 'Detalle')

    // ── Hoja Ranking ────────────────────────────────────────────────────────
    const rankAoa: unknown[][] = [
      ['Ranking de Doctores por Servicios'],
      ['Doctor', 'Cantidad de Servicios', 'Total Importe'],
    ]
    for (const d of data.top_doctores) {
      rankAoa.push([d.doctor_nombre, d.total_cantidad, d.total_importe])
    }
    rankAoa.push(['TOTAL', data.grand_total_cantidad, data.grand_total_importe])
    const wsRank = XLSX.utils.aoa_to_sheet(rankAoa)
    wsRank['!cols'] = [{ wch: 40 }, { wch: 22 }, { wch: 16 }]
    XLSX.utils.book_append_sheet(wb, wsRank, 'Ranking')

    XLSX.writeFile(wb, `ventas-doctores-${data.fecha_inicio}-${data.fecha_fin}.xlsx`)
  }

  return (
    <div className="space-y-4">
      {/* ── Filtros ─────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Fecha inicio</label>
          <input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Fecha fin</label>
          <input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        </div>
        {sucursales.length > 1 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-500">Sucursal</label>
            <select value={sucursalId ?? ''} onChange={e => setSucursal(e.target.value || undefined)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
              <option value="">Todas</option>
              {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}

        {/* Toggle vista */}
        <div className="flex rounded-lg border border-gray-200 bg-gray-100 p-0.5">
          <button onClick={() => setView('detalle')}
            className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all',
              view === 'detalle' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500')}>
            <TableProperties className="h-3.5 w-3.5" /> Detalle
          </button>
          <button onClick={() => setView('ranking')}
            className={cn('flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all',
              view === 'ranking' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500')}>
            <BarChart3 className="h-3.5 w-3.5" /> Ranking
          </button>
        </div>

        <div className="ml-auto">
          <button onClick={exportarExcel} disabled={loading || !data}
            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40">
            <Download className="h-4 w-4" /> Exportar Excel
          </button>
        </div>
      </div>

      {/* ── Header del reporte ───────────────────────────────────────────── */}
      {data && !loading && (
        <div className="rounded-xl border border-brand-100 bg-brand-50 px-4 py-3">
          <p className="font-bold text-sm text-brand-800">
            Reporte de Ventas — {data.fecha_inicio} al {data.fecha_fin}
          </p>
          <p className="text-xs text-brand-600">
            {APP_LEGAL_NAME} · {data.sucursal_nombre} &nbsp;·&nbsp;
            {data.doctores.length} doctores &nbsp;·&nbsp;
            Cantidad global: <strong>{data.grand_total_cantidad}</strong> &nbsp;·&nbsp;
            Total: <strong>{formatCurrency(data.grand_total_importe)}</strong>
          </p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
        </div>
      ) : !data || data.doctores.length === 0 ? (
        <div className="py-16 text-center">
          <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm text-gray-500">Sin datos en el período seleccionado</p>
        </div>
      ) : view === 'detalle' ? (
        /* ── Vista Detalle ────────────────────────────────────────────── */
        <div className="space-y-3">
          {data.doctores.map((doc) => (
            <div key={doc.doctor_nombre} className="rounded-xl border border-gray-200 bg-white overflow-hidden">
              {/* Encabezado doctor */}
              <div className="bg-gray-50 border-b border-gray-200 px-4 py-2">
                <span className="font-bold text-sm text-gray-800">{doc.doctor_nombre}</span>
              </div>
              {/* Items */}
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-gray-400">
                    <th className="px-4 py-1.5 w-16">Cant.</th>
                    <th className="px-4 py-1.5">Concepto</th>
                    <th className="px-4 py-1.5 text-right w-24">Descto.</th>
                    <th className="px-4 py-1.5 text-right w-24">Importe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {doc.items.map((item, i) => (
                    <tr key={i} className={cn('hover:bg-gray-50/50', item.importe === 0 && 'text-gray-300')}>
                      <td className="px-4 py-1.5 tabular-nums">{item.cantidad}</td>
                      <td className="px-4 py-1.5 text-gray-700">{item.concepto}</td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-orange-600">
                        {item.descuento > 0 ? item.descuento.toFixed(2) : '—'}
                      </td>
                      <td className="px-4 py-1.5 text-right tabular-nums text-gray-800 font-medium">
                        {item.importe > 0 ? formatCurrency(item.importe) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {/* Subtotal doctor */}
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50 text-xs font-semibold">
                    <td className="px-4 py-1.5 text-gray-700">Cantidad: {doc.total_cantidad.toFixed(2)}</td>
                    <td className="px-4 py-1.5" />
                    <td className="px-4 py-1.5 text-right tabular-nums text-orange-700">
                      {doc.total_descuento > 0 ? `Descto: ${doc.total_descuento.toFixed(2)}` : 'Descto: 0.00'}
                    </td>
                    <td className="px-4 py-1.5 text-right tabular-nums text-brand-700">
                      Total: {formatCurrency(doc.total_importe)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}

          {/* Totales globales */}
          <div className="rounded-xl border-2 border-brand-200 bg-brand-50 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-4 text-sm font-bold text-brand-800">
              <span>Cantidad total: {data.grand_total_cantidad}</span>
              <span>TOTALES GLOBALES</span>
              <span>Descto: {data.grand_total_descuento.toFixed(2)}</span>
              <span className="text-lg">{formatCurrency(data.grand_total_importe)}</span>
            </div>
          </div>
        </div>
      ) : (
        /* ── Vista Ranking ───────────────────────────────────────────── */
        <div className="rounded-xl border border-gray-200 bg-white overflow-hidden">
          <div className="flex items-center gap-2 border-b border-gray-100 bg-gray-50 px-4 py-3">
            <BarChart3 className="h-4 w-4 text-brand-500" />
            <span className="text-sm font-semibold text-gray-700">Ranking de doctores del período</span>
          </div>
          <div className="p-4 space-y-2">
            {(() => {
              const maxQty = data.top_doctores[0]?.total_cantidad ?? 1
              return data.top_doctores.map((doc, idx) => (
                <div key={doc.doctor_nombre} className="flex items-center gap-3 text-sm">
                  <span className="w-6 shrink-0 text-right text-xs text-gray-400 tabular-nums">{idx + 1}</span>
                  <span className="w-52 shrink-0 truncate text-gray-800 font-medium text-xs">{doc.doctor_nombre}</span>
                  <div className="flex-1 h-5 bg-gray-100 rounded overflow-hidden">
                    <div
                      className="h-full bg-brand-400 rounded"
                      style={{ width: `${(doc.total_cantidad / maxQty) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 shrink-0 text-right tabular-nums text-xs font-semibold text-gray-700">
                    {doc.total_cantidad}
                  </span>
                  <span className="w-24 shrink-0 text-right tabular-nums text-xs text-gray-500">
                    {formatCurrency(doc.total_importe)}
                  </span>
                </div>
              ))
            })()}
          </div>
          {/* Fila TOTAL — reconcilia con la sección de detalle */}
          <div className="flex items-center gap-3 border-t-2 border-gray-300 bg-gray-50 px-4 py-2.5 text-sm">
            <span className="w-6 shrink-0" />
            <span className="w-52 shrink-0 text-gray-900 font-bold text-xs">TOTAL</span>
            <div className="flex-1" />
            <span className="w-8 shrink-0 text-right tabular-nums text-xs font-bold text-gray-900">
              {data.grand_total_cantidad}
            </span>
            <span className="w-24 shrink-0 text-right tabular-nums text-xs font-bold text-gray-900">
              {formatCurrency(data.grand_total_importe)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
