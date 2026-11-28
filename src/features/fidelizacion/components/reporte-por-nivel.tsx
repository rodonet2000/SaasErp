'use client'

import { useState, useEffect, useCallback } from 'react'
import { Download, Loader2, FileSpreadsheet } from 'lucide-react'
import { getReportePorNivel, getNivelesConfig } from '@/actions/reportes-fidelizacion'
import type { DoctorReporteNivel, NivelConfig } from '@/actions/reportes-fidelizacion'
import { formatCurrency } from '@/shared/lib/utils'
import { cn } from '@/shared/lib/utils'

const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']
const AÑO_ACTUAL = new Date().getFullYear()

export function ReportePorNivel() {
  const [anio, setAnio]       = useState(AÑO_ACTUAL)
  const [nivelNombre, setNivel] = useState('platino')
  const [niveles, setNiveles] = useState<NivelConfig[]>([])
  const [doctores, setDoctores] = useState<DoctorReporteNivel[]>([])
  const [nivelInfo, setNivelInfo] = useState<NivelConfig | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => { getNivelesConfig().then(setNiveles) }, [])

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const { nivel, doctores: docs } = await getReportePorNivel(anio, nivelNombre)
      setNivelInfo(nivel)
      setDoctores(docs)
    } finally { setLoading(false) }
  }, [anio, nivelNombre])

  useEffect(() => { fetchData() }, [fetchData])

  async function exportarExcel() {
    const XLSX = await import('xlsx')
    const nivelLabel = nivelInfo?.label ?? nivelNombre
    const rango = nivelInfo
      ? `$${nivelInfo.ingreso_minimo.toLocaleString()} – ${nivelInfo.ingreso_maximo ? '$' + nivelInfo.ingreso_maximo.toLocaleString() : 'sin límite'}`
      : ''

    // Cabecera
    const aoa: unknown[][] = [
      [`Registro de Actividad Año: ${anio}`],
      [`NIVEL: ${nivelLabel} (${rango} mensuales)`],
      [],
      ['', 'Doctor', ...MESES.flatMap(m => [m + ' - Pac.', m + ' - Importe']), 'Total Pac.', 'Total Importe'],
    ]

    doctores.forEach((d, i) => {
      aoa.push([
        i + 1,
        d.doctor_nombre,
        ...d.meses.flatMap(m => [m.pacientes, m.importe]),
        d.total_pacientes,
        d.total_importe,
      ])
    })

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 4 }, { wch: 36 }, ...Array(26).fill({ wch: 12 })]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Por Nivel')
    XLSX.writeFile(wb, `fidelizacion-${nivelNombre}-${anio}.xlsx`)
  }

  const añosDisponibles = Array.from({ length: 5 }, (_, i) => AÑO_ACTUAL - i)

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Año</label>
          <select value={anio} onChange={e => setAnio(Number(e.target.value))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
            {añosDisponibles.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-500">Nivel</label>
          <div className="flex gap-1">
            {niveles.map(n => (
              <button key={n.nombre} onClick={() => setNivel(n.nombre)}
                className={cn(
                  'rounded-lg px-3 py-2 text-sm font-medium transition-all border',
                  nivelNombre === n.nombre
                    ? n.color_badge + ' shadow-sm'
                    : 'border-gray-200 bg-white text-gray-500 hover:border-gray-300'
                )}>
                {n.icono} {n.label}
              </button>
            ))}
          </div>
        </div>
        <div className="ml-auto">
          <button onClick={exportarExcel} disabled={loading || doctores.length === 0}
            className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-40">
            <Download className="h-4 w-4" /> Exportar Excel
          </button>
        </div>
      </div>

      {/* Encabezado del nivel */}
      {nivelInfo && (
        <div className={cn('rounded-xl border px-4 py-3 flex items-center gap-3', nivelInfo.color_badge)}>
          <span className="text-2xl">{nivelInfo.icono}</span>
          <div>
            <p className="font-bold text-lg">Nivel {nivelInfo.label} — {anio}</p>
            <p className="text-sm opacity-80">
              Rango: {formatCurrency(nivelInfo.ingreso_minimo)} – {nivelInfo.ingreso_maximo ? formatCurrency(nivelInfo.ingreso_maximo) : 'sin límite'} por mes (promedio anual)
              &nbsp;·&nbsp; <strong>{doctores.length} doctores</strong>
            </p>
          </div>
        </div>
      )}

      {/* Tabla */}
      <div className="overflow-auto rounded-xl border border-gray-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
          </div>
        ) : doctores.length === 0 ? (
          <div className="py-16 text-center">
            <FileSpreadsheet className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm text-gray-500">Sin doctores en este nivel para {anio}</p>
          </div>
        ) : (
          <table className="w-full text-xs whitespace-nowrap">
            <thead>
              {/* Fila de meses */}
              <tr className="border-b border-gray-200 bg-gray-50 text-center">
                <th className="px-3 py-2 text-left font-semibold text-gray-600 sticky left-0 bg-gray-50 z-10 min-w-[220px]">Doctor</th>
                {MESES.map(m => (
                  <th key={m} colSpan={2} className="px-1 py-2 font-semibold text-gray-600 border-l border-gray-100">{m}</th>
                ))}
                <th colSpan={2} className="px-2 py-2 font-bold text-gray-700 border-l-2 border-gray-300">TOTALES</th>
              </tr>
              {/* Fila subencabezados */}
              <tr className="border-b border-gray-200 bg-gray-50/70 text-center">
                <th className="px-3 py-1 sticky left-0 bg-gray-50/70 z-10" />
                {MESES.map(m => (
                  <>
                    <th key={m+'-p'} className="px-1 py-1 font-medium text-gray-500 border-l border-gray-100">Pac.</th>
                    <th key={m+'-i'} className="px-1 py-1 font-medium text-gray-500">Importe</th>
                  </>
                ))}
                <th className="px-2 py-1 font-semibold text-gray-600 border-l-2 border-gray-300">Pac.</th>
                <th className="px-2 py-1 font-semibold text-gray-600">Importe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {doctores.map((doc, idx) => (
                <tr key={doc.doctor_id} className={cn('hover:bg-brand-50/30', idx % 2 === 1 && 'bg-gray-50/30')}>
                  <td className="px-3 py-2 font-medium text-gray-800 sticky left-0 bg-white z-10 border-r border-gray-100">
                    <span className="text-gray-400 mr-2 tabular-nums">{idx + 1}.</span>
                    {doc.doctor_nombre}
                  </td>
                  {doc.meses.map(m => (
                    <>
                      <td key={`${doc.doctor_id}-p${m.mes}`}
                        className={cn('px-1 py-2 tabular-nums text-center border-l border-gray-100',
                          m.pacientes > 0 ? 'text-gray-700' : 'text-gray-300')}>
                        {m.pacientes || '—'}
                      </td>
                      <td key={`${doc.doctor_id}-i${m.mes}`}
                        className={cn('px-1 py-2 tabular-nums text-right',
                          m.importe > 0 ? 'text-gray-700' : 'text-gray-300')}>
                        {m.importe > 0 ? formatCurrency(m.importe) : '—'}
                      </td>
                    </>
                  ))}
                  <td className="px-2 py-2 tabular-nums text-center font-semibold text-gray-800 border-l-2 border-gray-300">
                    {doc.total_pacientes}
                  </td>
                  <td className="px-2 py-2 tabular-nums text-right font-semibold text-brand-700">
                    {formatCurrency(doc.total_importe)}
                  </td>
                </tr>
              ))}
            </tbody>
            {/* Totales generales */}
            <tfoot>
              <tr className="border-t-2 border-gray-300 bg-gray-50 font-bold">
                <td className="px-3 py-2 text-gray-900 sticky left-0 bg-gray-50 z-10">TOTALES</td>
                {Array.from({ length: 12 }, (_, i) => {
                  const totalPac = doctores.reduce((s, d) => s + (d.meses[i]?.pacientes ?? 0), 0)
                  const totalImp = doctores.reduce((s, d) => s + (d.meses[i]?.importe ?? 0), 0)
                  return (
                    <>
                      <td key={`tot-p${i}`} className="px-1 py-2 tabular-nums text-center border-l border-gray-200 text-gray-700">
                        {totalPac || '—'}
                      </td>
                      <td key={`tot-i${i}`} className="px-1 py-2 tabular-nums text-right text-gray-700">
                        {totalImp > 0 ? formatCurrency(totalImp) : '—'}
                      </td>
                    </>
                  )
                })}
                <td className="px-2 py-2 tabular-nums text-center text-gray-900 border-l-2 border-gray-300">
                  {doctores.reduce((s, d) => s + d.total_pacientes, 0)}
                </td>
                <td className="px-2 py-2 tabular-nums text-right text-brand-700">
                  {formatCurrency(doctores.reduce((s, d) => s + d.total_importe, 0))}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  )
}
