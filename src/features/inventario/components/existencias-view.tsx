'use client'

import { useState, useTransition } from 'react'
import {
  ArrowDownCircle, ArrowUpCircle, ArrowLeftRight,
  Loader2, Save, X, AlertTriangle, ChevronDown, User, Plus
} from 'lucide-react'
import { registrarMovimiento, getMovimientoById } from '@/actions/inventario'
import { CONCEPTOS_ENTRADA, CONCEPTOS_SALIDA } from '@/shared/lib/constants'
import { cn } from '@/shared/lib/utils'
import { FormatoMovimiento } from './formato-movimiento'
import type { InventarioExistencia, Insumo, Sucursal, InventarioMovimiento } from '@/shared/types/database'

interface Props {
  existencias: InventarioExistencia[]
  insumos: Insumo[]
  sucursales: Sucursal[]
  sucursalActual: string
  onSucursalChange: (id: string) => void
  onRefresh: () => void
}

type ModalTipo = 'entrada' | 'salida' | 'transferencia' | null

interface ItemLinea { insumo_id: string; cantidad: string; costo_unitario: string }

interface MovForm {
  items: ItemLinea[]; concepto: string
  notas: string; fecha: string
  sucursal_origen_id: string
  sucursal_destino_id: string
  entrega_nombre: string; recibe_nombre: string
}

const hoy = () => new Date().toISOString().slice(0, 10)
const itemVacio = (insumoId = ''): ItemLinea => ({ insumo_id: insumoId, cantidad: '', costo_unitario: '' })

export function ExistenciasView({ existencias, insumos, sucursales, sucursalActual, onSucursalChange, onRefresh }: Props) {
  const [modal, setModal] = useState<ModalTipo>(null)
  const [form, setForm] = useState<MovForm>({
    items: [itemVacio()], concepto: '', notas: '',
    fecha: hoy(), sucursal_origen_id: '', sucursal_destino_id: '', entrega_nombre: '', recibe_nombre: ''
  })
  const [error, setError] = useState('')
  const [isPending, start] = useTransition()
  const [formatoMovs, setFormatoMovs] = useState<InventarioMovimiento[] | null>(null)

  function abrirModal(tipo: ModalTipo, insumoId = '') {
    const concepto = tipo === 'entrada' ? 'Ajuste_entrada'
      : tipo === 'salida' ? 'Consumo'
      : 'Transferencia_salida'
    setForm({ items: [itemVacio(insumoId)], concepto, notas: '', fecha: hoy(), sucursal_origen_id: sucursalActual, sucursal_destino_id: '', entrega_nombre: '', recibe_nombre: '' })
    setError('')
    setModal(tipo)
  }

  function agregarItem() {
    setForm(f => ({ ...f, items: [...f.items, itemVacio()] }))
  }

  function removeItem(idx: number) {
    setForm(f => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))
  }

  function updateItem(idx: number, patch: Partial<ItemLinea>) {
    setForm(f => ({ ...f, items: f.items.map((it, i) => i === idx ? { ...it, ...patch } : it) }))
  }

  function handleGuardar() {
    start(async () => {
      const items = form.items
        .filter(it => it.insumo_id && parseFloat(it.cantidad) > 0)
        .map(it => ({
          insumo_id: it.insumo_id,
          cantidad: parseFloat(it.cantidad) || 0,
          costo_unitario: it.costo_unitario ? parseFloat(it.costo_unitario) : undefined,
        }))
      const data = {
        items,
        sucursal_id: form.sucursal_origen_id,
        tipo: (modal === 'salida' || modal === 'transferencia' ? 'salida' : 'entrada') as 'entrada' | 'salida',
        concepto: form.concepto,
        notas: form.notas || undefined,
        fecha: form.fecha,
        entrega_nombre: form.entrega_nombre || undefined,
        recibe_nombre: form.recibe_nombre || undefined,
        sucursal_destino_id: modal === 'transferencia' ? form.sucursal_destino_id : undefined,
      }
      const result = await registrarMovimiento(data)
      if (result && 'error' in result) { setError(result.error ?? ''); return }
      setModal(null)
      onRefresh()
      // Mostrar formato de impresión
      if (result && 'movimientoIds' in result && result.movimientoIds?.length) {
        const movs = await Promise.all(result.movimientoIds.map(id => getMovimientoById(id)))
        const validos = movs.filter((m): m is InventarioMovimiento => m !== null)
        if (validos.length) setFormatoMovs(validos)
      }
    })
  }

  const conceptosDisponibles = modal === 'entrada' ? CONCEPTOS_ENTRADA : CONCEPTOS_SALIDA

  return (
    <div className="space-y-4">
      {/* Filtro de almacén */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative">
          <select value={sucursalActual} onChange={e => onSucursalChange(e.target.value)}
            className="rounded-lg border border-gray-300 pl-3 pr-8 py-2 text-sm focus:border-brand-500 focus:outline-none appearance-none bg-white">
            <option value="">Todos los almacenes</option>
            {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐ Central' : ''}</option>)}
          </select>
          <ChevronDown className="absolute right-2 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
        </div>
        <div className="flex gap-2 ml-auto">
          <button onClick={() => abrirModal('entrada')} className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white hover:bg-green-700">
            <ArrowDownCircle className="h-4 w-4" /> Entrada
          </button>
          <button onClick={() => abrirModal('salida')} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700">
            <ArrowUpCircle className="h-4 w-4" /> Salida
          </button>
          <button onClick={() => abrirModal('transferencia')} className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <ArrowLeftRight className="h-4 w-4" /> Transferir
          </button>
        </div>
      </div>

      {/* Tabla de existencias */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
              <th className="px-4 py-3 text-left">Insumo</th>
              <th className="px-4 py-3 text-left hidden md:table-cell">Almacén</th>
              <th className="px-4 py-3 text-right">Existencia</th>
              <th className="px-4 py-3 text-right hidden sm:table-cell">Mínimo</th>
              <th className="px-4 py-3 text-right hidden sm:table-cell">U.M.</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {existencias.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-10 text-gray-400">
                No hay existencias registradas para este almacén
              </td></tr>
            ) : existencias.map(e => {
              const bajo = Number(e.cantidad) < Number(e.insumo_minimo ?? 0)
              return (
                <tr key={e.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {bajo && <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" aria-label="Stock bajo mínimo" />}
                      <p className={cn('font-medium', bajo ? 'text-amber-700' : 'text-gray-900')}>{e.insumo_nombre}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-gray-500">{e.sucursal_nombre}</td>
                  <td className={cn('px-4 py-3 text-right font-semibold', bajo ? 'text-amber-600' : 'text-gray-900')}>
                    {Number(e.cantidad).toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right hidden sm:table-cell text-gray-400">{Number(e.insumo_minimo ?? 0).toFixed(2)}</td>
                  <td className="px-4 py-3 text-right hidden sm:table-cell text-gray-400">{e.insumo_unidad}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => abrirModal('entrada', e.insumo_id)}
                        className="rounded p-1 text-gray-400 hover:text-green-600 hover:bg-green-50" title="Entrada">
                        <ArrowDownCircle className="h-4 w-4" />
                      </button>
                      <button onClick={() => abrirModal('salida', e.insumo_id)}
                        className="rounded p-1 text-gray-400 hover:text-red-600 hover:bg-red-50" title="Salida">
                        <ArrowUpCircle className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Modal de movimiento */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl">
            <div className={cn(
              'flex items-center justify-between border-b px-6 py-4',
              modal === 'entrada' && 'bg-green-50',
              modal === 'salida' && 'bg-red-50',
              modal === 'transferencia' && 'bg-blue-50',
            )}>
              <h2 className="font-semibold text-gray-900 flex items-center gap-2">
                {modal === 'entrada' && <><ArrowDownCircle className="h-5 w-5 text-green-600" /> Registrar Entrada</>}
                {modal === 'salida' && <><ArrowUpCircle className="h-5 w-5 text-red-600" /> Registrar Salida</>}
                {modal === 'transferencia' && <><ArrowLeftRight className="h-5 w-5 text-blue-600" /> Transferencia entre almacenes</>}
              </h2>
              <button onClick={() => setModal(null)} className="rounded p-1 text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-gray-600">Insumos *</label>
                  <button type="button" onClick={agregarItem}
                    className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
                    <Plus className="h-3.5 w-3.5" /> Agregar insumo
                  </button>
                </div>
                <div className="space-y-2">
                  {form.items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-6">
                        <select value={item.insumo_id} onChange={e => updateItem(idx, { insumo_id: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-2 py-2 text-xs focus:border-brand-500 focus:outline-none">
                          <option value="">Seleccionar insumo...</option>
                          {insumos.filter(i => i.is_active).map(i => <option key={i.id} value={i.id}>{i.nombre} ({i.unidad_medida})</option>)}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <input type="number" min="0.001" step="0.001" placeholder="Cantidad" value={item.cantidad}
                          onChange={e => updateItem(idx, { cantidad: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-2 py-2 text-xs focus:border-brand-500 focus:outline-none" />
                      </div>
                      <div className="col-span-2">
                        <input type="number" min="0" step="0.01" placeholder="Costo $" value={item.costo_unitario}
                          onChange={e => updateItem(idx, { costo_unitario: e.target.value })}
                          className="w-full rounded-lg border border-gray-300 px-2 py-2 text-xs focus:border-brand-500 focus:outline-none" />
                      </div>
                      <div className="col-span-1 flex justify-center">
                        {form.items.length > 1 && (
                          <button type="button" onClick={() => removeItem(idx)} className="rounded p-0.5 text-gray-300 hover:text-red-500">
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Concepto *</label>
                <select value={form.concepto} onChange={e => setForm(f => ({ ...f, concepto: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                  {conceptosDisponibles.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              {(modal === 'entrada' || modal === 'salida') && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    {modal === 'entrada' ? 'Almacén destino *' : 'Almacén origen *'}
                  </label>
                  <select value={form.sucursal_origen_id} onChange={e => setForm(f => ({ ...f, sucursal_origen_id: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                    <option value="">Seleccionar almacén...</option>
                    {sucursales.map(s =>
                      <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐ Central' : ''}</option>)}
                  </select>
                </div>
              )}
              {modal === 'transferencia' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Almacén origen *</label>
                    <select value={form.sucursal_origen_id} onChange={e => setForm(f => ({ ...f, sucursal_origen_id: e.target.value, sucursal_destino_id: f.sucursal_destino_id === e.target.value ? '' : f.sucursal_destino_id }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                      <option value="">Seleccionar almacén origen...</option>
                      {sucursales.filter(s => s.id !== form.sucursal_destino_id).map(s =>
                        <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐ Central' : ''}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Almacén destino *</label>
                    <select value={form.sucursal_destino_id} onChange={e => setForm(f => ({ ...f, sucursal_destino_id: e.target.value }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                      <option value="">Seleccionar almacén destino...</option>
                      {sucursales.filter(s => s.id !== form.sucursal_origen_id).map(s =>
                        <option key={s.id} value={s.id}>{s.nombre}{s.es_almacen_central ? ' ⭐ Central' : ''}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Fecha</label>
                  <input type="date" value={form.fecha} onChange={e => setForm(f => ({ ...f, fecha: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
                  <input value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
              </div>

              {/* Firmas */}
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-3 space-y-3">
                <p className="text-xs font-semibold text-gray-500 uppercase flex items-center gap-1">
                  <User className="h-3.5 w-3.5" /> Registro de responsables
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Entrega (nombre)</label>
                    <input value={form.entrega_nombre}
                      onChange={e => setForm(f => ({ ...f, entrega_nombre: e.target.value }))}
                      placeholder="Nombre de quien entrega"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Recibe (nombre)</label>
                    <input value={form.recibe_nombre}
                      onChange={e => setForm(f => ({ ...f, recibe_nombre: e.target.value }))}
                      placeholder="Nombre de quien recibe"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                  </div>
                </div>
              </div>

              {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button onClick={() => setModal(null)} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">Cancelar</button>
              <button onClick={handleGuardar} disabled={isPending}
                className={cn('flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50',
                  modal === 'entrada' ? 'bg-green-600 hover:bg-green-700'
                  : modal === 'salida' ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-blue-600 hover:bg-blue-700')}>
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Registrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Formato de impresión post-movimiento */}
      {formatoMovs && (
        <FormatoMovimiento
          movimientos={formatoMovs}
          onClose={() => setFormatoMovs(null)}
        />
      )}
    </div>
  )
}
