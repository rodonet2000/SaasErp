'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  CalendarRange,
  CreditCard,
  FileCheck2,
  Loader2,
  CheckSquare,
  Square,
  AlertCircle,
  CheckCircle2,
  Undo2,
} from 'lucide-react'
import { useTicketsElegibles } from '../hooks/use-tickets-elegibles'
import { derivarPeriodicidad, calcularTotales, fmtMoney } from '../services/facturacion-global'
import { PERIODICIDAD_OPTIONS } from '@/shared/lib/constants'
import { fechaHoraMexico } from '@/shared/lib/utils'
import type { FiltroTickets, GlobalFacturaInput } from '../types/global-factura.types'

const METODOS_PAGO_OPCIONES = [
  { value: '',               label: 'Todas las formas de pago' },
  { value: 'efectivo',       label: 'Efectivo' },
  { value: 'transferencia',  label: 'Transferencia' },
  { value: 'tarjeta_debito', label: 'Tarjeta Débito' },
  { value: 'tarjeta_credito','label': 'Tarjeta Crédito' },
]

const METODO_LABELS: Record<string, string> = {
  efectivo:        'Efectivo',
  transferencia:   'Transferencia',
  tarjeta_debito:  'T. Débito',
  tarjeta_credito: 'T. Crédito',
}

// Atajos de fecha
function hoy()     { return new Date().toISOString().split('T')[0] }
function lunes()   {
  const d = new Date()
  const day = d.getDay() || 7
  d.setDate(d.getDate() - day + 1)
  return d.toISOString().split('T')[0]
}
function primerDelMes() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

interface Props {
  sucursalId: string
}

export function GlobalFacturaForm({ sucursalId }: Props) {
  const router = useRouter()

  // ── Filtros ──────────────────────────────────────────────────────────────────
  const [fechaDesde,  setFechaDesde]  = useState(hoy())
  const [fechaHasta,  setFechaHasta]  = useState(hoy())
  const [metodoPago,  setMetodoPago]  = useState('')

  const filtro: FiltroTickets = useMemo(() => ({
    fechaDesde,
    fechaHasta,
    metodoPago: metodoPago || undefined,
    sucursalId,
  }), [fechaDesde, fechaHasta, metodoPago, sucursalId])

  const { tickets, loading, error: fetchError } = useTicketsElegibles(filtro)

  // ── Selección ────────────────────────────────────────────────────────────────
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set())

  // Reset selección al cambiar filtros
  useMemo(() => {
    setSeleccionados(new Set(tickets.map(t => t.orden_id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickets])

  function toggleTicket(id: string) {
    setSeleccionados(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleTodos() {
    if (seleccionados.size === tickets.length) {
      setSeleccionados(new Set())
    } else {
      setSeleccionados(new Set(tickets.map(t => t.orden_id)))
    }
  }

  // ── Periodicidad (derivada, editable) ────────────────────────────────────────
  const derivada = useMemo(() => derivarPeriodicidad(fechaDesde, fechaHasta), [fechaDesde, fechaHasta])
  const [periodicidad, setPeriodicidad] = useState(derivada.periodicidad)
  const [meses,        setMeses]        = useState(derivada.meses)
  const [anio,         setAnio]         = useState(derivada.anio)

  // Sincronizar cuando cambia el rango
  useMemo(() => {
    setPeriodicidad(derivada.periodicidad)
    setMeses(derivada.meses)
    setAnio(derivada.anio)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [derivada.periodicidad, derivada.meses, derivada.anio])

  // ── Fecha de expedición del CFDI — hora local México (editable) ─────────────
  const [fechaExpedicion, setFechaExpedicion] = useState(() => fechaHoraMexico().slice(0, 16))

  // ── Totales calculados ───────────────────────────────────────────────────────
  const ticketsSeleccionados = tickets.filter(t => seleccionados.has(t.orden_id))
  const totales = useMemo(() => calcularTotales(ticketsSeleccionados), [ticketsSeleccionados])
  const hayDescuentos = tickets.some(t => t.descuento > 0)

  // ── Tickets recuperados de facturas globales canceladas ───────────────────────
  // Agrupa por factura cancelada para validar que el total seleccionado coincida
  // con el total original (incluye descuentos, ya reflejados en t.total).
  const gruposRecuperados = useMemo(() => {
    const map = new Map<string, {
      serie: string; folio: number; totalOriginal: number
      totalSeleccionado: number; ticketsTotal: number; ticketsSeleccionados: number
    }>()
    for (const t of tickets) {
      if (!t.factura_anterior) continue
      const key = t.factura_anterior.id
      const entry = map.get(key) ?? {
        serie: t.factura_anterior.serie,
        folio: t.factura_anterior.folio,
        totalOriginal: t.factura_anterior.total,
        totalSeleccionado: 0,
        ticketsTotal: 0,
        ticketsSeleccionados: 0,
      }
      entry.ticketsTotal += 1
      if (seleccionados.has(t.orden_id)) {
        entry.totalSeleccionado += t.total
        entry.ticketsSeleccionados += 1
      }
      map.set(key, entry)
    }
    return Array.from(map.values())
  }, [tickets, seleccionados])

  // ── Envío ────────────────────────────────────────────────────────────────────
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<{
    uuid: string; folio: number; serie: string; total: number; tickets: number
  } | null>(null)
  const [submitError, setSubmitError] = useState<{
    message: string; detail?: string; suggestions?: string[]
  } | null>(null)

  function getSuggestions(message: string, detail?: string): string[] {
    const txt = `${message} ${detail ?? ''}`.toLowerCase()
    const out: string[] = []
    if (txt.includes('402') || txt.includes('fuera del rango') || txt.includes('72 hora'))
      out.push('La fecha de expedición está fuera del rango de 72 horas. Haz clic en "Ahora" para usar la hora actual y reintenta.')
    if (txt.includes('cfdi40102') || txt.includes('e.firma') || txt.includes('302') || (txt.includes('sello') && txt.includes('certificado')))
      out.push('El archivo subido parece ser una e.Firma personal, no un CSD. Descarga tu Certificado de Sello Digital (CSD) en csd.sat.gob.mx y súbelo en Configuración → CSD.')
    if (txt.includes('cf001') || txt.includes('usuario o contrasena'))
      out.push('Las credenciales de Finkok son inválidas. Verifica FINKOK_USER y FINKOK_PASSWORD con el administrador.')
    if (txt.includes('cf002') || txt.includes('saldo insuficiente'))
      out.push('La cuenta de Finkok no tiene saldo de timbres. Contacta al administrador para recargar.')
    if (txt.includes('304') || txt.includes('revocado'))
      out.push('El certificado CSD está revocado ante el SAT. Solicita un nuevo CSD.')
    if (txt.includes('serie') || txt.includes('folio') || txt.includes('no hay serie'))
      out.push('Esta sucursal no tiene serie de factura configurada. Ve a Configuración → Series y agrega una serie de tipo "factura".')
    if (txt.includes('datos fiscales') || txt.includes('emisor incompleto'))
      out.push('Faltan datos fiscales del emisor. Ve a Configuración → Empresa y completa RFC, Razón Social y Código Postal.')
    if (txt.includes('csd activo') || txt.includes('no hay csd'))
      out.push('No hay un CSD activo. Ve a Configuración → CSD y sube tus archivos .cer y .key.')
    return out
  }

  async function handleSubmit() {
    if (ticketsSeleccionados.length === 0) return
    setEnviando(true)
    setSubmitError(null)

    // Convierte datetime-local (YYYY-MM-DDTHH:mm) a formato SAT (YYYY-MM-DDTHH:mm:ss)
    const fechaSAT = fechaExpedicion.length === 16 ? `${fechaExpedicion}:00` : fechaExpedicion

    const payload: GlobalFacturaInput & { metodoPago?: string } = {
      filtro,
      ordenIds:   Array.from(seleccionados),
      sucursalId,
      metodoPago: metodoPago || undefined,
      informacionGlobal: { periodicidad, meses, anio },
      fechaExpedicion: fechaSAT,
    }

    try {
      const res = await fetch('/api/facturacion/global/stamp', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      })
      const data = await res.json() as {
        success?: boolean; uuid?: string; folio?: number; serie?: string
        total?: number; tickets?: number; error?: string; detail?: string
      }

      if (!res.ok || !data.success) {
        const message = data.error ?? 'Error al timbrar'
        const detail  = data.detail
        setSubmitError({ message, detail, suggestions: getSuggestions(message, detail) })
        return
      }

      setResultado({ uuid: data.uuid!, folio: data.folio!, serie: data.serie!, total: data.total!, tickets: data.tickets! })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido'
      setSubmitError({ message, suggestions: getSuggestions(message) })
    } finally {
      setEnviando(false)
    }
  }

  // ── Resultado exitoso ────────────────────────────────────────────────────────
  if (resultado) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-green-200 bg-green-50 p-8 text-center">
        <CheckCircle2 className="mx-auto mb-4 h-12 w-12 text-green-500" />
        <h2 className="mb-2 text-xl font-bold text-green-800">Factura Global Timbrada</h2>
        <p className="mb-6 text-sm text-green-700">
          Se incluyeron <strong>{resultado.tickets}</strong> ticket(s) en la factura global.
        </p>
        <div className="mb-6 space-y-1 rounded-lg bg-white p-4 text-sm text-left">
          <div className="flex justify-between">
            <span className="text-gray-500">Folio</span>
            <span className="font-mono font-medium">{resultado.serie}{resultado.folio}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">Total</span>
            <span className="font-medium">${fmtMoney(resultado.total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500">UUID</span>
            <span className="font-mono text-xs break-all">{resultado.uuid}</span>
          </div>
        </div>
        <button
          onClick={() => router.push('/facturacion')}
          className="rounded-lg bg-green-700 px-6 py-2 text-sm font-medium text-white hover:bg-green-800"
        >
          Ver facturas
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* ── FILTROS ── */}
      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-700">
          <CalendarRange className="h-4 w-4" />
          Filtros
        </h2>

        {/* Atajos */}
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            { label: 'Hoy',         desde: hoy(),        hasta: hoy() },
            { label: 'Esta semana', desde: lunes(),      hasta: hoy() },
            { label: 'Este mes',    desde: primerDelMes(), hasta: hoy() },
          ].map(a => (
            <button
              key={a.label}
              type="button"
              onClick={() => { setFechaDesde(a.desde); setFechaHasta(a.hasta) }}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors
                ${fechaDesde === a.desde && fechaHasta === a.hasta
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}
            >
              {a.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-gray-500">Fecha desde</label>
            <input
              type="date"
              value={fechaDesde}
              max={fechaHasta}
              onChange={e => setFechaDesde(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-500">Fecha hasta</label>
            <input
              type="date"
              value={fechaHasta}
              min={fechaDesde}
              onChange={e => setFechaHasta(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs text-gray-500">
              <CreditCard className="h-3 w-3" />
              Forma de pago
            </label>
            <select
              value={metodoPago}
              onChange={e => setMetodoPago(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {METODOS_PAGO_OPCIONES.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Periodicidad SAT */}
        <div className="mt-4 grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-gray-500">Periodicidad SAT</label>
            <select
              value={periodicidad}
              onChange={e => setPeriodicidad(e.target.value as typeof periodicidad)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {PERIODICIDAD_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-500">Mes</label>
            <select
              value={meses}
              onChange={e => setMeses(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {['01','02','03','04','05','06','07','08','09','10','11','12'].map(m => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray-500">Año</label>
            <input
              type="number"
              value={anio}
              onChange={e => setAnio(e.target.value)}
              min="2024"
              max="2099"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Fecha de expedición del CFDI */}
        <div className="mt-4 flex items-end gap-2 border-t pt-4">
          <div className="flex-1">
            <label className="mb-1 block text-xs text-gray-500">Fecha de expedición (CFDI)</label>
            <input
              type="datetime-local"
              value={fechaExpedicion}
              onChange={e => setFechaExpedicion(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
            <p className="mt-1 text-xs text-gray-400">
              Hora de México/Monterrey. El SAT permite hasta 72 horas de diferencia con la hora actual.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFechaExpedicion(fechaHoraMexico().slice(0, 16))}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Ahora
          </button>
        </div>
      </div>

      {/* ── TABLA DE TICKETS ── */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-700">
            Tickets elegibles
            {!loading && tickets.length > 0 && (
              <span className="ml-2 text-gray-400">({tickets.length})</span>
            )}
          </h2>
          {tickets.length > 0 && (
            <button
              type="button"
              onClick={toggleTodos}
              className="text-xs text-blue-600 hover:underline"
            >
              {seleccionados.size === tickets.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        ) : fetchError ? (
          <div className="flex items-center gap-2 p-6 text-sm text-red-600">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {fetchError}
          </div>
        ) : tickets.length === 0 ? (
          <p className="p-6 text-sm text-gray-500">
            No hay tickets elegibles para los filtros seleccionados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left w-8"></th>
                  <th className="px-4 py-3 text-left">Folio</th>
                  <th className="px-4 py-3 text-left">Fecha</th>
                  <th className="px-4 py-3 text-left">Pago</th>
                  {hayDescuentos && (
                    <th className="px-4 py-3 text-right text-orange-600">Descuento</th>
                  )}
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {tickets.map(t => {
                  const selected = seleccionados.has(t.orden_id)
                  return (
                    <tr
                      key={t.orden_id}
                      onClick={() => toggleTicket(t.orden_id)}
                      className={`cursor-pointer transition-colors ${selected ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                    >
                      <td className="px-4 py-3">
                        {selected
                          ? <CheckSquare className="h-4 w-4 text-blue-600" />
                          : <Square className="h-4 w-4 text-gray-400" />
                        }
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {t.folio_ticket ?? '—'}
                        {t.factura_anterior && (
                          <span
                            title={`Recuperado de la factura global cancelada ${t.factura_anterior.serie}-${t.factura_anterior.folio}`}
                            className="ml-2 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-sans text-[10px] font-medium text-amber-700"
                          >
                            <Undo2 className="h-3 w-3" />
                            {t.factura_anterior.serie}-{t.factura_anterior.folio}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{t.fecha}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs">
                          {METODO_LABELS[t.metodo_pago] ?? t.metodo_pago}
                        </span>
                      </td>
                      {hayDescuentos && (
                        <td className="px-4 py-3 text-right">
                          {t.descuento > 0
                            ? <span className="text-orange-600 font-medium">−${fmtMoney(t.descuento)}</span>
                            : <span className="text-gray-300">—</span>
                          }
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-medium">
                        ${fmtMoney(t.total)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── TICKETS RECUPERADOS DE FACTURAS GLOBALES CANCELADAS ── */}
      {gruposRecuperados.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-amber-800">
            <Undo2 className="h-4 w-4" />
            Tickets recuperados de facturas globales canceladas
          </h2>
          <div className="space-y-3">
            {gruposRecuperados.map(g => {
              const diff = Math.round((g.totalSeleccionado - g.totalOriginal) * 100) / 100
              const coincide = Math.abs(diff) < 0.01
              return (
                <div key={`${g.serie}-${g.folio}`} className="rounded-lg bg-white p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Total factura cancelada {g.serie}-{g.folio}</span>
                    <span className="font-medium">${fmtMoney(g.totalOriginal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">
                      Total seleccionado ({g.ticketsSeleccionados} de {g.ticketsTotal} ticket{g.ticketsTotal !== 1 ? 's' : ''})
                    </span>
                    <span className="font-medium">${fmtMoney(g.totalSeleccionado)}</span>
                  </div>
                  <div className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${coincide ? 'text-green-700' : 'text-amber-700'}`}>
                    {coincide ? (
                      <><CheckCircle2 className="h-3.5 w-3.5" /> Coincide con el total de la factura cancelada</>
                    ) : (
                      <>
                        <AlertCircle className="h-3.5 w-3.5" />
                        Diferencia de ${fmtMoney(Math.abs(diff))}
                        {diff > 0 ? ' (seleccionaste de más)' : ' (faltan tickets por seleccionar)'}
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── PANEL DE TOTALES Y ACCIÓN ── */}
      {ticketsSeleccionados.length > 0 && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-gray-700">
            <FileCheck2 className="h-4 w-4" />
            Resumen de la factura global
          </h2>

          <div className="mb-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Tickets incluidos</span>
              <span className="font-medium">{ticketsSeleccionados.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Subtotal (sin IVA)</span>
              <span>${fmtMoney(totales.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className={totales.descuento > 0 ? 'text-orange-600' : 'text-gray-500'}>Total descuentos (sin IVA)</span>
              <span className={totales.descuento > 0 ? 'text-orange-600 font-medium' : ''}>
                {totales.descuento > 0 ? `−$${fmtMoney(totales.descuento)}` : `$${fmtMoney(0)}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">IVA</span>
              <span>${fmtMoney(totales.iva)}</span>
            </div>
            <div className="flex justify-between border-t pt-2 font-semibold">
              <span>Total CFDI</span>
              <span className="text-lg">${fmtMoney(totales.total)}</span>
            </div>
          </div>

          <div className="mb-4 rounded-lg bg-blue-50 p-3 text-xs text-blue-700">
            Receptor: <strong>PUBLICO EN GENERAL</strong> — RFC XAXX010101000
            <br />
            Periodicidad: <strong>
              {PERIODICIDAD_OPTIONS.find(o => o.value === periodicidad)?.label}
            </strong> · Mes {meses} · {anio}
          </div>

          {submitError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
              <div className="flex items-start gap-2 text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold">{submitError.message}</p>
                  {submitError.detail && (
                    <p className="mt-1 break-words font-mono text-xs text-red-600">{submitError.detail}</p>
                  )}
                </div>
              </div>
              {submitError.suggestions && submitError.suggestions.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t border-red-200 pt-3">
                  {submitError.suggestions.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-red-800">
                      <span className="mt-px shrink-0 text-red-400">→</span>
                      {s}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={enviando}
            onClick={handleSubmit}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            {enviando
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Timbrando…</>
              : <><FileCheck2 className="h-4 w-4" /> Generar Factura Global</>
            }
          </button>
        </div>
      )}
    </div>
  )
}
