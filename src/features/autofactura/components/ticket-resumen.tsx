import { formatCurrency, formatDateTime } from '@/shared/lib/utils'
import type { TicketBuscadoResponse } from '@/features/autofactura/types'

export function TicketResumen({ ticket }: { ticket: TicketBuscadoResponse }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">Ticket {ticket.folio_ticket}</h2>
        <span className="text-sm font-semibold text-brand-700">{formatCurrency(ticket.total)}</span>
      </div>
      <p className="mt-1 text-sm text-gray-500">
        {formatDateTime(ticket.fecha)}
        {ticket.sucursal ? ` · ${ticket.sucursal}` : ''}
      </p>

      <div className="mt-4 divide-y divide-gray-100 border-t border-gray-100">
        {ticket.items.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between py-2 text-sm">
            <span className="text-gray-700">
              {item.cantidad > 1 ? `${item.cantidad} × ` : ''}
              {item.concepto}
            </span>
            <span className="font-medium text-gray-900">{formatCurrency(item.importe)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
