'use client'

import { useState, useTransition } from 'react'
import { ArrowDownCircle, ArrowUpCircle, Printer } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import { getMovimientoById } from '@/actions/inventario'
import { FormatoMovimiento } from './formato-movimiento'
import type { InventarioMovimiento } from '@/shared/types/database'

interface Props { movimientos: InventarioMovimiento[] }

export function MovimientosList({ movimientos }: Props) {
  const [formatoMov, setFormatoMov] = useState<InventarioMovimiento | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [isPending, start] = useTransition()

  function handleImprimir(id: string) {
    setLoadingId(id)
    start(async () => {
      const mov = await getMovimientoById(id)
      setLoadingId(null)
      if (mov) setFormatoMov(mov as InventarioMovimiento)
    })
  }

  if (movimientos.length === 0) {
    return (
      <div className="text-center py-12 text-gray-400">
        <p>No hay movimientos registrados</p>
      </div>
    )
  }

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
              <th className="px-4 py-3 text-left">Fecha</th>
              <th className="px-4 py-3 text-left">Insumo</th>
              <th className="px-4 py-3 text-left hidden md:table-cell">Almacén</th>
              <th className="px-4 py-3 text-left">Concepto</th>
              <th className="px-4 py-3 text-right">Cantidad</th>
              <th className="px-4 py-3 text-right hidden sm:table-cell">Costo total</th>
              <th className="px-4 py-3 text-left hidden lg:table-cell">Entrega / Recibe</th>
              <th className="px-4 py-3 text-center">Formato</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {movimientos.map(m => (
              <tr key={m.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                  {format(new Date(m.fecha), 'd MMM yy', { locale: es })}
                </td>
                <td className="px-4 py-3 font-medium text-gray-900">{m.insumo_nombre}</td>
                <td className="px-4 py-3 hidden md:table-cell text-gray-500">{m.sucursal_nombre}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    {m.tipo === 'entrada'
                      ? <ArrowDownCircle className="h-3.5 w-3.5 text-green-500 shrink-0" />
                      : <ArrowUpCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />}
                    <span className={cn('text-xs font-medium',
                      m.tipo === 'entrada' ? 'text-green-700' : 'text-red-700')}>
                      {m.concepto.replace(/_/g, ' ')}
                    </span>
                  </div>
                </td>
                <td className={cn('px-4 py-3 text-right font-semibold',
                  m.tipo === 'entrada' ? 'text-green-700' : 'text-red-700')}>
                  {m.tipo === 'entrada' ? '+' : '-'}{Number(m.cantidad).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right hidden sm:table-cell text-gray-500">
                  {m.costo_total ? `$${Number(m.costo_total).toFixed(2)}` : '—'}
                </td>
                <td className="px-4 py-3 hidden lg:table-cell">
                  {(m.entrega_nombre || m.recibe_nombre) ? (
                    <div className="text-xs text-gray-500 space-y-0.5">
                      {m.entrega_nombre && <p><span className="font-medium text-gray-700">Entrega:</span> {m.entrega_nombre}</p>}
                      {m.recibe_nombre  && <p><span className="font-medium text-gray-700">Recibe:</span> {m.recibe_nombre}</p>}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-300">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-center">
                  <button
                    onClick={() => handleImprimir(m.id)}
                    disabled={loadingId === m.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600 transition-colors disabled:opacity-40"
                    title="Ver e imprimir formato"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Imprimir</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Formato de impresión */}
      {formatoMov && (
        <FormatoMovimiento
          movimientos={[formatoMov]}
          onClose={() => setFormatoMov(null)}
        />
      )}
    </>
  )
}
