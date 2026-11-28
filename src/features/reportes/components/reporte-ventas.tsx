'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { Calendar, Building2, Printer, Loader2, FileBarChart, FileDown, ChevronDown, Tag } from 'lucide-react'
import { formatCurrency } from '@/shared/lib/utils'
import { METODOS_PAGO, APP_NAME, APP_LEGAL_NAME, APP_TAGLINE, APP_LOGO } from '@/shared/lib/constants'
import type { Sucursal } from '@/shared/types/database'

interface FacturaRow {
  id: string; serie: string; folio: number; uuid_fiscal: string
  receptor_rfc: string; receptor_nombre: string
  subtotal: number; total_impuestos: number; total: number
  forma_pago: string; forma_pago_label: string; fecha: string
}
interface FacturaGlobalRow extends FacturaRow {
  num_ordenes: number; total_ordenes: number
}
interface GastoRow { concepto: string; monto: number; categoria: string }
interface FacturasData {
  individuales: FacturaRow[]
  globales:     FacturaGlobalRow[]
  gastos:       GastoRow[]
}

interface OrdenItem {
  codigo:   string
  concepto: string
  cantidad: number
  descuento: number
  importe:   number
}

interface OrdenRow {
  id:               string
  fecha:            string
  folio_ticket:     string | null
  metodo_pago:      string
  orden_descuento:  number
  total:            number
  paciente_nombre:  string
  doctor_nombre:    string
  sucursal_nombre:  string | null
  factura_serie:    string | null
  factura_folio:    number | null
  items:            OrdenItem[]
}

interface ReporteVentasProps {
  sucursales:         Sucursal[]
  defaultSucursalId?: string
  sucursalNombre?:    string
  isDireccion?:       boolean
}

function getMetodoLabel(value: string) {
  const found = METODOS_PAGO.find(m => m.value === value)
  return found ? found.label.toUpperCase() : value.toUpperCase()
}

function fmt(n: number | string) {
  return formatCurrency(Number(n))
}

function fmtFecha(iso: string) {
  // Tomar sólo la parte de fecha (YYYY-MM-DD) y construir con hora local (noon)
  // para evitar que la medianoche UTC se desfase al día anterior en Monterrey
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' })
    .format(new Date(y, m - 1, d, 12, 0, 0))
}

function parseSerie(folio: string | null | undefined): string {
  if (!folio) return ''
  const m = folio.match(/^([A-Z]+)/)
  return m ? m[1] : ''
}

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Monterrey' })

// ── Multi-select con checkboxes ───────────────────────────────────────────────
function MultiSelect({
  label, options, selected, onChange,
}: {
  label: string
  options: string[]
  selected: Set<string>
  onChange: (next: Set<string>) => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  const allSelected = selected.size === 0
  const btnLabel = allSelected
    ? `Todas (${options.length})`
    : [...selected].sort().join(', ')

  function toggle(v: string) {
    const next = new Set(selected)
    if (next.has(v)) next.delete(v); else next.add(v)
    onChange(next)
  }

  return (
    <div ref={ref} className="relative">
      <div className="block text-xs text-gray-500 mb-0.5">{label}</div>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm bg-white hover:bg-gray-50 min-w-[140px] ${
          allSelected ? 'border-gray-300 text-gray-700' : 'border-brand-500 text-brand-700 font-medium'
        }`}
      >
        <Tag className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        <span className="flex-1 text-left truncate max-w-[160px]">{btnLabel}</span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute top-full mt-1 z-40 w-56 rounded-lg border border-gray-200 bg-white shadow-xl">
          <div
            className="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer hover:bg-gray-50 border-b border-gray-100"
            onClick={() => { onChange(new Set()); setOpen(false) }}
          >
            <input type="checkbox" readOnly checked={allSelected} className="rounded accent-brand-500" />
            <span className="text-sm font-semibold text-gray-700">Todas las series</span>
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {options.map(opt => (
              <div
                key={opt}
                className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-gray-50"
                onClick={() => toggle(opt)}
              >
                <input type="checkbox" readOnly checked={selected.has(opt)} className="rounded accent-brand-500" />
                <span className="text-sm text-gray-700 font-mono">{opt}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function ReporteVentas({ sucursales, defaultSucursalId, sucursalNombre, isDireccion }: ReporteVentasProps) {
  const [fechaInicio, setFechaInicio] = useState(today)
  const [fechaFin,    setFechaFin]    = useState(today)
  const [sucursalId,  setSucursalId]  = useState(isDireccion ? '' : (defaultSucursalId ?? sucursales[0]?.id ?? ''))
  const [ordenes, setOrdenes]         = useState<OrdenRow[]>([])
  const [facturas, setFacturas]       = useState<FacturasData | null>(null)
  const [loading, setLoading]         = useState(false)
  const [fetched, setFetched]         = useState(false)

  // Filtros de series (se calculan tras cargar los datos)
  const [selSeriesTicket,  setSelSeriesTicket]  = useState<Set<string>>(new Set())
  const [selSeriesFactura, setSelSeriesFactura] = useState<Set<string>>(new Set())

  const sucNombre = sucursalId
    ? (sucursales.find(s => s.id === sucursalId)?.nombre ?? sucursalNombre ?? '')
    : 'Todas las sucursales'

  const fetchReporte = useCallback(async () => {
    setLoading(true)
    setSelSeriesTicket(new Set())
    setSelSeriesFactura(new Set())
    try {
      const params = new URLSearchParams({ fecha_inicio: fechaInicio, fecha_fin: fechaFin })
      if (sucursalId) params.set('sucursal_id', sucursalId)
      const [ventasRes, facturasRes] = await Promise.all([
        fetch(`/api/reportes/ventas?${params}`),
        fetch(`/api/reportes/facturas?${params}`),
      ])
      const [ventasData, facturasData] = await Promise.all([
        ventasRes.json(), facturasRes.json(),
      ])
      setOrdenes(Array.isArray(ventasData) ? ventasData : [])
      setFacturas(facturasData ?? null)
      setFetched(true)
    } finally {
      setLoading(false)
    }
  }, [sucursalId, fechaInicio, fechaFin])

  // Series disponibles para los selectores
  const seriesTicketDisp = [...new Set(ordenes.map(o => parseSerie(o.folio_ticket)))]
    .filter(s => s !== '').sort((a, b) => a.localeCompare(b))
  const seriesFacturaDisp = [...new Set(ordenes.filter(o => o.factura_serie).map(o => o.factura_serie as string))].sort()

  // Nivel 1: solo series con folio real, filtradas por selección
  const seriesTicket = seriesTicketDisp.filter(s =>
    selSeriesTicket.size === 0 || selSeriesTicket.has(s)
  )

  const agrupacion = seriesTicket.map(serie => {
    const ords = ordenes
      .filter(o => parseSerie(o.folio_ticket) === serie)
      .sort((a, b) => (a.folio_ticket ?? '').localeCompare(b.folio_ticket ?? ''))
    const metodos = METODOS_PAGO.map(m => {
      const mo = ords.filter(o => o.metodo_pago === m.value)
      return {
        metodo:    m.value,
        label:     m.label.toUpperCase(),
        count:     mo.length,
        total:     mo.reduce((s, o) => s + Number(o.total), 0),
        descuento: mo.reduce((s, o) => s + Number(o.orden_descuento), 0),
      }
    }).filter(g => g.count > 0)
    return {
      serie,
      label:    `SERIE ${serie}`,
      ordenes:  ords,
      metodos,
      total:    ords.reduce((s, o) => s + Number(o.total), 0),
      descuento:ords.reduce((s, o) => s + Number(o.orden_descuento), 0),
    }
  })

  // Defensa: órdenes sin serie detectable en el folio (no deben desaparecer de los subtotales)
  if (selSeriesTicket.size === 0) {
    const ordsSinSerie = ordenes
      .filter(o => parseSerie(o.folio_ticket) === '')
      .sort((a, b) => (a.folio_ticket ?? '').localeCompare(b.folio_ticket ?? ''))
    if (ordsSinSerie.length > 0) {
      const metodosSinSerie = METODOS_PAGO.map(m => {
        const mo = ordsSinSerie.filter(o => o.metodo_pago === m.value)
        return {
          metodo:    m.value,
          label:     m.label.toUpperCase(),
          count:     mo.length,
          total:     mo.reduce((s, o) => s + Number(o.total), 0),
          descuento: mo.reduce((s, o) => s + Number(o.orden_descuento), 0),
        }
      }).filter(g => g.count > 0)
      agrupacion.push({
        serie:    '',
        label:    'SIN SERIE',
        ordenes:  ordsSinSerie,
        metodos:  metodosSinSerie,
        total:    ordsSinSerie.reduce((s, o) => s + Number(o.total), 0),
        descuento:ordsSinSerie.reduce((s, o) => s + Number(o.orden_descuento), 0),
      })
    }
  }

  // Resumen por serie de facturación — filtrado por selección
  const resumenFactura = [
    ...seriesFacturaDisp
      .filter(fs => selSeriesFactura.size === 0 || selSeriesFactura.has(fs))
      .map(fs => ({
        label: `Serie ${fs}`,
        count: ordenes.filter(o => o.factura_serie === fs).length,
        total: ordenes.filter(o => o.factura_serie === fs).reduce((s, o) => s + Number(o.total), 0),
      })),
    ...(selSeriesFactura.size === 0 ? [{
      label: 'Sin Factura',
      count: ordenes.filter(o => !o.factura_serie).length,
      total: ordenes.filter(o => !o.factura_serie).reduce((s, o) => s + Number(o.total), 0),
    }] : []),
  ].filter(r => r.count > 0)

  // Totales del conjunto filtrado
  const ordenesVistas  = agrupacion.flatMap(a => a.ordenes)
  const totalDescuento = ordenesVistas.reduce((s, o) => s + Number(o.orden_descuento), 0)
  const totalGeneral   = ordenesVistas.reduce((s, o) => s + Number(o.total), 0)

  // Detalle unificado de facturas electrónicas (individuales + globales)
  type FacturaUnif = {
    id: string; serie: string; folio: number; tipo: 'Individual' | 'Global'
    receptor_nombre: string; receptor_rfc: string; forma_pago_label: string; fecha: string
    subtotal: number; total_impuestos: number; total: number; num_ordenes?: number
  }
  const facturasUnificadas: FacturaUnif[] = facturas
    ? [
        ...facturas.individuales.map(f => ({ ...f, tipo: 'Individual' as const, num_ordenes: 1 })),
        ...facturas.globales.map(f => ({ ...f, tipo: 'Global' as const })),
      ].sort((a, b) => a.serie.localeCompare(b.serie) || a.folio - b.folio)
    : []
  const seriesFacturasUnif = [...new Set(facturasUnificadas.map(f => f.serie))].sort()
  const totalFacturasF = facturasUnificadas.reduce((s, f) => s + f.total, 0)
  const baseFacturasF  = facturasUnificadas.reduce((s, f) => s + f.subtotal, 0)
  const ivaFacturasF   = facturasUnificadas.reduce((s, f) => s + f.total_impuestos, 0)

  let globalCounter = 0

  function exportarPDF() {
    const popup = window.open('', '_blank', 'width=920,height=700,scrollbars=1,menubar=0,toolbar=0')
    if (!popup) { window.print(); return }

    const fmtM = (n: number) => n.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })
    const showSuc = !sucursalId

    let pdfCounter = 0
    const cols = showSuc ? 9 : 8

    const rowsHtml = agrupacion.map(({ label: serieLabel, ordenes: ordserie, metodos, total: serieTotal, descuento: serieDesc }) => {
      const filasOrdenes = ordserie.map(orden => {
        pdfCounter++
        const factLabel  = orden.factura_serie && orden.factura_folio != null
          ? `${orden.factura_serie}-${orden.factura_folio}` : '—'
        const factColor  = factLabel !== '—' ? '#15803d' : '#bbb'
        const factWeight = factLabel !== '—' ? '600' : 'normal'
        const items = orden.items.map(item => `
          <tr class="item-row">
            <td></td>
            <td colspan="${showSuc ? 6 : 5}" style="font-size:7pt;color:#555;font-style:italic;padding-left:16px">${item.concepto}</td>
            <td style="text-align:right;font-size:7pt;color:#777">${Number(item.descuento) > 0 ? fmtM(Number(item.descuento)) : '—'}</td>
            <td style="text-align:right;font-size:7pt">${fmtM(Number(item.importe))}</td>
          </tr>`).join('')
        return `
          <tr class="orden-row">
            <td>${pdfCounter}</td>
            <td>${fmtFecha(orden.fecha)}</td>
            <td style="font-family:monospace;font-size:7.5pt">${orden.folio_ticket ?? '—'}</td>
            <td style="font-family:monospace;font-size:7.5pt;color:${factColor};font-weight:${factWeight}">${factLabel}</td>
            <td style="font-size:7.5pt">${getMetodoLabel(orden.metodo_pago ?? '')}</td>
            <td>${orden.paciente_nombre}</td>
            <td>${orden.doctor_nombre}</td>
            ${showSuc ? `<td style="font-size:7.5pt;color:#666">${orden.sucursal_nombre ?? '—'}</td>` : ''}
            <td style="text-align:right">${Number(orden.orden_descuento) > 0 ? fmtM(Number(orden.orden_descuento)) : '—'}</td>
            <td style="text-align:right;font-weight:600">${fmtM(Number(orden.total))}</td>
          </tr>${items}`
      }).join('')

      const subtotalesMetodos = metodos.map(m => `
        <tr class="subtotal-row">
          <td colspan="${cols - 2}" style="text-align:right;font-size:7.5pt;padding-left:8px">${m.label} (${m.count}):</td>
          <td style="text-align:right;font-size:7.5pt">${m.descuento > 0 ? fmtM(m.descuento) : '—'}</td>
          <td style="text-align:right;font-size:8pt">${fmtM(m.total)}</td>
        </tr>`).join('')

      return `
        <tr class="serie-hdr">
          <td colspan="${cols}">🏷 ${serieLabel} &mdash; ${ordserie.length} tickets</td>
        </tr>
        ${filasOrdenes}
        ${subtotalesMetodos}
        <tr class="serie-total">
          <td colspan="${cols - 2}" style="text-align:right">SUBTOTAL ${serieLabel}:</td>
          <td style="text-align:right">${serieDesc > 0 ? fmtM(serieDesc) : '—'}</td>
          <td style="text-align:right">${fmtM(serieTotal)}</td>
        </tr>`
    }).join('')

    const totalGeneralMetodosHtml = METODOS_PAGO.map(m => {
      const mo = ordenesVistas.filter(o => o.metodo_pago === m.value)
      if (!mo.length) return ''
      const mt = mo.reduce((s, o) => s + Number(o.total), 0)
      const md = mo.reduce((s, o) => s + Number(o.orden_descuento), 0)
      return `<tr style="background:#e5e7eb;font-size:8pt">
        <td colspan="${cols - 2}" style="text-align:right;font-weight:600">TOTAL ${m.label.toUpperCase()} (${mo.length}):</td>
        <td style="text-align:right">${md > 0 ? fmtM(md) : '—'}</td>
        <td style="text-align:right;font-weight:600">${fmtM(mt)}</td>
      </tr>`
    }).join('')

    const resumenFacturaPDF = resumenFactura.map(r => `
      <tr>
        <td style="font-weight:${r.label === 'Sin Factura' ? 'normal' : '600'};color:${r.label === 'Sin Factura' ? '#555' : '#15803d'}">${r.label}</td>
        <td style="text-align:center">${r.count}</td>
        <td style="text-align:right;font-weight:600">${fmtM(r.total)}</td>
      </tr>`).join('')

    // ── KPIs ──
    const kpisHtml = `
      <div class="kpis">
        <div class="kpi">
          <div class="kpi-label">Total Órdenes</div>
          <div class="kpi-value">${ordenesVistas.length}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Ticket Promedio</div>
          <div class="kpi-value" style="color:#2563eb">${ordenesVistas.length > 0 ? fmtM(totalGeneral / ordenesVistas.length) : '—'}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Ventas</div>
          <div class="kpi-value">${fmtM(totalGeneral)}</div>
        </div>
        ${facturas ? `
        <div class="kpi">
          <div class="kpi-label">Facturas Individuales</div>
          <div class="kpi-value" style="color:#15803d">${facturas.individuales.length}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Facturas Globales</div>
          <div class="kpi-value" style="color:#15803d">${facturas.globales.length}</div>
        </div>` : ''}
      </div>`

    // ── Detalle de Facturas Electrónicas por Serie ──
    const detalleFacturasHtml = facturasUnificadas.length === 0 ? '' : `
      <div class="seccion-detalle-facturas">
        <div class="detalle-header">Detalle de Facturas Electrónicas por Serie (${facturasUnificadas.length} facturas)</div>
        <table class="tbl-detalle">
          <thead>
            <tr>
              <th>Folio</th><th>Tipo</th><th>Receptor</th><th>F. Pago</th><th>Fecha</th>
              <th style="text-align:center">Órd.</th><th style="text-align:right">Base</th>
              <th style="text-align:right">IVA</th><th style="text-align:right">Total CFDI</th>
            </tr>
          </thead>
          <tbody>
            ${seriesFacturasUnif.map(serie => {
              const fSerie = facturasUnificadas.filter(f => f.serie === serie)
              const sBase  = fSerie.reduce((s, f) => s + f.subtotal, 0)
              const sIva   = fSerie.reduce((s, f) => s + f.total_impuestos, 0)
              const sTotal = fSerie.reduce((s, f) => s + f.total, 0)
              const sOrds  = fSerie.reduce((s, f) => s + (f.num_ordenes ?? 1), 0)
              const filas = fSerie.map(f => `
                <tr>
                  <td style="font-family:monospace;font-weight:600;color:#6d28d9">${f.serie}-${f.folio}</td>
                  <td><span style="border-radius:9999px;padding:1px 6px;font-size:7pt;font-weight:600;background:${f.tipo === 'Individual' ? '#dcfce7' : '#dbeafe'};color:${f.tipo === 'Individual' ? '#15803d' : '#1d4ed8'}">${f.tipo}</span></td>
                  <td style="font-size:7.5pt;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.receptor_nombre}</td>
                  <td style="font-size:7.5pt;color:#555">${f.forma_pago_label}</td>
                  <td style="white-space:nowrap;color:#555">${fmtFecha(f.fecha)}</td>
                  <td style="text-align:center;color:#555">${f.num_ordenes ?? 1}</td>
                  <td style="text-align:right">${fmtM(f.subtotal)}</td>
                  <td style="text-align:right;color:#666">${fmtM(f.total_impuestos)}</td>
                  <td style="text-align:right;font-weight:600">${fmtM(f.total)}</td>
                </tr>`).join('')
              return `
                <tr class="serie-hdr-violet"><td colspan="9">SERIE ${serie} &mdash; ${fSerie.length} factura${fSerie.length !== 1 ? 's' : ''}</td></tr>
                ${filas}
                <tr class="subtotal-violet">
                  <td colspan="5" style="text-align:right">SUBTOTAL SERIE ${serie}:</td>
                  <td style="text-align:center">${sOrds}</td>
                  <td style="text-align:right">${fmtM(sBase)}</td>
                  <td style="text-align:right">${fmtM(sIva)}</td>
                  <td style="text-align:right;font-size:9pt">${fmtM(sTotal)}</td>
                </tr>`
            }).join('')}
          </tbody>
          <tfoot>
            <tr class="total-violet">
              <td colspan="5" style="text-align:right">TOTAL GENERAL FACTURAS:</td>
              <td style="text-align:center">${facturasUnificadas.reduce((s, f) => s + (f.num_ordenes ?? 1), 0)}</td>
              <td style="text-align:right">${fmtM(baseFacturasF)}</td>
              <td style="text-align:right">${fmtM(ivaFacturasF)}</td>
              <td style="text-align:right;font-size:9.5pt">${fmtM(totalFacturasF)}</td>
            </tr>
          </tfoot>
        </table>
      </div>`

    // ── Resumen de Corte de Caja ──
    const corteVentasHtml = METODOS_PAGO.map(m => {
      const mo = ordenesVistas.filter(o => o.metodo_pago === m.value)
      if (!mo.length) return ''
      const mt = mo.reduce((s, o) => s + Number(o.total), 0)
      return `
        <tr>
          <td>${m.label}</td>
          <td style="text-align:center;font-size:7.5pt;color:#666">${mo.length} ticket${mo.length !== 1 ? 's' : ''}</td>
          <td style="text-align:right;font-weight:600">${fmtM(mt)}</td>
        </tr>`
    }).join('')

    const totalGastos  = facturas?.gastos?.reduce((s, g) => s + g.monto, 0) ?? 0
    const efectivoNeto = ordenesVistas.filter(o => o.metodo_pago === 'efectivo').reduce((s, o) => s + Number(o.total), 0) - totalGastos

    const gastosHtml = !facturas?.gastos?.length ? '' : `
      <h4 class="corte-subtitle" style="color:#b91c1c">Gastos de Caja Chica</h4>
      <table class="tbl-corte">
        <tbody>
          ${facturas.gastos.map(g => `
            <tr><td>${g.concepto}</td><td style="text-align:right;color:#b91c1c">-${fmtM(g.monto)}</td></tr>`).join('')}
          <tr style="border-top:2px solid #fca5a5">
            <td style="font-weight:700;color:#991b1b">TOTAL GASTOS</td>
            <td style="text-align:right;font-weight:700;color:#991b1b">-${fmtM(totalGastos)}</td>
          </tr>
          <tr style="background:#f0fdf4">
            <td style="font-weight:700;color:#166534">EFECTIVO NETO</td>
            <td style="text-align:right;font-weight:800;color:#14532d">${fmtM(efectivoNeto)}</td>
          </tr>
        </tbody>
      </table>`

    const corteCajaHtml = `
      <div class="seccion-corte">
        <div class="corte-header">Resumen de Corte de Caja</div>
        <div class="corte-grid">
          <div>
            <h4 class="corte-subtitle">Ventas por Forma de Pago</h4>
            <table class="tbl-corte">
              <tbody>
                ${corteVentasHtml}
                <tr class="corte-total">
                  <td style="font-weight:700">TOTAL VENTAS</td>
                  <td style="text-align:center;font-size:7.5pt">${ordenesVistas.length} tickets</td>
                  <td style="text-align:right;font-size:10pt;font-weight:800">${fmtM(totalGeneral)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div>
            <div class="ticket-promedio-box">
              <div class="kpi-label" style="color:#b45309">Ticket Promedio</div>
              <div class="kpi-value" style="color:#78350f">${ordenesVistas.length > 0 ? fmtM(totalGeneral / ordenesVistas.length) : '—'}</div>
            </div>
            ${gastosHtml}
          </div>
        </div>
      </div>`

    const logoUrl = window.location.origin + APP_LOGO
    const fechaHoy   = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Monterrey' })
    const nombreSuc  = sucNombre
      .replace(/[áàâä]/gi, 'a').replace(/[éèêë]/gi, 'e').replace(/[íìîï]/gi, 'i')
      .replace(/[óòôö]/gi, 'o').replace(/[úùûü]/gi, 'u').replace(/[ñ]/gi, 'n')
      .replace(/\s+/g, '-').replace(/[^a-zA-Z0-9-]/g, '')
    const tituloPDF  = `Reporte-Ventas-${nombreSuc}-${fechaHoy}`

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${tituloPDF}</title>
<style>
  @page { size: letter landscape; margin: 8mm 10mm; }
  *  { box-sizing:border-box; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
  body { font-family:Arial,sans-serif; font-size:9pt; color:#111; margin:0; padding:0; }
  .header { text-align:center; margin-bottom:10px; }
  .header h2 { font-size:13pt; margin:0 0 2px; }
  .header p  { margin:0; font-size:8pt; color:#555; }
  .badge { display:inline-block; background:#2563eb; color:#fff; padding:3px 14px; border-radius:4px; font-size:8.5pt; margin-top:4px; }
  table { width:100%; border-collapse:collapse; font-size:8pt; }
  thead { display:table-header-group; }
  th { background:#f3f4f6; padding:3px 4px; text-align:left; border-bottom:2px solid #bbb; font-size:7.5pt; white-space:nowrap; }
  td { padding:2px 4px; border-bottom:1px solid #eee; vertical-align:top; }
  tr.orden-row { page-break-inside:avoid; }
  tr.serie-hdr td { background:#065f46; color:#fff; font-weight:bold; padding:5px 6px; font-size:9pt; letter-spacing:.5px; }
  tr.serie-total td { background:#d1fae5; font-weight:bold; border-top:2px solid #10b981; color:#065f46; }
  tr.grupo-hdr td { background:#1d4ed8; color:#fff; font-weight:bold; padding:3px 6px 3px 16px; font-size:8.5pt; }
  tr.item-row td { background:#f9fafb; }
  tr.subtotal-row td { background:#e5e7eb; font-weight:bold; border-top:1px solid #9ca3af; font-size:7.5pt; }
  tr.total-global td { background:#d1d5db; font-weight:bold; border-top:3px solid #6b7280; }
  .seccion-factura { margin-top:16px; }
  .seccion-factura h3 { font-size:10pt; font-weight:bold; margin:0 0 6px; color:#1e3a5f; border-bottom:2px solid #2563eb; padding-bottom:3px; }
  .tbl-fact th { background:#dbeafe; color:#1e40af; padding:3px 8px; font-size:8pt; }
  .tbl-fact td { padding:3px 8px; border-bottom:1px solid #e5e7eb; font-size:8.5pt; }
  .kpis { display:flex; gap:24px; flex-wrap:wrap; border-top:2px solid #d1d5db; background:#f9fafb; padding:10px 8px; margin-top:10px; }
  .kpi { text-align:center; min-width:80px; }
  .kpi-label { font-size:7pt; text-transform:uppercase; letter-spacing:.5px; color:#6b7280; margin-bottom:2px; }
  .kpi-value { font-size:13pt; font-weight:800; color:#111; }
  .seccion-detalle-facturas { margin-top:14px; }
  .detalle-header { background:#6d28d9; color:#fff; font-weight:bold; font-size:9pt; padding:5px 8px; text-transform:uppercase; letter-spacing:.5px; }
  .tbl-detalle th { background:#f5f3ff; color:#5b21b6; font-size:7.5pt; padding:3px 6px; }
  .tbl-detalle td { font-size:7.5pt; padding:2px 6px; border-bottom:1px solid #eee; }
  tr.serie-hdr-violet td { background:#7c3aed; color:#fff; font-weight:bold; font-size:8pt; padding:3px 6px; letter-spacing:.5px; }
  tr.subtotal-violet td { background:#ede9fe; font-weight:bold; border-top:2px solid #ddd6fe; color:#5b21b6; font-size:8pt; }
  tr.total-violet td { background:#ddd6fe; font-weight:bold; border-top:3px solid #a78bfa; color:#4c1d95; font-size:8.5pt; padding:5px 6px; }
  .seccion-corte { margin-top:14px; page-break-inside:avoid; }
  .corte-header { background:#b45309; color:#fff; font-weight:bold; font-size:9pt; padding:5px 8px; text-transform:uppercase; letter-spacing:.5px; }
  .corte-grid { display:flex; gap:24px; padding:10px 8px; }
  .corte-grid > div { flex:1; }
  .corte-subtitle { font-size:7.5pt; font-weight:bold; text-transform:uppercase; color:#374151; margin:6px 0 4px; }
  .tbl-corte { width:100%; font-size:8pt; }
  .tbl-corte td { padding:2px 4px; border-bottom:1px solid #f3f4f6; }
  tr.corte-total td { border-top:2px solid #fde68a; background:#fffbeb; }
  .ticket-promedio-box { background:#fffbeb; border:1px solid #fde68a; border-radius:4px; padding:8px; margin-bottom:8px; }
  @media print { button { display:none; } }
</style>
</head><body>
<div class="header">
  <div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:6px">
    <img src="${logoUrl}" alt="${APP_NAME}" style="height:48px;width:auto;object-fit:contain" />
    <div style="text-align:left">
      ${APP_TAGLINE ? `<p style="margin:0;font-size:8pt;color:#666">${APP_TAGLINE}</p>` : ''}
      <h2 style="margin:0 0 2px">${APP_LEGAL_NAME}</h2>
      <p style="margin:0;font-size:9.5pt;font-weight:600;color:#333">${sucNombre}</p>
    </div>
  </div>
  <div class="badge">Reporte de Ventas &mdash; ${fmtFecha(fechaInicio + 'T12:00:00')} al ${fmtFecha(fechaFin + 'T12:00:00')}</div>
</div>
<table>
  <thead>
    <tr>
      <th>#</th><th>Fecha</th><th>Folio Ticket</th><th>Factura CFDI</th><th>Paciente</th><th>Doctor</th>
      ${showSuc ? '<th>Sucursal</th>' : ''}
      <th style="text-align:right">Descto.</th><th style="text-align:right">Importe</th>
    </tr>
  </thead>
  <tbody>
    ${rowsHtml}
    ${totalGeneralMetodosHtml}
    <tr class="total-global">
      <td colspan="${cols - 2}" style="text-align:right;font-size:9pt">TOTAL GENERAL:</td>
      <td style="text-align:right">${totalDescuento > 0 ? fmtM(totalDescuento) : '—'}</td>
      <td style="text-align:right;font-size:10pt">${fmtM(totalGeneral)}</td>
    </tr>
  </tbody>
</table>
<div class="seccion-factura">
  <h3>Resumen por Serie de Facturación</h3>
  <table class="tbl-fact" style="width:auto;min-width:320px">
    <thead><tr><th>Serie de Factura</th><th style="text-align:center">Órdenes</th><th style="text-align:right">Total Facturado</th></tr></thead>
    <tbody>${resumenFacturaPDF}</tbody>
  </table>
</div>
${kpisHtml}
${detalleFacturasHtml}
${corteCajaHtml}
</body></html>`

    popup.document.write(html)
    popup.document.close()
    popup.focus()
    setTimeout(() => { popup.print() }, 300)
  }

  return (
    <div className="space-y-4">
      {/* Print styles — carta horizontal */}
      <style>{`
        @page { size: letter landscape; margin: 8mm 10mm; }
        @media print {
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .no-print { display: none !important; }
          body { font-size: 8pt; }
          thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
        }
      `}</style>

      {/* ── Filtros ── */}
      <div className="no-print flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-500" />
          <div>
            <label className="block text-xs text-gray-500 mb-0.5">Fecha inicio</label>
            <input
              type="date"
              value={fechaInicio}
              onChange={e => setFechaInicio(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-500" />
          <div>
            <label className="block text-xs text-gray-500 mb-0.5">Fecha fin</label>
            <input
              type="date"
              value={fechaFin}
              onChange={e => setFechaFin(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        {isDireccion && (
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
        )}

        <div className="flex gap-2 ml-auto">
          <button
            onClick={fetchReporte}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileBarChart className="h-4 w-4" />}
            Generar reporte
          </button>
          {fetched && ordenes.length > 0 && (
            <>
              <button
                onClick={exportarPDF}
                className="flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Printer className="h-4 w-4" />
                Imprimir
              </button>
              <button
                onClick={exportarPDF}
                className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
              >
                <FileDown className="h-4 w-4" />
                Exportar PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* ── Filtros de series (aparecen tras cargar) ── */}
      {fetched && ordenes.length > 0 && (
        <div className="no-print flex flex-wrap items-end gap-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
          <span className="text-xs font-semibold text-brand-700 uppercase tracking-wide self-center">
            Filtrar por serie:
          </span>
          {seriesTicketDisp.length > 0 && (
            <MultiSelect
              label="Serie de Ticket"
              options={seriesTicketDisp}
              selected={selSeriesTicket}
              onChange={setSelSeriesTicket}
            />
          )}
          {seriesFacturaDisp.length > 0 && (
            <MultiSelect
              label="Serie de Factura"
              options={seriesFacturaDisp}
              selected={selSeriesFactura}
              onChange={setSelSeriesFactura}
            />
          )}
          {(selSeriesTicket.size > 0 || selSeriesFactura.size > 0) && (
            <button
              type="button"
              onClick={() => { setSelSeriesTicket(new Set()); setSelSeriesFactura(new Set()) }}
              className="text-xs text-gray-500 hover:text-gray-800 underline self-end pb-2"
            >
              Quitar filtros
            </button>
          )}
        </div>
      )}

      {/* ── Estado vacío ── */}
      {!fetched && !loading && (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <FileBarChart className="h-12 w-12 mb-3 opacity-40" />
          <p className="text-sm">Selecciona el rango de fechas y presiona &ldquo;Generar reporte&rdquo;</p>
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
                Reporte de Ventas del periodo {fmtFecha(fechaInicio + 'T12:00:00')} al {fmtFecha(fechaFin + 'T12:00:00')}
              </p>
            </div>
          </div>

          {ordenes.length === 0 ? (
            <div className="py-16 text-center text-gray-400">
              <p className="text-sm">Sin órdenes en el periodo seleccionado</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                {/* Encabezado de tabla */}
                <thead>
                  <tr className="border-b-2 border-gray-300 bg-gray-100 text-xs font-semibold text-gray-600 uppercase tracking-wide">
                    <th className="px-3 py-2 text-left w-8">#</th>
                    <th className="px-3 py-2 text-left w-24">Fecha</th>
                    <th className="px-3 py-2 text-left w-24">Folio</th>
                    <th className="px-3 py-2 text-left w-20">Factura</th>
                    <th className="px-3 py-2 text-left w-28">F. Pago</th>
                    <th className="px-3 py-2 text-left">Paciente</th>
                    <th className="px-3 py-2 text-left">Doctor</th>
                    {!sucursalId && <th className="px-3 py-2 text-left">Sucursal</th>}
                    <th className="px-3 py-2 text-right w-20">Descto.</th>
                    <th className="px-3 py-2 text-right w-24">Importe</th>
                  </tr>
                </thead>

                <tbody>
                  {agrupacion.map(({ serie, label: serieLabel, ordenes: ordserie, metodos, total: serieTotal, descuento: serieDesc }) => {
                    const colSpan = sucursalId ? 9 : 10
                    return (
                      <>
                        {/* ── Cabecera de Serie ── */}
                        <tr key={`serie-${serie}`} className="bg-emerald-800">
                          <td colSpan={colSpan} className="px-3 py-2.5 text-sm font-bold text-white tracking-wide">
                            🏷 {serieLabel} — {ordserie.length} ticket{ordserie.length !== 1 ? 's' : ''}
                          </td>
                        </tr>

                        {/* ── Filas de órdenes (lista plana ordenada por folio) ── */}
                        {ordserie.map(orden => {
                          globalCounter++
                          const facturaLabel = orden.factura_serie && orden.factura_folio != null
                            ? `${orden.factura_serie}-${orden.factura_folio}` : null
                          return (
                            <>
                              <tr key={orden.id} className="border-b border-gray-100 bg-white hover:bg-gray-50">
                                <td className="px-3 py-2 text-gray-500 font-medium">{globalCounter}</td>
                                <td className="px-3 py-2 text-gray-700 whitespace-nowrap">{fmtFecha(orden.fecha)}</td>
                                <td className="px-3 py-2 font-mono text-gray-800 text-xs">{orden.folio_ticket ?? '—'}</td>
                                <td className="px-3 py-2 text-xs font-mono">
                                  {facturaLabel
                                    ? <span className="text-green-700 font-semibold">{facturaLabel}</span>
                                    : <span className="text-gray-300">—</span>}
                                </td>
                                <td className="px-3 py-2 text-xs text-gray-600">{getMetodoLabel(orden.metodo_pago ?? '')}</td>
                                <td className="px-3 py-2 font-medium text-gray-900">{orden.paciente_nombre}</td>
                                <td className="px-3 py-2 text-gray-700">{orden.doctor_nombre}</td>
                                {!sucursalId && <td className="px-3 py-2 text-gray-500 text-xs">{orden.sucursal_nombre ?? '—'}</td>}
                                <td className="px-3 py-2 text-right text-gray-600">{Number(orden.orden_descuento) > 0 ? fmt(orden.orden_descuento) : '—'}</td>
                                <td className="px-3 py-2 text-right font-semibold text-gray-900">{fmt(orden.total)}</td>
                              </tr>
                              {orden.items.map((item, idx) => (
                                <tr key={`${orden.id}-item-${idx}`} className="border-b border-gray-50 bg-gray-50/60">
                                  <td className="px-3 py-1" />
                                  <td colSpan={2} className="px-3 py-1 text-xs text-gray-400 font-mono">{item.codigo || '—'}</td>
                                  <td colSpan={!sucursalId ? 5 : 4} className="px-3 py-1 text-xs text-gray-600 italic">{item.concepto}</td>
                                  <td className="px-3 py-1 text-right text-xs text-gray-500">{Number(item.descuento) > 0 ? fmt(item.descuento) : '—'}</td>
                                  <td className="px-3 py-1 text-right text-xs text-gray-700">{fmt(item.importe)}</td>
                                </tr>
                              ))}
                            </>
                          )
                        })}

                        {/* ── Subtotales por forma de pago al final de la serie ── */}
                        {metodos.map(m => (
                          <tr key={`met-${serie}-${m.metodo}`} className="bg-gray-50 border-t border-gray-200">
                            <td colSpan={sucursalId ? 6 : 7} className="px-3 py-1.5 text-right text-xs text-gray-600 pl-8">
                              {m.label} ({m.count} ticket{m.count !== 1 ? 's' : ''}):
                            </td>
                            <td className="px-3 py-1.5" />
                            <td className="px-3 py-1.5 text-right text-xs text-gray-600">{m.descuento > 0 ? fmt(m.descuento) : '—'}</td>
                            <td className="px-3 py-1.5 text-right text-sm font-semibold text-gray-800">{fmt(m.total)}</td>
                          </tr>
                        ))}
                        <tr key={`subtot-${serie}`} className="border-t-2 border-emerald-400 bg-emerald-50">
                          <td colSpan={sucursalId ? 6 : 7} className="px-3 py-2 text-right text-sm font-bold text-emerald-800 uppercase">
                            SUBTOTAL {serieLabel}
                          </td>
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2 text-right text-sm font-bold text-emerald-700">{serieDesc > 0 ? fmt(serieDesc) : '—'}</td>
                          <td className="px-3 py-2 text-right text-base font-extrabold text-emerald-900">{fmt(serieTotal)}</td>
                        </tr>
                      </>
                    )
                  })}

                  {/* ── Total general por forma de pago ── */}
                  {METODOS_PAGO.map(m => {
                    const mOrdenes = ordenesVistas.filter(o => o.metodo_pago === m.value)
                    if (mOrdenes.length === 0) return null
                    const mTotal = mOrdenes.reduce((s, o) => s + Number(o.total), 0)
                    const mDesc  = mOrdenes.reduce((s, o) => s + Number(o.orden_descuento), 0)
                    return (
                      <tr key={`gtot-${m.value}`} className="border-t border-gray-400 bg-gray-100">
                        <td colSpan={sucursalId ? 6 : 7} className="px-3 py-1.5 text-right text-xs font-bold text-gray-700 uppercase">
                          TOTAL {m.label.toUpperCase()} ({mOrdenes.length}):
                        </td>
                        <td className="px-3 py-1.5" />
                        <td className="px-3 py-1.5 text-right text-xs font-bold text-gray-700">{mDesc > 0 ? fmt(mDesc) : '—'}</td>
                        <td className="px-3 py-1.5 text-right text-sm font-bold text-gray-900">{fmt(mTotal)}</td>
                      </tr>
                    )
                  })}
                  <tr className="border-t-4 border-gray-500 bg-gray-200">
                    <td colSpan={sucursalId ? 6 : 7} className="px-3 py-3 text-right text-sm font-bold text-gray-800 uppercase tracking-wide">
                      TOTAL GENERAL
                    </td>
                    <td className="px-3 py-3" />
                    <td className="px-3 py-3 text-right text-sm font-bold text-gray-800">{totalDescuento > 0 ? fmt(totalDescuento) : '—'}</td>
                    <td className="px-3 py-3 text-right text-base font-extrabold text-gray-900">{fmt(totalGeneral)}</td>
                  </tr>
                </tbody>
              </table>

              {/* ── Resumen por Serie de Facturación ── */}
              {resumenFactura.length > 0 && (
                <div className="border-t-2 border-blue-200 bg-blue-50 px-6 py-4">
                  <h3 className="text-sm font-bold text-blue-900 mb-3 uppercase tracking-wide">
                    Resumen por Serie de Facturación
                  </h3>
                  <table className="w-auto text-sm border border-blue-200 rounded overflow-hidden">
                    <thead>
                      <tr className="bg-blue-600 text-white text-xs uppercase">
                        <th className="px-4 py-2 text-left">Serie de Factura</th>
                        <th className="px-4 py-2 text-center">Órdenes</th>
                        <th className="px-4 py-2 text-right">Total Facturado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resumenFactura.map((r, i) => (
                        <tr key={r.label} className={i % 2 === 0 ? 'bg-white' : 'bg-blue-50'}>
                          <td className={`px-4 py-2 font-medium ${r.label === 'Sin Factura' ? 'text-gray-500' : 'text-green-700'}`}>
                            {r.label}
                          </td>
                          <td className="px-4 py-2 text-center text-gray-700">{r.count}</td>
                          <td className="px-4 py-2 text-right font-semibold text-gray-900">{fmt(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* ── KPIs: Ticket promedio ── */}
              <div className="border-t-2 border-gray-300 bg-gray-50 px-6 py-4 flex flex-wrap gap-6">
                <div className="text-center">
                  <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Órdenes</div>
                  <div className="text-2xl font-bold text-gray-900">{ordenesVistas.length}</div>
                </div>
                <div className="text-center">
                  <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Ticket Promedio</div>
                  <div className="text-2xl font-bold text-brand-600">
                    {ordenesVistas.length > 0 ? fmt(totalGeneral / ordenesVistas.length) : '—'}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Total Ventas</div>
                  <div className="text-2xl font-bold text-gray-900">{fmt(totalGeneral)}</div>
                </div>
                {facturas && (
                  <>
                    <div className="text-center">
                      <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Facturas Individuales</div>
                      <div className="text-2xl font-bold text-green-700">{facturas.individuales.length}</div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-gray-500 uppercase tracking-wide mb-1">Facturas Globales</div>
                      <div className="text-2xl font-bold text-green-700">{facturas.globales.length}</div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ── Detalle de Facturas por Serie de Facturación ── */}
          {facturasUnificadas.length > 0 && (
              <div className="rounded-xl border border-violet-200 bg-white shadow-sm overflow-hidden mt-4">
                <div className="bg-violet-700 px-6 py-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                    Detalle de Facturas Electrónicas por Serie ({facturasUnificadas.length} facturas)
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0">
                      <tr className="bg-violet-50 text-xs font-semibold text-violet-800 uppercase border-b border-violet-200">
                        <th className="px-3 py-2 text-left">Folio</th>
                        <th className="px-3 py-2 text-left">Tipo</th>
                        <th className="px-3 py-2 text-left">Receptor</th>
                        <th className="px-3 py-2 text-left">F. Pago</th>
                        <th className="px-3 py-2 text-left">Fecha</th>
                        <th className="px-3 py-2 text-center">Órd.</th>
                        <th className="px-3 py-2 text-right">Base</th>
                        <th className="px-3 py-2 text-right">IVA</th>
                        <th className="px-3 py-2 text-right">Total CFDI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {seriesFacturasUnif.map(serie => {
                        const fSerie = facturasUnificadas.filter(f => f.serie === serie)
                        const sBase  = fSerie.reduce((s, f) => s + f.subtotal, 0)
                        const sIva   = fSerie.reduce((s, f) => s + f.total_impuestos, 0)
                        const sTotal = fSerie.reduce((s, f) => s + f.total, 0)
                        const sOrds  = fSerie.reduce((s, f) => s + (f.num_ordenes ?? 1), 0)
                        return (
                          <>
                            {/* Cabecera de serie */}
                            <tr key={`shdr-${serie}`} className="bg-violet-600">
                              <td colSpan={9} className="px-3 py-2 text-xs font-bold text-white uppercase tracking-wider">
                                SERIE {serie} — {fSerie.length} factura{fSerie.length !== 1 ? 's' : ''}
                              </td>
                            </tr>
                            {/* Filas de facturas */}
                            {fSerie.map((f, i) => (
                              <tr key={f.id} className={i % 2 === 0 ? 'bg-white' : 'bg-violet-50/30'}>
                                <td className="px-3 py-2 font-mono font-semibold text-violet-700">{f.serie}-{f.folio}</td>
                                <td className="px-3 py-2 text-xs">
                                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${f.tipo === 'Individual' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                                    {f.tipo}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-gray-700 text-xs max-w-[160px] truncate">{f.receptor_nombre}</td>
                                <td className="px-3 py-2 text-gray-600 text-xs">{f.forma_pago_label}</td>
                                <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{fmtFecha(f.fecha)}</td>
                                <td className="px-3 py-2 text-center text-gray-600">{f.num_ordenes ?? 1}</td>
                                <td className="px-3 py-2 text-right text-gray-700">{fmt(f.subtotal)}</td>
                                <td className="px-3 py-2 text-right text-gray-600">{fmt(f.total_impuestos)}</td>
                                <td className="px-3 py-2 text-right font-bold text-gray-900">{fmt(f.total)}</td>
                              </tr>
                            ))}
                            {/* Subtotal serie */}
                            <tr key={`stot-${serie}`} className="bg-violet-100 border-t-2 border-violet-300">
                              <td colSpan={5} className="px-3 py-2 text-right text-xs font-bold text-violet-800 uppercase">
                                SUBTOTAL SERIE {serie}:
                              </td>
                              <td className="px-3 py-2 text-center text-sm font-bold text-violet-800">{sOrds}</td>
                              <td className="px-3 py-2 text-right text-sm font-bold text-violet-800">{fmt(sBase)}</td>
                              <td className="px-3 py-2 text-right text-sm font-bold text-violet-800">{fmt(sIva)}</td>
                              <td className="px-3 py-2 text-right text-base font-extrabold text-violet-900">{fmt(sTotal)}</td>
                            </tr>
                          </>
                        )
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-violet-200 border-t-4 border-violet-500">
                        <td colSpan={5} className="px-3 py-3 text-right text-sm font-bold text-violet-900 uppercase tracking-wide">
                          TOTAL GENERAL FACTURAS:
                        </td>
                        <td className="px-3 py-3 text-center font-bold text-violet-900">{facturasUnificadas.reduce((s, f) => s + (f.num_ordenes ?? 1), 0)}</td>
                        <td className="px-3 py-3 text-right font-bold text-violet-900">{fmt(baseFacturasF)}</td>
                        <td className="px-3 py-3 text-right font-bold text-violet-900">{fmt(ivaFacturasF)}</td>
                        <td className="px-3 py-3 text-right text-base font-extrabold text-violet-900">{fmt(totalFacturasF)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
          )}

          {/* ── Corte de Caja ── */}
          {fetched && !loading && ordenes.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-white shadow-sm overflow-hidden mt-4">
              <div className="bg-amber-700 px-6 py-3">
                <h3 className="text-sm font-bold text-white uppercase tracking-wide">
                  Resumen de Corte de Caja
                </h3>
              </div>
              <div className="p-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Ventas por método de pago */}
                <div>
                  <h4 className="text-xs font-bold text-amber-800 uppercase mb-2">Ventas por Forma de Pago</h4>
                  <table className="w-full text-sm">
                    <tbody>
                      {METODOS_PAGO.map(m => {
                        const mo = ordenesVistas.filter(o => o.metodo_pago === m.value)
                        if (!mo.length) return null
                        const mt = mo.reduce((s, o) => s + Number(o.total), 0)
                        return (
                          <tr key={m.value} className="border-b border-gray-100">
                            <td className="py-1.5 text-gray-700">{m.label}</td>
                            <td className="py-1.5 text-center text-gray-500 text-xs">{mo.length} ticket{mo.length !== 1 ? 's' : ''}</td>
                            <td className="py-1.5 text-right font-semibold text-gray-900">{fmt(mt)}</td>
                          </tr>
                        )
                      })}
                      <tr className="border-t-2 border-amber-400 bg-amber-50">
                        <td className="py-2 font-bold text-amber-800">TOTAL VENTAS</td>
                        <td className="py-2 text-center text-amber-700 text-xs">{ordenesVistas.length} tickets</td>
                        <td className="py-2 text-right text-base font-extrabold text-amber-900">{fmt(totalGeneral)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Ticket promedio y gastos */}
                <div className="space-y-3">
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-4">
                    <div className="text-xs text-amber-700 uppercase font-semibold mb-1">Ticket Promedio</div>
                    <div className="text-2xl font-extrabold text-amber-900">
                      {ordenesVistas.length > 0 ? fmt(totalGeneral / ordenesVistas.length) : '—'}
                    </div>
                  </div>
                  {facturas?.gastos && facturas.gastos.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-red-700 uppercase mb-2">Gastos de Caja Chica</h4>
                      <table className="w-full text-sm">
                        <tbody>
                          {facturas.gastos.map((g, i) => (
                            <tr key={i} className="border-b border-gray-100">
                              <td className="py-1 text-gray-700">{g.concepto}</td>
                              <td className="py-1 text-right font-medium text-red-700">-{fmt(g.monto)}</td>
                            </tr>
                          ))}
                          <tr className="border-t-2 border-red-300">
                            <td className="py-1.5 font-bold text-red-800">TOTAL GASTOS</td>
                            <td className="py-1.5 text-right font-bold text-red-800">-{fmt(facturas.gastos.reduce((s, g) => s + g.monto, 0))}</td>
                          </tr>
                          <tr className="bg-green-50">
                            <td className="py-1.5 font-bold text-green-800">EFECTIVO NETO</td>
                            <td className="py-1.5 text-right font-extrabold text-green-900">
                              {fmt(
                                ordenesVistas.filter(o => o.metodo_pago === 'efectivo').reduce((s, o) => s + Number(o.total), 0)
                                - facturas.gastos.reduce((s, g) => s + g.monto, 0)
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
