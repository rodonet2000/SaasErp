'use client'

import { useState, useTransition, useCallback } from 'react'
import { Plus, Pencil, ToggleLeft, ToggleRight, Package, Search, Loader2, Save, X } from 'lucide-react'
import { createInsumo, updateInsumo, toggleInsumo } from '@/actions/inventario'
import { UNIDADES_MEDIDA } from '@/shared/lib/constants'
import { cn } from '@/shared/lib/utils'
import type { Insumo } from '@/shared/types/database'

interface CatalogoInsumosProps { insumos: Insumo[] }

interface FormState {
  nombre: string; descripcion: string; unidad_medida: string
  cantidad_minima: string; costo_promedio: string; categoria: string; codigo: string
}

const EMPTY: FormState = {
  nombre: '', descripcion: '', unidad_medida: 'pieza',
  cantidad_minima: '0', costo_promedio: '0', categoria: '', codigo: ''
}

export function CatalogoInsumos({ insumos: initial }: CatalogoInsumosProps) {
  const [insumos, setInsumos] = useState(initial)
  const [busq, setBusq]       = useState('')
  const [form, setForm]       = useState<FormState>(EMPTY)
  const [editId, setEditId]   = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError]     = useState('')
  const [isPending, start]    = useTransition()

  const filtrados = insumos.filter(i =>
    i.nombre.toLowerCase().includes(busq.toLowerCase()) ||
    (i.categoria ?? '').toLowerCase().includes(busq.toLowerCase())
  )

  function abrirNuevo() {
    setForm(EMPTY); setEditId(null); setError(''); setShowForm(true)
  }

  function abrirEditar(i: Insumo) {
    setForm({
      nombre: i.nombre, descripcion: i.descripcion ?? '',
      unidad_medida: i.unidad_medida, cantidad_minima: String(i.cantidad_minima),
      costo_promedio: String(i.costo_promedio), categoria: i.categoria ?? '', codigo: i.codigo ?? ''
    })
    setEditId(i.id); setError(''); setShowForm(true)
  }

  const reload = useCallback(async () => {
    const res = await fetch('/api/inventario/insumos')
    if (res.ok) setInsumos(await res.json())
  }, [])

  function handleGuardar() {
    start(async () => {
      const data = {
        nombre: form.nombre, descripcion: form.descripcion, unidad_medida: form.unidad_medida,
        cantidad_minima: parseFloat(form.cantidad_minima) || 0,
        costo_promedio: parseFloat(form.costo_promedio) || 0,
        categoria: form.categoria, codigo: form.codigo
      }
      const result = editId ? await updateInsumo(editId, data) : await createInsumo(data)
      if (result && 'error' in result) { setError(result.error ?? ''); return }
      setShowForm(false)
      await reload()
    })
  }

  function handleToggle(id: string) {
    start(async () => { await toggleInsumo(id); await reload() })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input value={busq} onChange={e => setBusq(e.target.value)} placeholder="Buscar insumo o categoría..."
            className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        </div>
        <button onClick={abrirNuevo} className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
          <Plus className="h-4 w-4" /> Nuevo insumo
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
              <th className="px-4 py-3 text-left">Insumo</th>
              <th className="px-4 py-3 text-left hidden sm:table-cell">Categoría</th>
              <th className="px-4 py-3 text-left">U.M.</th>
              <th className="px-4 py-3 text-right">Stock mín.</th>
              <th className="px-4 py-3 text-right">Costo prom.</th>
              <th className="px-4 py-3 text-center">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtrados.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-10 text-gray-400">
                <Package className="h-8 w-8 mx-auto mb-2 opacity-30" />
                Sin insumos registrados
              </td></tr>
            ) : filtrados.map(i => (
              <tr key={i.id} className={cn('hover:bg-gray-50', !i.is_active && 'opacity-50')}>
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{i.nombre}</p>
                  {i.codigo && <p className="text-xs text-gray-400">{i.codigo}</p>}
                </td>
                <td className="px-4 py-3 hidden sm:table-cell text-gray-500">{i.categoria ?? '—'}</td>
                <td className="px-4 py-3 text-gray-600">{i.unidad_medida}</td>
                <td className="px-4 py-3 text-right text-gray-600">{Number(i.cantidad_minima).toFixed(1)}</td>
                <td className="px-4 py-3 text-right text-gray-600">${Number(i.costo_promedio).toFixed(2)}</td>
                <td className="px-4 py-3 text-center">
                  <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                    i.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500')}>
                    {i.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => abrirEditar(i)} className="rounded p-1 text-gray-400 hover:text-brand-600 hover:bg-brand-50">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleToggle(i.id)} className="rounded p-1 text-gray-400 hover:text-amber-600 hover:bg-amber-50">
                      {i.is_active ? <ToggleRight className="h-4 w-4 text-green-500" /> : <ToggleLeft className="h-4 w-4" />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal formulario */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="font-semibold text-gray-900">{editId ? 'Editar insumo' : 'Nuevo insumo'}</h2>
              <button onClick={() => setShowForm(false)} className="rounded p-1 text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Nombre *</label>
                  <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" placeholder="Nombre del insumo" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Unidad de medida *</label>
                  <select value={form.unidad_medida} onChange={e => setForm(f => ({ ...f, unidad_medida: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                    {UNIDADES_MEDIDA.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Categoría</label>
                  <input value={form.categoria} onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))}
                    placeholder="Ej: Reactivos, Papelería..."
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Stock mínimo</label>
                  <input type="number" min="0" step="0.001" value={form.cantidad_minima}
                    onChange={e => setForm(f => ({ ...f, cantidad_minima: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Costo promedio ($)</label>
                  <input type="number" min="0" step="0.01" value={form.costo_promedio}
                    onChange={e => setForm(f => ({ ...f, costo_promedio: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Código / SKU</label>
                  <input value={form.codigo} onChange={e => setForm(f => ({ ...f, codigo: e.target.value }))}
                    placeholder="Código interno (opcional)"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Descripción</label>
                  <textarea value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))}
                    rows={2} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none resize-none" />
                </div>
              </div>
              {error && <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button onClick={() => setShowForm(false)} className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">Cancelar</button>
              <button onClick={handleGuardar} disabled={isPending}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
