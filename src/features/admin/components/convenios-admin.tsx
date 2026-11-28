'use client'

import { useState } from 'react'
import { Plus, Pencil, Trash2, Loader2, X, Tag } from 'lucide-react'

interface Convenio {
  id: string
  nombre: string
  descuento_porcentaje: number
}

type Form = { id?: string; nombre: string; descuento_porcentaje: string }
const EMPTY: Form = { nombre: '', descuento_porcentaje: '' }

export function ConveniosAdmin({ initial }: { initial: Convenio[] }) {
  const [convenios, setConvenios]   = useState<Convenio[]>(initial)
  const [modal, setModal]           = useState<Form | null>(null)
  const [saving, setSaving]         = useState(false)
  const [error, setError]           = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const openNew  = () => { setModal({ ...EMPTY }); setError(null) }
  const openEdit = (c: Convenio) => {
    setModal({ id: c.id, nombre: c.nombre, descuento_porcentaje: String(c.descuento_porcentaje) })
    setError(null)
  }

  const handleSave = async () => {
    if (!modal) return
    setSaving(true); setError(null)
    try {
      const res  = await fetch('/api/convenios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id:                   modal.id,
          nombre:               modal.nombre,
          descuento_porcentaje: modal.descuento_porcentaje,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Error al guardar'); return }

      setConvenios(prev =>
        modal.id ? prev.map(c => c.id === data.id ? data : c) : [data, ...prev]
      )
      setModal(null)
    } catch { setError('Error de conexión') }
    finally { setSaving(false) }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('¿Desactivar este convenio?')) return
    setDeletingId(id)
    try {
      await fetch(`/api/convenios?id=${id}`, { method: 'DELETE' })
      setConvenios(prev => prev.filter(c => c.id !== id))
    } finally { setDeletingId(null) }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{convenios.length} convenio{convenios.length !== 1 ? 's' : ''}</p>
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" />
          Nuevo convenio
        </button>
      </div>

      {/* Tabla */}
      {convenios.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 p-12 text-center text-gray-400">
          No hay convenios registrados. Crea el primero.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Convenio</th>
                <th className="px-4 py-3 text-center font-medium text-gray-500">Descuento</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {convenios.map(c => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">
                    <span className="inline-flex items-center gap-2">
                      <Tag className="h-4 w-4 text-blue-400" />
                      {c.nombre}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="inline-flex items-center rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-700">
                      {Number(c.descuento_porcentaje).toFixed(0)}% off
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => openEdit(c)}
                        className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-blue-600"
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(c.id)}
                        disabled={deletingId === c.id}
                        className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-red-600 disabled:opacity-40"
                        title="Desactivar"
                      >
                        {deletingId === c.id
                          ? <Loader2 className="h-4 w-4 animate-spin" />
                          : <Trash2 className="h-4 w-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-base font-semibold text-gray-900">
                {modal.id ? 'Editar convenio' : 'Nuevo convenio'}
              </h2>
              <button onClick={() => setModal(null)} className="rounded p-1 text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div>
                <label className="block text-sm font-medium text-gray-700">Nombre del convenio *</label>
                <input
                  type="text"
                  value={modal.nombre}
                  onChange={e => setModal(m => m && ({ ...m, nombre: e.target.value }))}
                  placeholder="Ej. IMSS, Seguro Popular, Empresa XYZ"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Factor de descuento (%)*</label>
                <div className="relative mt-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={modal.descuento_porcentaje}
                    onChange={e => setModal(m => m && ({ ...m, descuento_porcentaje: e.target.value }))}
                    placeholder="0.00"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 pr-8 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <span className="absolute right-3 top-2 text-sm text-gray-400">%</span>
                </div>
                <p className="mt-1 text-xs text-gray-400">
                  {modal.descuento_porcentaje
                    ? `Ejemplo: orden de $1,000 → descuento $${(1000 * Number(modal.descuento_porcentaje) / 100).toFixed(2)}`
                    : 'Ingresa un valor entre 0 y 100'}
                </p>
              </div>

              {error && (
                <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
              )}
            </div>

            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button
                onClick={() => setModal(null)}
                disabled={saving}
                className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {modal.id ? 'Guardar cambios' : 'Crear convenio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
