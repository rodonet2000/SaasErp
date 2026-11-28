'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, Loader2, Plus, Trash2, Search, X } from 'lucide-react'

// crypto.randomUUID() solo funciona en HTTPS. Esta función usa
// getRandomValues() que sí está disponible en HTTP (genera UUID v4).
function generateKey(): string {
  const arr = new Uint8Array(16)
  crypto.getRandomValues(arr)
  arr[6] = (arr[6] & 0x0f) | 0x40
  arr[8] = (arr[8] & 0x3f) | 0x80
  return [...arr].map((b, i) =>
    ([4,6,8,10].includes(i) ? '-' : '') + b.toString(16).padStart(2,'0')
  ).join('')
}
import { cn, formatCurrency } from '@/shared/lib/utils'
import { ReceptorForm } from './receptor-form'
import type { ReceptorFiscal } from '@/shared/types/database'
import type { ConceptoFormData, InvoiceFormData } from '@/shared/types/cfdi.types'

const FORMAS_PAGO = [
  { value: '01', label: '01 - Efectivo' },
  { value: '02', label: '02 - Cheque nominativo' },
  { value: '03', label: '03 - Transferencia electronica de fondos' },
  { value: '04', label: '04 - Tarjeta de credito' },
  { value: '28', label: '28 - Tarjeta de debito' },
  { value: '99', label: '99 - Por definir' },
]

const METODO_PAGO_MAP: Record<string, string> = {
  efectivo: '01',
  transferencia: '03',
  tarjeta_credito: '04',
  tarjeta_debito: '28',
}

interface ConceptoRow extends ConceptoFormData {
  key: string
}

interface EstudioCatalogo {
  id: string
  nombre: string
  precio: number
  clave_sat: string | null
  clave_unidad_sat: string | null
  iva_tasa: number
  objeto_imp: string
}

export function FacturaForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const ordenId  = searchParams.get('orden_id')
  const retryId  = searchParams.get('retry')  // ID de factura con error a reintentar

  const [receptor, setReceptor] = useState<ReceptorFiscal | null>(null)
  const [showReceptorForm, setShowReceptorForm] = useState(false)
  const [conceptos, setConceptos] = useState<ConceptoRow[]>([])
  const [showEstudiosModal, setShowEstudiosModal] = useState(false)
  const [estudios, setEstudios] = useState<EstudioCatalogo[]>([])
  const [estudiosSearch, setEstudiosSearch] = useState('')
  // Fecha de expedición — formato datetime-local: YYYY-MM-DDTHH:mm
  const [fechaExpedicion, setFechaExpedicion] = useState(() => {
    const now = new Date()
    const offset = now.getTimezoneOffset() * 60000
    return new Date(now.getTime() - offset).toISOString().slice(0, 16)
  })
  const [formaPago, setFormaPago] = useState('03')
  const [metodoPago, setMetodoPago] = useState('PUE')
  const [timbrado, setTimbrado] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorInvoiceId, setErrorInvoiceId] = useState<string | null>(retryId)
  const [success, setSuccess] = useState<{
    uuid: string
    invoiceId: string
  } | null>(null)

  // Los precios se capturan CON IVA incluido ("Precio c/IVA").
  // total   = suma de (importe - descuento) con IVA ya incluido
  // iva     = retro-calculado: netoConIva × tasa / (1 + tasa)
  // subtotal = base sin IVA = total - iva
  const total = conceptos.reduce(
    (s, c) => s + (Number(c.importe) || 0) - (Number(c.descuento) || 0), 0
  )
  const iva = conceptos.reduce((s, c) => {
    if (c.objeto_imp === '01') return s
    const tasa = Number(c.iva_tasa) > 0 ? Number(c.iva_tasa) : 0.16
    const netoConIva = (Number(c.importe) || 0) - (Number(c.descuento) || 0)
    return s + netoConIva * tasa / (1 + tasa)
  }, 0)
  const subtotal = total - iva

  // Load orden data
  const loadOrden = useCallback(async () => {
    if (!ordenId) return

    const res = await fetch(`/api/facturacion/orden?id=${ordenId}`)
    if (!res.ok) return
    const orden = await res.json()
    if (!orden) return

    // Map metodo_pago
    if (orden.metodo_pago) {
      setFormaPago(METODO_PAGO_MAP[orden.metodo_pago] ?? '99')
    }

    // Map items to conceptos
    interface OrdenItemRow {
      id: string
      cantidad: number
      precio_unitario: number
      importe: number
      estudios: {
        nombre: string
        clave_sat: string | null
        clave_unidad_sat: string | null
      } | null
    }

    const items = (orden.orden_items as OrdenItemRow[]) ?? []
    const conceptosFromOrden: ConceptoRow[] = items.map(
      (item: OrdenItemRow) => ({
        key: generateKey(),
        clave_prod_serv: item.estudios?.clave_sat ?? '86101700',
        clave_unidad: item.estudios?.clave_unidad_sat ?? 'E48',
        cantidad: item.cantidad,
        descripcion: item.estudios?.nombre ?? 'Estudio de rayos X',
        valor_unitario: item.precio_unitario,
        descuento: 0,
        importe: item.importe,
        objeto_imp: '02',
      })
    )

    setConceptos(conceptosFromOrden)
  }, [ordenId])

  useEffect(() => {
    loadOrden()
  }, [loadOrden])

  // Modo reintento: cargar datos de la factura con error
  useEffect(() => {
    if (!retryId) return
    fetch(`/api/facturacion/invoices/${retryId}`)
      .then(r => r.ok ? r.json() : null)
      .then((inv: {
        receptor_id: string; forma_pago: string; metodo_pago: string
        conceptos_json: Array<{ key?: string; clave_prod_serv: string; clave_unidad: string
          cantidad: number; descripcion: string; valor_unitario: number; descuento: number
          importe: number; objeto_imp: string; iva_tasa?: number }>
      } | null) => {
        if (!inv) return
        if (inv.forma_pago)  setFormaPago(inv.forma_pago)
        if (inv.metodo_pago) setMetodoPago(inv.metodo_pago)
        if (inv.conceptos_json?.length) {
          setConceptos(inv.conceptos_json.map(c => ({ ...c, key: generateKey() })))
        }
        // Cargar el receptor
        if (inv.receptor_id) {
          fetch(`/api/receptores?id=${inv.receptor_id}`)
            .then(r => r.ok ? r.json() : null)
            .then((rec: ReceptorFiscal | null) => { if (rec) setReceptor(rec) })
            .catch(() => {})
        }
      })
      .catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryId])

  // Cargar catálogo de estudios al abrir el modal
  // Usa un helper sync para evitar unhandled promise rejection en onClick
  const openEstudiosModal = () => {
    setEstudiosSearch('')
    setShowEstudiosModal(true)
    if (estudios.length === 0) {
      fetch('/api/estudios')
        .then(r => r.ok ? r.json() : [])
        .then((data: EstudioCatalogo[]) => setEstudios(data))
        .catch(() => setEstudios([]))
    }
  }

  const addConceptoFromEstudio = (estudio: EstudioCatalogo) => {
    const precio = Number(estudio.precio) || 0
    setConceptos(prev => [
      ...prev,
      {
        key:             generateKey(),
        clave_prod_serv: estudio.clave_sat ?? '86101700',
        clave_unidad:    estudio.clave_unidad_sat ?? 'E48',
        cantidad:        1,
        descripcion:     estudio.nombre,
        valor_unitario:  precio,
        descuento:       0,
        importe:         precio,
        objeto_imp:      (estudio.objeto_imp || '02') as '01' | '02' | '03',
        iva_tasa:        Number(estudio.iva_tasa) || 0.16,
      },
    ])
    setShowEstudiosModal(false)
  }

  const addConceptoManual = () => {
    setConceptos(prev => [
      ...prev,
      {
        key:             generateKey(),
        clave_prod_serv: '86101700',
        clave_unidad:    'E48',
        cantidad:        1,
        descripcion:     '',
        valor_unitario:  0,
        descuento:       0,
        importe:         0,
        objeto_imp:      '02',
      },
    ])
    setShowEstudiosModal(false)
  }

  const removeConcepto = (key: string) => {
    setConceptos(prev => prev.filter((c) => c.key !== key))
  }

  const updateConcepto = (
    key: string,
    field: keyof ConceptoFormData,
    value: string | number
  ) => {
    setConceptos(prev =>
      prev.map((c) => {
        if (c.key !== key) return c
        const updated = { ...c, [field]: value }
        if (field === 'cantidad' || field === 'valor_unitario' || field === 'descuento') {
          updated.importe = Number(updated.cantidad) * Number(updated.valor_unitario)
        }
        return updated
      })
    )
  }

  const handleTimbrar = async () => {
    if (!receptor) {
      setError('Seleccione un receptor fiscal')
      return
    }
    if (conceptos.length === 0) {
      setError('Agregue al menos un concepto')
      return
    }
    if (conceptos.some((c) => !c.descripcion || c.importe <= 0)) {
      setError('Todos los conceptos deben tener descripcion e importe mayor a 0')
      return
    }

    setLoading(true)
    setError(null)
    setTimbrado(true)

    // Convierte datetime-local (YYYY-MM-DDTHH:mm) a formato SAT (YYYY-MM-DDTHH:mm:ss)
    const fechaSAT = fechaExpedicion.length === 16 ? `${fechaExpedicion}:00` : fechaExpedicion

    const body: InvoiceFormData = {
      receptor_fiscal_id: receptor.id,
      orden_id:           ordenId ?? undefined,
      invoice_id:         errorInvoiceId ?? undefined,  // reintento si existe
      fecha_expedicion:   fechaSAT,
      forma_pago:         formaPago,
      metodo_pago:        metodoPago,
      conceptos:          conceptos.map(({ key: _key, ...rest }) => rest),
      subtotal,
      iva,
      total,
    }

    try {
      const res = await fetch('/api/cfdi/stamp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        setError(data.detail ?? data.error ?? 'Error al timbrar')
        if (data.invoiceId) setErrorInvoiceId(data.invoiceId)
        setTimbrado(false)
        return
      }

      setSuccess({ uuid: data.uuid, invoiceId: data.invoiceId })
    } catch {
      setError('Error de conexion al timbrar')
      setTimbrado(false)
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-8 text-center">
        <FileText className="mx-auto h-12 w-12 text-green-600" />
        <h2 className="mt-4 text-xl font-bold text-green-900">
          Factura timbrada exitosamente
        </h2>
        <p className="mt-2 font-mono text-sm text-green-700">
          UUID: {success.uuid}
        </p>
        <div className="mt-6 flex justify-center gap-4">
          <button
            onClick={() => router.push(`/facturacion/${success.invoiceId}`)}
            className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            Ver detalle
          </button>
          <button
            onClick={() => router.push('/facturacion')}
            className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
          >
            Volver a lista
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Receptor */}
      {receptor ? (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-500">Receptor</p>
              <p className="font-semibold text-gray-900">
                {receptor.razon_social}
              </p>
              <p className="text-sm text-gray-600">
                RFC: {receptor.rfc} | CP: {receptor.codigo_postal} | Uso:{' '}
                {receptor.uso_cfdi}
              </p>
            </div>
            <button
              onClick={() => {
                setReceptor(null)
                setShowReceptorForm(true)
              }}
              className="text-sm text-blue-600 hover:text-blue-700"
            >
              Cambiar
            </button>
          </div>
        </div>
      ) : showReceptorForm ? (
        <ReceptorForm onSelect={(r) => { setReceptor(r); setShowReceptorForm(false) }} />
      ) : (
        <button
          onClick={() => setShowReceptorForm(true)}
          className="w-full rounded-lg border-2 border-dashed border-gray-300 p-6 text-center text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600"
        >
          Seleccionar receptor fiscal
        </button>
      )}

      {/* Conceptos */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-900">Conceptos</h3>
          <button
            onClick={openEstudiosModal}
            className="inline-flex items-center gap-1 rounded-md bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" /> Agregar concepto
          </button>
        </div>

        {conceptos.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-400">
            {ordenId
              ? 'Cargando conceptos de la orden...'
              : 'Agregue conceptos a la factura'}
          </p>
        ) : (
          <div className="space-y-3">
            {conceptos.map((c) => (
              <div
                key={c.key}
                className="rounded-md border border-gray-100 bg-gray-50 p-3 space-y-2"
              >
                {/* Fila 1: descripción + clave SAT + cantidad */}
                <div className="grid grid-cols-12 items-end gap-2">
                  <div className="col-span-6">
                    <label className="block text-xs text-gray-500">Descripcion</label>
                    <input
                      type="text"
                      value={c.descripcion}
                      onChange={(e) => updateConcepto(c.key, 'descripcion', e.target.value)}
                      className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-xs text-gray-500">Clave SAT</label>
                    <input
                      type="text"
                      value={c.clave_prod_serv}
                      onChange={(e) => updateConcepto(c.key, 'clave_prod_serv', e.target.value)}
                      className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-gray-500">Cant.</label>
                    <input
                      type="number"
                      min={1}
                      value={c.cantidad}
                      onChange={(e) => updateConcepto(c.key, 'cantidad', Number(e.target.value))}
                      className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div className="col-span-1 flex items-end justify-end pb-0.5">
                    <button
                      onClick={() => removeConcepto(c.key)}
                      className="rounded p-1.5 text-red-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                {/* Fila 2: precio + descuento + importe */}
                <div className="grid grid-cols-3 items-end gap-2">
                  <div>
                    <label className="block text-xs text-gray-500">Precio c/IVA</label>
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={c.valor_unitario}
                      onChange={(e) => updateConcepto(c.key, 'valor_unitario', Number(e.target.value))}
                      className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500">Desc. c/IVA</label>
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={c.descuento}
                      onChange={(e) => updateConcepto(c.key, 'descuento', Number(e.target.value))}
                      placeholder="0.00"
                      className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500">Importe</label>
                    <p className="mt-1 py-1.5 text-sm font-semibold text-gray-900">
                      {formatCurrency(c.importe - (Number(c.descuento) || 0))}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Fecha de expedición */}
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="mb-4 text-lg font-semibold text-gray-900">Fecha de expedición</h3>
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700">
              Fecha y hora del comprobante
            </label>
            <input
              type="datetime-local"
              value={fechaExpedicion}
              onChange={e => setFechaExpedicion(e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <p className="mt-1 text-xs text-gray-400">
              Formato SAT: {fechaExpedicion.length === 16 ? `${fechaExpedicion}:00` : fechaExpedicion} — el SAT permite hasta 72 horas de diferencia con la hora actual.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const now = new Date()
              const offset = now.getTimezoneOffset() * 60000
              setFechaExpedicion(new Date(now.getTime() - offset).toISOString().slice(0, 16))
            }}
            className="mb-5 rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Ahora
          </button>
        </div>
      </div>

      {/* Payment */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-lg font-semibold text-gray-900">
            Datos de pago
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Forma de Pago
              </label>
              <select
                value={formaPago}
                onChange={(e) => setFormaPago(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {FORMAS_PAGO.map((fp) => (
                  <option key={fp.value} value={fp.value}>
                    {fp.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">
                Metodo de Pago
              </label>
              <select
                value={metodoPago}
                onChange={(e) => setMetodoPago(e.target.value)}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="PUE">PUE - Pago en una sola exhibicion</option>
                <option value="PPD">PPD - Pago en parcialidades o diferido</option>
              </select>
            </div>
          </div>
        </div>

        {/* Totals */}
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-lg font-semibold text-gray-900">Totales</h3>
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal (sin IVA)</span>
              <span className="font-medium">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">IVA (16%)</span>
              <span className="font-medium">{formatCurrency(iva)}</span>
            </div>
            <div className="border-t pt-2">
              <div className="flex justify-between text-lg font-bold">
                <span>Total (con IVA)</span>
                <span className="text-blue-600">{formatCurrency(total)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 space-y-2">
          <p className="font-medium">Error al timbrar: {error}</p>
          {errorInvoiceId && (
            <p className="text-xs text-red-600">
              La factura fue guardada con estatus <span className="font-semibold">Error</span> para que puedas corregir los datos y reintentar.{' '}
              <a href={`/facturacion/${errorInvoiceId}`} className="underline font-medium hover:text-red-800">
                Ver factura guardada →
              </a>
            </p>
          )}
        </div>
      )}

      {/* Submit */}
      <div className="flex justify-end">
        <button
          onClick={handleTimbrar}
          disabled={loading || timbrado || !receptor || conceptos.length === 0}
          className={cn(
            'inline-flex items-center gap-2 rounded-md px-6 py-3 text-sm font-semibold text-white',
            loading || timbrado
              ? 'bg-gray-400'
              : 'bg-blue-600 hover:bg-blue-700'
          )}
        >
          {loading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Timbrando...
            </>
          ) : (
            <>
              <FileText className="h-5 w-5" />
              Timbrar Factura
            </>
          )}
        </button>
      </div>

      {/* Modal selector de estudios */}
      {showEstudiosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h3 className="text-base font-semibold text-gray-900">Seleccionar concepto</h3>
              <button onClick={() => setShowEstudiosModal(false)}
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Búsqueda */}
            <div className="border-b border-gray-100 px-5 py-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  autoFocus
                  type="text"
                  placeholder="Buscar estudio..."
                  value={estudiosSearch}
                  onChange={e => setEstudiosSearch(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
            </div>

            {/* Lista */}
            <div className="max-h-72 overflow-y-auto">
              {estudios.length === 0 ? (
                <p className="py-8 text-center text-sm text-gray-400">Cargando catálogo...</p>
              ) : (
                <>
                  {estudios
                    .filter(e => e.nombre.toLowerCase().includes(estudiosSearch.toLowerCase()))
                    .map(estudio => (
                      <button
                        key={estudio.id}
                        onClick={() => addConceptoFromEstudio(estudio)}
                        className="flex w-full items-center justify-between px-5 py-3 text-left hover:bg-brand-50 border-b border-gray-50 last:border-0"
                      >
                        <div>
                          <p className="text-sm font-medium text-gray-900">{estudio.nombre}</p>
                          <p className="text-xs text-gray-400 font-mono">
                            {estudio.clave_sat ?? '86101700'} · {estudio.clave_unidad_sat ?? 'E48'}
                          </p>
                        </div>
                        <span className="ml-4 shrink-0 text-sm font-semibold text-brand-700">
                          {estudio.precio.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })}
                        </span>
                      </button>
                    ))
                  }
                  {estudios.filter(e => e.nombre.toLowerCase().includes(estudiosSearch.toLowerCase())).length === 0 && (
                    <p className="py-6 text-center text-sm text-gray-400">Sin resultados para "{estudiosSearch}"</p>
                  )}
                </>
              )}
            </div>

            {/* Opción manual */}
            <div className="border-t border-gray-200 px-5 py-3">
              <button
                onClick={addConceptoManual}
                className="w-full rounded-lg border border-dashed border-gray-300 py-2 text-sm text-gray-500 hover:border-brand-400 hover:text-brand-600"
              >
                + Agregar concepto manual (sin catálogo)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
