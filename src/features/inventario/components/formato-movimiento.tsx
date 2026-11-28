'use client'

import { useRef } from 'react'
import { Printer, X } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { InventarioMovimiento } from '@/shared/types/database'
import { APP_NAME } from '@/shared/lib/constants'

interface Props {
  movimientos: InventarioMovimiento[]
  onClose: () => void
}

const TIPO_LABEL: Record<string, string> = {
  'Compra':                 'ORDEN DE COMPRA / ENTRADA',
  'Ajuste_entrada':         'ENTRADA DE INVENTARIO',
  'Transferencia_entrada':  'TRANSFERENCIA RECIBIDA',
  'Consumo':                'SALIDA POR CONSUMO',
  'Merma':                  'SALIDA POR MERMA',
  'Ajuste_salida':          'AJUSTE DE INVENTARIO (SALIDA)',
  'Transferencia_salida':   'TRANSFERENCIA ENVIADA',
}

const TIPO_COLOR: Record<string, string> = {
  entrada: 'text-green-700 border-green-600',
  salida:  'text-red-700 border-red-600',
}

export function FormatoMovimiento({ movimientos: movs, onClose }: Props) {
  const printRef = useRef<HTMLDivElement>(null)
  const m = movs[0]

  function handlePrint() {
    window.print()
  }

  const titulo = TIPO_LABEL[m.concepto] ?? (m.tipo === 'entrada' ? 'ENTRADA DE INVENTARIO' : 'SALIDA DE INVENTARIO')
  const colorClass = TIPO_COLOR[m.tipo] ?? 'text-gray-700 border-gray-600'
  const fechaFmt = (() => {
    try { return format(new Date(m.fecha), "d 'de' MMMM 'de' yyyy", { locale: es }) } catch { return m.fecha }
  })()

  return (
    <>
      {/* Overlay solo en pantalla, no en impresión */}
      <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 overflow-y-auto print:hidden">
        <div className="w-full max-w-2xl bg-white rounded-xl shadow-2xl">
          {/* Acciones */}
          <div className="flex items-center justify-between border-b px-6 py-4 print:hidden">
            <h2 className="font-semibold text-gray-900">Vista previa del formato</h2>
            <div className="flex items-center gap-2">
              <button onClick={handlePrint}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
                <Printer className="h-4 w-4" /> Imprimir
              </button>
              <button onClick={onClose} className="rounded p-1.5 text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Formato imprimible */}
          <div ref={printRef} id="formato-imprimible" className="p-8 bg-white">
            <FormatoContenido
              titulo={titulo}
              colorClass={colorClass}
              movimiento={m}
              movimientos={movs}
              fechaFmt={fechaFmt}
            />
          </div>
        </div>
      </div>

      {/* Versión solo para impresión */}
      <div className="hidden print:block fixed inset-0 bg-white z-[9999] p-10">
        <FormatoContenido
          titulo={titulo}
          colorClass={colorClass}
          movimiento={m}
          movimientos={movs}
          fechaFmt={fechaFmt}
        />
      </div>
    </>
  )
}

function FormatoContenido({ titulo, colorClass, movimiento: m, movimientos: movs, fechaFmt }: {
  titulo: string
  colorClass: string
  movimiento: InventarioMovimiento
  movimientos: InventarioMovimiento[]
  fechaFmt: string
}) {
  const costoTotalGeneral = movs.reduce((sum, mov) => {
    const ct = mov.costo_total ? Number(mov.costo_total) : (mov.costo_unitario ? Number(mov.costo_unitario) * Number(mov.cantidad) : 0)
    return sum + ct
  }, 0)
  return (
    <div className="font-sans text-gray-900 text-sm">
      {/* Encabezado */}
      <div className="flex items-start justify-between mb-6 pb-4 border-b-2 border-gray-800">
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wide">{APP_NAME}</p>
          <h1 className={`text-xl font-bold mt-1 ${colorClass.split(' ')[0]}`}>{titulo}</h1>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">Folio</p>
          <p className="font-mono font-bold text-gray-700 text-sm">{m.id.slice(0, 8).toUpperCase()}</p>
          <p className="text-xs text-gray-500 mt-1">Fecha</p>
          <p className="font-semibold text-gray-800">{fechaFmt}</p>
        </div>
      </div>

      {/* Info de almacenes */}
      <div className="grid grid-cols-2 gap-6 mb-6">
        <div className="rounded-lg border border-gray-200 p-3">
          <p className="text-xs font-semibold uppercase text-gray-500 mb-1">
            {m.tipo === 'entrada' ? 'Almacén de destino' : 'Almacén de origen'}
          </p>
          <p className="font-semibold text-gray-900">{m.sucursal_nombre ?? '—'}</p>
        </div>
        {m.sucursal_destino_nombre && (
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs font-semibold uppercase text-gray-500 mb-1">Almacén de destino</p>
            <p className="font-semibold text-gray-900">{m.sucursal_destino_nombre}</p>
          </div>
        )}
        {m.concepto && !m.sucursal_destino_nombre && (
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs font-semibold uppercase text-gray-500 mb-1">Concepto</p>
            <p className="font-semibold text-gray-900">{m.concepto.replace(/_/g, ' ')}</p>
          </div>
        )}
      </div>

      {/* Tabla de insumos */}
      <table className="w-full mb-6 text-sm">
        <thead>
          <tr className="bg-gray-800 text-white">
            <th className="px-3 py-2 text-left font-semibold">Insumo / Material</th>
            <th className="px-3 py-2 text-center font-semibold">U.M.</th>
            <th className="px-3 py-2 text-right font-semibold">Cantidad</th>
            <th className="px-3 py-2 text-right font-semibold">Costo Unit.</th>
            <th className="px-3 py-2 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {movs.map(mov => {
            const ct = mov.costo_total ? Number(mov.costo_total) : (mov.costo_unitario ? Number(mov.costo_unitario) * Number(mov.cantidad) : null)
            return (
              <tr key={mov.id} className="border-b border-gray-200">
                <td className="px-3 py-3 font-medium">{mov.insumo_nombre ?? '—'}</td>
                <td className="px-3 py-3 text-center text-gray-600">{mov.insumo_unidad ?? '—'}</td>
                <td className="px-3 py-3 text-right font-semibold">
                  {Number(mov.cantidad).toFixed(2)}
                </td>
                <td className="px-3 py-3 text-right text-gray-600">
                  {mov.costo_unitario ? `$${Number(mov.costo_unitario).toFixed(2)}` : '—'}
                </td>
                <td className="px-3 py-3 text-right font-bold">
                  {ct ? `$${ct.toFixed(2)}` : '—'}
                </td>
              </tr>
            )
          })}
          {/* Fila de totales */}
          <tr className="bg-gray-50 border-t-2 border-gray-300">
            <td colSpan={2} className="px-3 py-2" />
            <td className="px-3 py-2 text-right text-xs font-semibold text-gray-500 uppercase">Total</td>
            <td className="px-3 py-2" />
            <td className="px-3 py-2 text-right font-bold text-gray-900">
              {costoTotalGeneral ? `$${costoTotalGeneral.toFixed(2)}` : '—'}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Notas */}
      {m.notas && (
        <div className="mb-6 rounded-lg border border-gray-200 p-3">
          <p className="text-xs font-semibold uppercase text-gray-500 mb-1">Notas / Observaciones</p>
          <p className="text-gray-700">{m.notas}</p>
        </div>
      )}

      {/* Área de firmas */}
      <div className="grid grid-cols-2 gap-12 mt-8 pt-4">
        <div>
          <div className="border-t-2 border-gray-800 pt-2">
            <p className="font-semibold text-center text-gray-800">
              {m.entrega_nombre || 'Entregó'}
            </p>
            <p className="text-xs text-center text-gray-500 mt-0.5">Nombre y firma de quien entrega</p>
          </div>
        </div>
        <div>
          <div className="border-t-2 border-gray-800 pt-2">
            <p className="font-semibold text-center text-gray-800">
              {m.recibe_nombre || 'Recibió'}
            </p>
            <p className="text-xs text-center text-gray-500 mt-0.5">Nombre y firma de quien recibe</p>
          </div>
        </div>
      </div>

      {/* Pie de página */}
      <div className="mt-8 pt-3 border-t border-gray-200 text-center">
        <p className="text-xs text-gray-400">
          {APP_NAME} · Movimiento de inventario · Folio {m.id.slice(0, 8).toUpperCase()} · {fechaFmt}
        </p>
        <p className="text-xs text-gray-400 mt-0.5">
          Registrado por: {m.registrado_por_nombre ?? 'Sistema'}
        </p>
      </div>
    </div>
  )
}
