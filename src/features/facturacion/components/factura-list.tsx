'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { FileText, Filter } from 'lucide-react'
import { formatCurrency, formatDate } from '@/shared/lib/utils'
import type { EstadoCFDI } from '@/shared/types/cfdi.types'

interface InvoiceRow {
  id: string
  serie: string
  folio: number
  uuid_fiscal: string | null
  subtotal: number
  iva: number
  total: number
  status: EstadoCFDI
  created_at: string
  receptor_fiscal: {
    rfc: string
    razon_social: string
  } | null
}

const STATUS_BADGES: Record<EstadoCFDI, { label: string; classes: string }> = {
  draft: { label: 'Borrador', classes: 'bg-gray-100 text-gray-700' },
  processing: { label: 'Procesando', classes: 'bg-yellow-100 text-yellow-700' },
  stamped: { label: 'Timbrada', classes: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Cancelada', classes: 'bg-red-100 text-red-700' },
  error: { label: 'Error', classes: 'bg-red-100 text-red-700' },
}

export function FacturaList() {
  const router = useRouter()
  const [invoices, setInvoices] = useState<InvoiceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStatus, setFilterStatus] = useState<EstadoCFDI | 'all'>('all')

  const loadInvoices = useCallback(async () => {
    setLoading(true)
    const params = filterStatus !== 'all' ? `?status=${filterStatus}` : ''
    const res = await fetch(`/api/facturacion/invoices${params}`)
    if (res.ok) {
      const data = await res.json()
      setInvoices(data as InvoiceRow[])
    }
    setLoading(false)
  }, [filterStatus])

  useEffect(() => {
    loadInvoices()
  }, [loadInvoices])

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex items-center gap-3">
        <Filter className="h-4 w-4 text-gray-400" />
        <select
          value={filterStatus}
          onChange={(e) =>
            setFilterStatus(e.target.value as EstadoCFDI | 'all')
          }
          className="rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="all">Todas</option>
          <option value="stamped">Timbradas</option>
          <option value="cancelled">Canceladas</option>
          <option value="draft">Borradores</option>
          <option value="error">Con error</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Folio
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                RFC Receptor
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Razon Social
              </th>
              <th className="px-4 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                Total
              </th>
              <th className="px-4 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500">
                Estado
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Fecha
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                UUID
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-sm text-gray-400"
                >
                  Cargando facturas...
                </td>
              </tr>
            ) : invoices.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-12 text-center text-sm text-gray-400"
                >
                  <FileText className="mx-auto mb-2 h-8 w-8" />
                  No hay facturas emitidas
                </td>
              </tr>
            ) : (
              invoices.map((inv) => {
                const badge = STATUS_BADGES[inv.status] ?? STATUS_BADGES.draft
                return (
                  <tr
                    key={inv.id}
                    onClick={() => router.push(`/facturacion/${inv.id}`)}
                    className="cursor-pointer hover:bg-gray-50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">
                      {inv.serie}-{inv.folio}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-gray-600">
                      {inv.receptor_fiscal?.rfc ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {inv.receptor_fiscal?.razon_social ?? '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium text-gray-900">
                      {formatCurrency(inv.total)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                      {formatDate(inv.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-gray-400">
                      {inv.uuid_fiscal
                        ? inv.uuid_fiscal.substring(0, 8) + '...'
                        : '-'}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
