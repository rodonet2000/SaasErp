'use client'

import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, Loader2, TicketCheck, FileText, Star, ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/shared/lib/utils'

interface SerieFolio {
  id: string
  sucursal_id: string
  sucursal_nombre: string
  serie: string
  tipo: 'ticket' | 'factura'
  ultimo_folio: number
  is_default: boolean
  is_active: boolean
}

interface Sucursal {
  id: string
  nombre: string
}

const EMPTY_FORM = {
  id: '',
  sucursal_id: '',
  serie: '',
  tipo: 'ticket' as 'ticket' | 'factura',
  ultimo_folio: 0,
  is_default: false,
  is_active: true,
}

export function SeriesAdmin({ sucursales }: { sucursales: Sucursal[] }) {
  const [series, setSeries] = useState<SerieFolio[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())

  useEffect(() => { fetchSeries() }, [])

  async function fetchSeries() {
    setLoading(true)
    const res = await fetch('/api/admin/series')
    if (res.ok) {
      const data: SerieFolio[] = await res.json()
      setSeries(data)
      // Expand all groups by default
      const groups = new Set(data.map(s => s.sucursal_id))
      setExpandedGroups(groups)
    }
    setLoading(false)
  }

  function openNew() {
    setForm({ ...EMPTY_FORM, sucursal_id: sucursales[0]?.id ?? '' })
    setError('')
    setShowForm(true)
  }

  function openEdit(s: SerieFolio) {
    setForm({
      id:           s.id,
      sucursal_id:  s.sucursal_id,
      serie:        s.serie,
      tipo:         s.tipo,
      ultimo_folio: s.ultimo_folio,
      is_default:   s.is_default,
      is_active:    s.is_active,
    })
    setError('')
    setShowForm(true)
  }

  async function handleSave() {
    if (!form.sucursal_id) { setError('Selecciona una sucursal'); return }
    if (!form.serie.trim()) { setError('La serie es requerida'); return }

    setSaving(true)
    setError('')
    const method = form.id ? 'PUT' : 'POST'
    const res = await fetch('/api/admin/series', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    setSaving(false)

    if (!res.ok) { setError(data.error ?? 'Error al guardar'); return }

    setShowForm(false)
    fetchSeries()
  }

  async function handleDelete(id: string, serie: string) {
    if (!confirm(`¿Eliminar la serie "${serie}"? Esta acción no se puede deshacer.`)) return
    setDeletingId(id)
    await fetch(`/api/admin/series?id=${id}`, { method: 'DELETE' })
    setDeletingId(null)
    fetchSeries()
  }

  function toggleGroup(sucursalId: string) {
    setExpandedGroups(prev => {
      const next = new Set(prev)
      next.has(sucursalId) ? next.delete(sucursalId) : next.add(sucursalId)
      return next
    })
  }

  // Agrupar por sucursal
  const grouped = series.reduce<Record<string, SerieFolio[]>>((acc, s) => {
    if (!acc[s.sucursal_id]) acc[s.sucursal_id] = []
    acc[s.sucursal_id].push(s)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">
          Configura las series de folios por sucursal. Cada sucursal puede tener una serie para tickets y otra para facturas.
        </p>
        <button
          onClick={openNew}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600"
        >
          <Plus className="h-4 w-4" />
          Nueva Serie
        </button>
      </div>

      {/* Lista */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      ) : series.length === 0 ? (
        <div className="rounded-lg border-2 border-dashed border-gray-200 py-16 text-center">
          <TicketCheck className="mx-auto h-10 w-10 text-gray-300" />
          <p className="mt-3 text-sm font-medium text-gray-500">No hay series configuradas</p>
          <p className="mt-1 text-xs text-gray-400">Agrega una serie para comenzar a generar folios</p>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([sucursalId, items]) => {
            const nombre = items[0].sucursal_nombre
            const expanded = expandedGroups.has(sucursalId)
            return (
              <div key={sucursalId} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                {/* Group header */}
                <button
                  onClick={() => toggleGroup(sucursalId)}
                  className="flex w-full items-center justify-between px-5 py-3 text-left hover:bg-gray-50"
                >
                  <span className="font-semibold text-gray-800">{nombre}</span>
                  <div className="flex items-center gap-2 text-xs text-gray-400">
                    <span>{items.length} serie{items.length !== 1 ? 's' : ''}</span>
                    {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </div>
                </button>

                {expanded && (
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                      <tr>
                        <th className="px-5 py-2 text-left">Serie</th>
                        <th className="px-5 py-2 text-left">Tipo</th>
                        <th className="px-5 py-2 text-right">Último folio</th>
                        <th className="px-5 py-2 text-center">Default</th>
                        <th className="px-5 py-2 text-center">Activo</th>
                        <th className="px-5 py-2 w-20" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {items.map(s => (
                        <tr key={s.id} className={cn(!s.is_active && 'opacity-50')}>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              {s.tipo === 'factura'
                                ? <FileText className="h-4 w-4 text-blue-400 shrink-0" />
                                : <TicketCheck className="h-4 w-4 text-green-500 shrink-0" />
                              }
                              <span className="font-mono font-semibold text-gray-900">{s.serie}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <span className={cn(
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
                              s.tipo === 'factura'
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-green-50 text-green-700'
                            )}>
                              {s.tipo === 'factura' ? 'Factura' : 'Ticket'}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-gray-700">
                            {s.ultimo_folio.toLocaleString()}
                          </td>
                          <td className="px-5 py-3 text-center">
                            {s.is_default && (
                              <Star className="mx-auto h-4 w-4 fill-amber-400 text-amber-400" />
                            )}
                          </td>
                          <td className="px-5 py-3 text-center">
                            <span className={cn(
                              'inline-block h-2 w-2 rounded-full',
                              s.is_active ? 'bg-green-500' : 'bg-gray-300'
                            )} />
                          </td>
                          <td className="px-5 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => openEdit(s)}
                                className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                                title="Editar"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(s.id, s.serie)}
                                disabled={deletingId === s.id}
                                className="rounded p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                title="Eliminar"
                              >
                                {deletingId === s.id
                                  ? <Loader2 className="h-4 w-4 animate-spin" />
                                  : <Trash2 className="h-4 w-4" />
                                }
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
            <div className="border-b border-gray-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-gray-900">
                {form.id ? 'Editar Serie' : 'Nueva Serie'}
              </h2>
            </div>

            <div className="space-y-4 px-6 py-5">
              {error && (
                <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* Sucursal */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Sucursal <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.sucursal_id}
                  onChange={e => setForm(f => ({ ...f, sucursal_id: e.target.value }))}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  <option value="">Seleccionar...</option>
                  {sucursales.map(s => (
                    <option key={s.id} value={s.id}>{s.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Serie + Tipo en fila */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Serie <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.serie}
                    onChange={e => setForm(f => ({ ...f, serie: e.target.value.toUpperCase().slice(0, 10) }))}
                    placeholder="Ej: TKA, FA"
                    maxLength={10}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm font-mono uppercase focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                  <p className="mt-1 text-xs text-gray-400">Máximo 10 caracteres</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tipo <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.tipo}
                    onChange={e => setForm(f => ({ ...f, tipo: e.target.value as 'ticket' | 'factura' }))}
                    className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  >
                    <option value="ticket">Ticket</option>
                    <option value="factura">Factura</option>
                  </select>
                </div>
              </div>

              {/* Último folio */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Último folio emitido
                </label>
                <input
                  type="number"
                  value={form.ultimo_folio}
                  onChange={e => setForm(f => ({ ...f, ultimo_folio: Number(e.target.value) }))}
                  min={0}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                <p className="mt-1 text-xs text-gray-400">
                  El próximo folio será {form.ultimo_folio + 1}. Ajusta este valor para continuar una secuencia existente.
                </p>
              </div>

              {/* Checkboxes */}
              <div className="flex gap-6">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.is_default}
                    onChange={e => setForm(f => ({ ...f, is_default: e.target.checked }))}
                    className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                  />
                  <span className="text-sm text-gray-700">Serie por defecto</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
                    className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                  />
                  <span className="text-sm text-gray-700">Activa</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4">
              <button
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {form.id ? 'Guardar cambios' : 'Crear serie'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
