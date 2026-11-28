'use client'

import { useState } from 'react'
import { Loader2, FileText } from 'lucide-react'
import { REGIMENES_SAT, USOS_CFDI_SAT } from '@/shared/lib/constants'
import type { FacturarResponse, ReceptorAutofactura, TicketBuscadoResponse } from '@/features/autofactura/types'
import { TicketResumen } from './ticket-resumen'

interface PasoFiscalProps {
  ticket: TicketBuscadoResponse
  serie: string
  folio: string
  total: string
  onFacturado: (resultado: FacturarResponse, email: string) => void
}

const initialForm: ReceptorAutofactura = {
  rfc: '',
  razon_social: '',
  regimen_fiscal: '601',
  codigo_postal: '',
  uso_cfdi: 'G03',
  email: '',
}

export function PasoFiscal({ ticket, serie, folio, total, onFacturado }: PasoFiscalProps) {
  const [form, setForm] = useState<ReceptorAutofactura>(initialForm)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof ReceptorAutofactura>(key: K, value: ReceptorAutofactura[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const handleFacturar = async () => {
    setError(null)

    if (!form.rfc.trim() || !form.razon_social.trim() || !form.codigo_postal.trim() || !form.email.trim()) {
      setError('Completa todos los campos obligatorios')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/autofactura/facturar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serie,
          folio: Number(folio),
          total: Number(total),
          receptor: form,
        }),
      })
      const data = await res.json()

      if (!res.ok || !data.success) {
        setError(data.detail ? `${data.error}: ${data.detail}` : (data.error ?? 'No se pudo generar la factura'))
        return
      }

      onFacturado(data as FacturarResponse, form.email)
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <TicketResumen ticket={ticket} />

      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">Datos fiscales</h2>
          <p className="mt-1 text-sm text-gray-500">
            Usaremos estos datos para timbrar tu factura ante el SAT.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700">RFC *</label>
            <input
              type="text"
              value={form.rfc}
              onChange={(e) => set('rfc', e.target.value.toUpperCase())}
              maxLength={13}
              placeholder="XAXX010101000"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-mono uppercase focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Código postal *</label>
            <input
              type="text"
              value={form.codigo_postal}
              onChange={(e) => set('codigo_postal', e.target.value.replace(/\D/g, '').slice(0, 5))}
              maxLength={5}
              placeholder="44100"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700">Razón social *</label>
            <input
              type="text"
              value={form.razon_social}
              onChange={(e) => set('razon_social', e.target.value.toUpperCase())}
              placeholder="NOMBRE O RAZÓN SOCIAL"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm uppercase focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <p className="mt-1 text-xs text-gray-400">
              Sin régimen societario, tal como aparece en tu Constancia de Situación Fiscal.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Régimen fiscal *</label>
            <select
              value={form.regimen_fiscal}
              onChange={(e) => set('regimen_fiscal', e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              {Object.entries(REGIMENES_SAT).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700">Uso de CFDI *</label>
            <select
              value={form.uso_cfdi}
              onChange={(e) => set('uso_cfdi', e.target.value)}
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              {Object.entries(USOS_CFDI_SAT).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700">Correo electrónico *</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => set('email', e.target.value)}
              placeholder="correo@ejemplo.com"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <p className="mt-1 text-xs text-gray-400">Aquí te enviaremos tu factura en XML y PDF.</p>
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          onClick={handleFacturar}
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Timbrando factura ante el SAT…
            </>
          ) : (
            <>
              <FileText className="h-4 w-4" /> Generar factura
            </>
          )}
        </button>
      </div>
    </div>
  )
}
