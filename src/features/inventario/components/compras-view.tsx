'use client'

import { useState, useTransition } from 'react'
import {
  Plus, X, Save, Loader2, ChevronDown, CheckCircle2,
  Package, Truck, FileText, Eye
} from 'lucide-react'
import {
  createOrdenCompra, aprobarOrdenCompra, recibirOrdenCompra, cancelarOrdenCompra, getOrdenCompra
} from '@/actions/inventario'
import { ESTADOS_ORDEN_COMPRA } from '@/shared/lib/constants'
import { cn } from '@/shared/lib/utils'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { OrdenCompra, OrdenCompraItem, Proveedor, Insumo, Sucursal } from '@/shared/types/database'

interface Props {
  ordenes: OrdenCompra[]
  proveedores: Proveedor[]
  insumos: Insumo[]
  sucursales: Sucursal[]
  onRefresh: () => void
}

interface LineaItem { insumo_id: string; cantidad_pedida: string; precio_unitario: string }

export function ComprasView({ ordenes: initial, proveedores, insumos, sucursales, onRefresh }: Props) {
  const [ordenes, setOrdenes] = useState(initial)
  const [showNueva, setShowNueva] = useState(false)
  const [detalle, setDetalle] = useState<{ orden: OrdenCompra; items: OrdenCompraItem[] } | null>(null)
  const [recepciones, setRecepciones] = useState<Record<string, string>>({})
  const [isPending, start] = useTransition()
  const [error, setError] = useState('')

  // Form nueva orden
  const [proveedorId, setProveedorId] = useState('')
  const [sucursalId, setSucursalId] = useState(sucursales.find(s => s.es_almacen_central)?.id ?? '')
  const [fechaEsperada, setFechaEsperada] = useState('')
  const [notas, setNotas] = useState('')
  const [lineas, setLineas] = useState<LineaItem[]>([{ insumo_id: '', cantidad_pedida: '1', precio_unitario: '0' }])

  async function reload() {
    const res = await fetch('/api/inventario/ordenes-compra')
    if (res.ok) setOrdenes(await res.json())
  }

  function agregarLinea() {
    setLineas(l => [...l, { insumo_id: '', cantidad_pedida: '1', precio_unitario: '0' }])
  }

  function removeLinea(i: number) {
    setLineas(l => l.filter((_, idx) => idx !== i))
  }

  const totalCalculado = lineas.reduce((s, l) =>
    s + (parseFloat(l.cantidad_pedida) || 0) * (parseFloat(l.precio_unitario) || 0), 0)

  function handleCrear() {
    start(async () => {
      setError('')
      const items = lineas
        .filter(l => l.insumo_id && parseFloat(l.cantidad_pedida) > 0)
        .map(l => ({
          insumo_id: l.insumo_id,
          cantidad_pedida: parseFloat(l.cantidad_pedida),
          precio_unitario: parseFloat(l.precio_unitario) || 0
        }))
      const result = await createOrdenCompra({ proveedor_id: proveedorId, sucursal_id: sucursalId, fecha_esperada: fechaEsperada || undefined, notas: notas || undefined, items })
      if (result && 'error' in result) { setError(result.error ?? ''); return }
      setShowNueva(false)
      setLineas([{ insumo_id: '', cantidad_pedida: '1', precio_unitario: '0' }])
      await reload(); onRefresh()
    })
  }

  function handleAprobar(id: string) {
    start(async () => { await aprobarOrdenCompra(id); await reload(); onRefresh() })
  }

  function handleCancelar(id: string) {
    if (!confirm('¿Cancelar esta orden?')) return
    start(async () => { await cancelarOrdenCompra(id); await reload(); onRefresh() })
  }

  async function abrirDetalle(id: string) {
    const data = await getOrdenCompra(id)
    if (data) { setDetalle(data); setRecepciones({}) }
  }

  function handleRecibir() {
    if (!detalle) return
    start(async () => {
      const recs = detalle.items
        .filter(i => recepciones[i.id] && parseFloat(recepciones[i.id]) > 0)
        .map(i => ({ item_id: i.id, cantidad_recibida: parseFloat(recepciones[i.id]) }))
      const result = await recibirOrdenCompra(detalle.orden.id, recs)
      if (result && 'error' in result) { setError(result.error ?? ''); return }
      setDetalle(null); await reload(); onRefresh()
    })
  }

  const getEstado = (v: string) => ESTADOS_ORDEN_COMPRA.find(e => e.value === v) ?? ESTADOS_ORDEN_COMPRA[0]

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setShowNueva(true)} className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
          <Plus className="h-4 w-4" /> Nueva orden de compra
        </button>
      </div>

      {/* Lista de órdenes */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
              <th className="px-4 py-3 text-left">Folio</th>
              <th className="px-4 py-3 text-left">Proveedor</th>
              <th className="px-4 py-3 text-left hidden md:table-cell">Almacén</th>
              <th className="px-4 py-3 text-left hidden sm:table-cell">Fecha</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3 text-center">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {ordenes.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-10 text-gray-400">
                <Package className="h-8 w-8 mx-auto mb-2 opacity-30" />
                Sin órdenes de compra
              </td></tr>
            ) : ordenes.map(oc => {
              const est = getEstado(oc.estado)
              return (
                <tr key={oc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-gray-700">{oc.folio}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">{oc.proveedor_nombre}</td>
                  <td className="px-4 py-3 hidden md:table-cell text-gray-500">{oc.sucursal_nombre}</td>
                  <td className="px-4 py-3 hidden sm:table-cell text-gray-500">
                    {format(new Date(oc.fecha_emision), 'd MMM yy', { locale: es })}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-gray-900">${Number(oc.total).toFixed(2)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium', est.color)}>
                      {est.label}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => abrirDetalle(oc.id)} className="rounded p-1 text-gray-400 hover:text-brand-600" title="Ver detalle">
                        <Eye className="h-4 w-4" />
                      </button>
                      {oc.estado === 'borrador' && (
                        <button onClick={() => handleAprobar(oc.id)} className="rounded px-2 py-1 text-xs bg-blue-50 text-blue-600 hover:bg-blue-100 font-medium">
                          Aprobar
                        </button>
                      )}
                      {['aprobada', 'recibida_parcial'].includes(oc.estado) && (
                        <button onClick={() => abrirDetalle(oc.id)} className="rounded px-2 py-1 text-xs bg-green-50 text-green-600 hover:bg-green-100 font-medium">
                          Recibir
                        </button>
                      )}
                      {['borrador', 'aprobada'].includes(oc.estado) && (
                        <button onClick={() => handleCancelar(oc.id)} className="rounded px-2 py-1 text-xs bg-red-50 text-red-600 hover:bg-red-100 font-medium">
                          Cancelar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Modal nueva orden */}
      {showNueva && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white shadow-2xl my-4">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                <FileText className="h-5 w-5 text-brand-500" /> Nueva orden de compra
              </h2>
              <button onClick={() => setShowNueva(false)} className="rounded p-1 text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Proveedor *</label>
                  <select value={proveedorId} onChange={e => setProveedorId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                    <option value="">Seleccionar proveedor...</option>
                    {proveedores.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Almacén destino *</label>
                  <select value={sucursalId} onChange={e => setSucursalId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                    {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐' : ''}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Fecha esperada</label>
                  <input type="date" value={fechaEsperada} onChange={e => setFechaEsperada(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
                  <input value={notas} onChange={e => setNotas(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
              </div>

              {/* Líneas de insumos */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold uppercase text-gray-500">Insumos</p>
                  <button onClick={agregarLinea} className="flex items-center gap-1 text-xs text-brand-500 hover:text-brand-700">
                    <Plus className="h-3.5 w-3.5" /> Agregar insumo
                  </button>
                </div>
                <div className="space-y-2">
                  {lineas.map((l, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-5">
                        <select value={l.insumo_id} onChange={e => setLineas(ls => ls.map((x, j) => j === i ? { ...x, insumo_id: e.target.value } : x))}
                          className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-brand-500 focus:outline-none">
                          <option value="">Insumo...</option>
                          {insumos.filter(ins => ins.is_active).map(ins =>
                            <option key={ins.id} value={ins.id}>{ins.nombre} ({ins.unidad_medida})</option>)}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input type="number" min="0.001" step="0.001" placeholder="Cantidad" value={l.cantidad_pedida}
                          onChange={e => setLineas(ls => ls.map((x, j) => j === i ? { ...x, cantidad_pedida: e.target.value } : x))}
                          className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-brand-500 focus:outline-none" />
                      </div>
                      <div className="col-span-3">
                        <input type="number" min="0" step="0.01" placeholder="Precio unit." value={l.precio_unitario}
                          onChange={e => setLineas(ls => ls.map((x, j) => j === i ? { ...x, precio_unitario: e.target.value } : x))}
                          className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-xs focus:border-brand-500 focus:outline-none" />
                      </div>
                      <div className="col-span-1 flex justify-center">
                        {lineas.length > 1 && (
                          <button onClick={() => removeLinea(i)} className="rounded p-0.5 text-gray-300 hover:text-red-500">
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 text-right">
                  <p className="text-sm font-semibold text-gray-800">Total: <span className="text-brand-600">${totalCalculado.toFixed(2)}</span></p>
                </div>
              </div>

              {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button onClick={() => setShowNueva(false)} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">Cancelar</button>
              <button onClick={handleCrear} disabled={isPending}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Crear orden
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal detalle/recepción */}
      {detalle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl bg-white shadow-2xl my-4">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="font-semibold text-gray-900">{detalle.orden.folio}</h2>
                <p className="text-xs text-gray-500">{detalle.orden.proveedor_nombre} · {detalle.orden.sucursal_nombre}</p>
              </div>
              <button onClick={() => setDetalle(null)} className="rounded p-1 text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase">
                    <th className="pb-2 text-left">Insumo</th>
                    <th className="pb-2 text-right">Pedido</th>
                    <th className="pb-2 text-right">Recibido</th>
                    <th className="pb-2 text-right">Precio</th>
                    {['aprobada', 'recibida_parcial'].includes(detalle.orden.estado) && (
                      <th className="pb-2 text-right">Recibir ahora</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {detalle.items.map(item => (
                    <tr key={item.id}>
                      <td className="py-2 text-gray-900">{item.insumo_nombre} <span className="text-xs text-gray-400">({item.insumo_unidad})</span></td>
                      <td className="py-2 text-right text-gray-600">{Number(item.cantidad_pedida).toFixed(2)}</td>
                      <td className="py-2 text-right text-green-600 font-medium">{Number(item.cantidad_recibida).toFixed(2)}</td>
                      <td className="py-2 text-right text-gray-500">${Number(item.precio_unitario).toFixed(2)}</td>
                      {['aprobada', 'recibida_parcial'].includes(detalle.orden.estado) && (
                        <td className="py-2 text-right">
                          <input type="number" min="0" step="0.001" placeholder="0"
                            value={recepciones[item.id] ?? ''}
                            onChange={e => setRecepciones(r => ({ ...r, [item.id]: e.target.value }))}
                            className="w-20 rounded border border-gray-300 px-2 py-1 text-xs text-right focus:border-brand-500 focus:outline-none" />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button onClick={() => setDetalle(null)} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">Cerrar</button>
              {['aprobada', 'recibida_parcial'].includes(detalle.orden.estado) && (
                <button onClick={handleRecibir} disabled={isPending}
                  className="flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Confirmar recepción
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
