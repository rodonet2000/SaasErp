'use client'

import { useState, useTransition } from 'react'
import { Plus, Pencil, ToggleLeft, ToggleRight, Truck, Search, Loader2, Save, X } from 'lucide-react'
import { createProveedor, updateProveedor, toggleProveedor } from '@/actions/inventario'
import { cn } from '@/shared/lib/utils'
import type { Proveedor } from '@/shared/types/database'

interface Props { proveedores: Proveedor[] }

interface FormState {
  nombre: string; contacto: string; telefono: string; email: string; rfc: string; notas: string
}
const EMPTY: FormState = { nombre: '', contacto: '', telefono: '', email: '', rfc: '', notas: '' }

export function CatalogoProveedores({ proveedores: initial }: Props) {
  const [proveedores, setProveedores] = useState(initial)
  const [busq, setBusq]   = useState('')
  const [form, setForm]   = useState<FormState>(EMPTY)
  const [editId, setEditId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [isPending, start] = useTransition()

  const filtrados = proveedores.filter(p =>
    p.nombre.toLowerCase().includes(busq.toLowerCase()) ||
    (p.contacto ?? '').toLowerCase().includes(busq.toLowerCase())
  )

  async function reload() {
    const res = await fetch('/api/inventario/proveedores')
    if (res.ok) setProveedores(await res.json())
  }

  function abrirEditar(p: Proveedor) {
    setForm({ nombre: p.nombre, contacto: p.contacto ?? '', telefono: p.telefono ?? '',
      email: p.email ?? '', rfc: p.rfc ?? '', notas: p.notas ?? '' })
    setEditId(p.id); setError(''); setShowForm(true)
  }

  function handleGuardar() {
    start(async () => {
      const result = editId
        ? await updateProveedor(editId, form)
        : await createProveedor(form)
      if (result && 'error' in result) { setError(result.error ?? ''); return }
      setShowForm(false); await reload()
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input value={busq} onChange={e => setBusq(e.target.value)} placeholder="Buscar proveedor..."
            className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        </div>
        <button onClick={() => { setForm(EMPTY); setEditId(null); setError(''); setShowForm(true) }}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
          <Plus className="h-4 w-4" /> Nuevo proveedor
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 uppercase">
              <th className="px-4 py-3 text-left">Proveedor</th>
              <th className="px-4 py-3 text-left hidden md:table-cell">Contacto</th>
              <th className="px-4 py-3 text-left hidden sm:table-cell">Teléfono</th>
              <th className="px-4 py-3 text-left hidden lg:table-cell">RFC</th>
              <th className="px-4 py-3 text-center">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtrados.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-10 text-gray-400">
                <Truck className="h-8 w-8 mx-auto mb-2 opacity-30" />
                Sin proveedores registrados
              </td></tr>
            ) : filtrados.map(p => (
              <tr key={p.id} className={cn('hover:bg-gray-50', !p.is_active && 'opacity-50')}>
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{p.nombre}</p>
                  {p.email && <p className="text-xs text-gray-400">{p.email}</p>}
                </td>
                <td className="px-4 py-3 hidden md:table-cell text-gray-500">{p.contacto ?? '—'}</td>
                <td className="px-4 py-3 hidden sm:table-cell text-gray-500">{p.telefono ?? '—'}</td>
                <td className="px-4 py-3 hidden lg:table-cell text-gray-400 text-xs font-mono">{p.rfc ?? '—'}</td>
                <td className="px-4 py-3 text-center">
                  <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs font-medium',
                    p.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500')}>
                    {p.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => abrirEditar(p)} className="rounded p-1 text-gray-400 hover:text-brand-600 hover:bg-brand-50">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => start(async () => { await toggleProveedor(p.id); await reload() })}
                      className="rounded p-1 text-gray-400 hover:text-amber-600 hover:bg-amber-50">
                      {p.is_active ? <ToggleRight className="h-4 w-4 text-green-500" /> : <ToggleLeft className="h-4 w-4" />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="font-semibold text-gray-900">{editId ? 'Editar proveedor' : 'Nuevo proveedor'}</h2>
              <button onClick={() => setShowForm(false)} className="rounded p-1 text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Nombre *</label>
                  <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                {(['contacto', 'telefono', 'email', 'rfc'] as const).map(field => (
                  <div key={field}>
                    <label className="block text-xs font-medium text-gray-600 mb-1 capitalize">{field}</label>
                    <input value={form[field]} onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                  </div>
                ))}
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
                  <textarea value={form.notas} onChange={e => setForm(f => ({ ...f, notas: e.target.value }))}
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
