'use client'

import { useCallback, useState } from 'react'
import { Building2, CalendarRange, FileBarChart, FileSpreadsheet, Loader2, Printer } from 'lucide-react'
import { formatCurrency } from '@/shared/lib/utils'
import { APP_NAME, APP_LEGAL_NAME, APP_TAGLINE, APP_LOGO } from '@/shared/lib/constants'

interface SucursalOption {
  id: string
  nombre: string
}

interface DiaRow {
  dia: string
  total: number
  pacientes: number
  tomo: number
  escaneo: number
  guia: number
  modelo_3d: number
}

interface TotalesDiaProps {
  sucursales: SucursalOption[]
}

const MESES_ABREV = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function fmtFechaCorta(y: number, m: number, d: number) {
  return `${pad2(d)}-${MESES_ABREV[m - 1]}`
}

function fmt(n: number) {
  return formatCurrency(n)
}

const mesActual = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Monterrey' }).slice(0, 7)

export function TotalesDia({ sucursales }: TotalesDiaProps) {
  const [mes, setMes] = useState(mesActual)
  const [sucursalId, setSucursalId] = useState('')
  const [dias, setDias] = useState<DiaRow[]>([])
  const [loading, setLoading] = useState(false)
  const [fetched, setFetched] = useState(false)

  const sucNombre = sucursalId
    ? (sucursales.find(s => s.id === sucursalId)?.nombre ?? '')
    : 'Todas las sucursales'

  const fetchReporte = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ mes })
      if (sucursalId) params.set('sucursal_id', sucursalId)
      const res = await fetch(`/api/reportes/totales-dia?${params}`)
      const data = await res.json()
      setDias(Array.isArray(data) ? data : [])
      setFetched(true)
    } finally {
      setLoading(false)
    }
  }, [mes, sucursalId])

  // Mapa día ('YYYY-MM-DD') -> fila de datos
  const diasMap = new Map(dias.map(d => [d.dia, d]))

  const [anioStr, mesStr] = mes.split('-')
  const anio = Number(anioStr)
  const mesNum = Number(mesStr)
  const diasEnMes = new Date(anio, mesNum, 0).getDate()

  const filas = Array.from({ length: diasEnMes }, (_, i) => {
    const d = i + 1
    const iso = `${anioStr}-${mesStr}-${pad2(d)}`
    const esDomingo = new Date(anio, mesNum - 1, d, 12).getDay() === 0
    const data = diasMap.get(iso)
    return {
      iso,
      dia: d,
      esDomingo,
      total: data?.total ?? 0,
      pacientes: data?.pacientes ?? 0,
      tomo: data?.tomo ?? 0,
      escaneo: data?.escaneo ?? 0,
      guia: data?.guia ?? 0,
      modelo_3d: data?.modelo_3d ?? 0,
    }
  }).filter(f => !f.esDomingo)

  const totalMes = {
    total: filas.reduce((s, f) => s + f.total, 0),
    pacientes: filas.reduce((s, f) => s + f.pacientes, 0),
    tomo: filas.reduce((s, f) => s + f.tomo, 0),
    escaneo: filas.reduce((s, f) => s + f.escaneo, 0),
    guia: filas.reduce((s, f) => s + f.guia, 0),
    modelo_3d: filas.reduce((s, f) => s + f.modelo_3d, 0),
  }

  async function exportarExcel() {
    const XLSX = await import('xlsx')
    const encabezado = ['Fecha', 'Total', 'Pacientes', 'Tomos', 'Escaneo', 'Modelos', 'Guía']
    const cuerpo = filas.map(f =>
      [fmtFechaCorta(anio, mesNum, f.dia), f.total, f.pacientes, f.tomo, f.escaneo, f.modelo_3d, f.guia]
    )
    const totales = ['TOTAL', totalMes.total, totalMes.pacientes, totalMes.tomo, totalMes.escaneo, totalMes.modelo_3d, totalMes.guia]
    const ws = XLSX.utils.aoa_to_sheet([
      [`${APP_LEGAL_NAME} — ${sucNombre}`],
      [`Totales por Día — ${mes}`],
      [],
      encabezado,
      ...cuerpo,
      totales,
    ])
    ws['!cols'] = [{ wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 8 }]
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Totales por Día')
    XLSX.writeFile(wb, `Totales-Dia-${sucNombre.replace(/\s+/g, '-')}-${mes}.xlsx`)
  }

  return (
    <div className="space-y-4">
      {/* Print styles — carta vertical */}
      <style>{`
        @page { size: letter portrait; margin: 10mm; }
        @media print {
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .no-print { display: none !important; }
          body { font-size: 9pt; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
        }
      `}</style>

      {/* ── Filtros ── */}
      <div className="no-print flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-4 w-4 text-gray-500" />
          <div>
            <label className="block text-xs text-gray-500 mb-0.5">Mes</label>
            <input
              type="month"
              value={mes}
              onChange={e => setMes(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-gray-500" />
          <div>
            <label className="block text-xs text-gray-500 mb-0.5">Sucursal</label>
            <select
              value={sucursalId}
              onChange={e => setSucursalId(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map(s => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-2 ml-auto">
          <button
            onClick={fetchReporte}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart className="h-4 w-4" />}
            Generar
          </button>
          {fetched && (
            <>
              <button
                onClick={exportarExcel}
                className="flex items-center gap-2 rounded-lg border border-green-600 px-4 py-2 text-sm font-medium text-green-700 hover:bg-green-50"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Excel
              </button>
              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Printer className="h-4 w-4" />
                Imprimir
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Estado vacío ── */}
      {!fetched && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <FileBarChart className="h-12 w-12 mb-3 opacity-40" />
          <p className="text-sm">Selecciona el mes y presiona &ldquo;Generar&rdquo;</p>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
        </div>
      )}

      {/* ── Reporte ── */}
      {fetched && !loading && (
        <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
          {/* Encabezado del reporte */}
          <div className="border-b border-gray-200 bg-gray-50 p-6 text-center">
            <div className="flex items-center justify-center gap-4 mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={APP_LOGO} alt={APP_NAME} className="h-14 w-auto object-contain" />
              <div className="text-left">
                {APP_TAGLINE && <p className="text-xs text-gray-500">{APP_TAGLINE}</p>}
                <p className="text-lg font-bold text-gray-900">{APP_LEGAL_NAME}</p>
                <p className="text-base font-semibold text-gray-700">{sucNombre}</p>
              </div>
            </div>
            <div className="inline-block rounded bg-brand-500 px-4 py-1.5 mt-1">
              <p className="text-sm font-semibold text-white">
                Totales por Día — {mes}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b-2 border-gray-300 bg-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                  <th className="px-3 py-2 text-left w-24">Fecha</th>
                  <th className="px-3 py-2 text-right w-28">Total</th>
                  <th className="px-3 py-2 text-right w-24">Pacientes</th>
                  <th className="px-3 py-2 text-right w-20">Tomos</th>
                  <th className="px-3 py-2 text-right w-24">Escaneo</th>
                  <th className="px-3 py-2 text-right w-24">Modelos</th>
                  <th className="px-3 py-2 text-right w-20">Guía</th>
                </tr>
              </thead>
              <tbody>
                {filas.map(f => (
                  <tr key={f.iso} className="border-b border-gray-100 bg-white hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-700 whitespace-nowrap">
                      {fmtFechaCorta(anio, mesNum, f.dia)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-gray-900">{fmt(f.total)}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{f.pacientes || 0}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{f.tomo || 0}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{f.escaneo || 0}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{f.modelo_3d || 0}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{f.guia || 0}</td>
                  </tr>
                ))}
                <tr className="border-t-4 border-gray-500 bg-gray-200">
                  <td className="px-3 py-3 text-left text-sm font-bold text-gray-800 uppercase tracking-wide">
                    TOTAL
                  </td>
                  <td className="px-3 py-3 text-right text-base font-extrabold text-gray-900">{fmt(totalMes.total)}</td>
                  <td className="px-3 py-3 text-right text-sm font-bold text-gray-800">{totalMes.pacientes}</td>
                  <td className="px-3 py-3 text-right text-sm font-bold text-gray-800">{totalMes.tomo}</td>
                  <td className="px-3 py-3 text-right text-sm font-bold text-gray-800">{totalMes.escaneo}</td>
                  <td className="px-3 py-3 text-right text-sm font-bold text-gray-800">{totalMes.modelo_3d}</td>
                  <td className="px-3 py-3 text-right text-sm font-bold text-gray-800">{totalMes.guia}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
