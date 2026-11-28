'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { Search, Eye, Building2 } from 'lucide-react'
import { CancelOrdenButton } from '@/features/recepcion/components/cancel-orden-button'
import { SatStatusButton } from './sat-status-button'

interface OrdenRow {
  id: string
  folio_ticket: string | null
  fecha: string
  estado: string
  metodo_pago: string | null
  total: number
  paciente_nombre: string
  sucursal_nombre: string
  invoice_id: string | null
  invoice_status: string | null
  invoice_serie: string | null
  invoice_folio: number | null
  global_invoice_id: string | null
  tickets_vinculados: number
}

const ESTADO_BADGE: Record<string, string> = {
  pendiente:   'bg-yellow-100 text-yellow-700',
  en_proceso:  'bg-blue-100 text-blue-700',
  entregado:   'bg-green-100 text-green-700',
  cancelado:   'bg-red-100 text-red-700',
}

const METODO_LABEL: Record<string, string> = {
  efectivo:        'Efectivo',
  transferencia:   'Transferencia',
  tarjeta_debito:  'T. Débito',
  tarjeta_credito: 'T. Crédito',
}

interface Props {
  ordenes: OrdenRow[]
  isDireccion: boolean
  sucursales: { id: string; nombre: string }[]
}

export function CancelacionesList({ ordenes, isDireccion, sucursales }: Props) {
  const [q, setQ]                   = useState('')
  const [sucursalFiltro, setSucursalFiltro] = useState('')

  const filtradas = useMemo(() => {
    let result = ordenes

    if (sucursalFiltro) {
      result = result.filter(o => o.sucursal_nombre === sucursalFiltro)
    }

    const lq = q.toLowerCase().trim()
    if (lq) {
      result = result.filter(o => {
        const factura = o.invoice_serie && o.invoice_folio != null
          ? `${o.invoice_serie}-${o.invoice_folio}`.toLowerCase()
          : ''
        return (
          o.folio_ticket?.toLowerCase().includes(lq) ||
          o.paciente_nombre.toLowerCase().includes(lq) ||
          factura.includes(lq)
        )
      })
    }

    return result
  }, [ordenes, q, sucursalFiltro])

  const fmtMoney = (n: number) =>
    n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row">
        {/* Buscador */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Buscar por folio, paciente o factura (serie-folio)…"
            className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-4 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Filtro por sucursal — solo dirección */}
        {isDireccion && sucursales.length > 0 && (
          <div className="flex items-center gap-2 sm:w-56">
            <Building2 className="h-4 w-4 shrink-0 text-gray-400" />
            <select
              value={sucursalFiltro}
              onChange={e => setSucursalFiltro(e.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 px-3 text-sm focus:border-blue-500 focus:outline-none"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map(s => (
                <option key={s.id} value={s.nombre}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {filtradas.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">
          {q || sucursalFiltro ? 'Sin resultados para tu búsqueda.' : 'No hay órdenes en el rango seleccionado.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 text-left">Folio</th>
                <th className="px-4 py-3 text-left">Fecha</th>
                {isDireccion && (
                  <th className="px-4 py-3 text-left">Sucursal</th>
                )}
                <th className="px-4 py-3 text-left">Paciente</th>
                <th className="px-4 py-3 text-left">Pago</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-center">Estado</th>
                <th className="px-4 py-3 text-center">Factura</th>
                <th className="px-4 py-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtradas.map(o => {
                const canCancelOrden = o.estado !== 'cancelado'
                const canCancelCFDI  = !!o.invoice_id && o.invoice_status !== 'cancelled'
                const showCFDIOnly   = o.estado === 'cancelado' && canCancelCFDI

                return (
                  <tr key={o.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">
                      {o.folio_ticket ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{o.fecha}</td>
                    {isDireccion && (
                      <td className="px-4 py-3 text-gray-600 text-xs">{o.sucursal_nombre}</td>
                    )}
                    <td className="px-4 py-3 font-medium">{o.paciente_nombre}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {METODO_LABEL[o.metodo_pago ?? ''] ?? o.metodo_pago ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      ${fmtMoney(Number(o.total))}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${ESTADO_BADGE[o.estado] ?? 'bg-gray-100 text-gray-600'}`}>
                        {o.estado.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {o.invoice_id ? (
                        <div className="flex flex-col items-center gap-0.5">
                          {o.invoice_serie && o.invoice_folio != null && (
                            <span className="font-mono text-xs font-semibold text-indigo-700">
                              {o.invoice_serie}-{o.invoice_folio}
                            </span>
                          )}
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            o.invoice_status === 'cancelled'
                              ? 'bg-red-100 text-red-700'
                              : o.invoice_status === 'error'
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}>
                            {o.invoice_status === 'cancelled' ? 'Cancelada'
                              : o.invoice_status === 'error' ? 'Error'
                              : 'Timbrada'}
                          </span>
                          {o.global_invoice_id && (
                            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">
                              Global · {o.tickets_vinculados} ticket{o.tickets_vinculados === 1 ? '' : 's'}
                            </span>
                          )}
                          <SatStatusButton invoiceId={o.invoice_id} />
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">No</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link
                          href={`/recepcion/${o.id}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-gray-500 hover:bg-gray-100"
                        >
                          <Eye className="h-3 w-3" />
                          Ver
                        </Link>
                        {canCancelOrden && (
                          <CancelOrdenButton
                            ordenId={o.id}
                            folioTicket={o.folio_ticket}
                            total={Number(o.total)}
                            hasFactura={!!o.invoice_id && o.invoice_status !== 'cancelled'}
                            esFacturaGlobal={!!o.global_invoice_id}
                            ticketsVinculados={o.tickets_vinculados}
                          />
                        )}
                        {showCFDIOnly && (
                          <CancelOrdenButton
                            ordenId={o.id}
                            folioTicket={o.folio_ticket}
                            total={Number(o.total)}
                            hasFactura={true}
                            cfdiOnly={true}
                            esFacturaGlobal={!!o.global_invoice_id}
                            ticketsVinculados={o.tickets_vinculados}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
