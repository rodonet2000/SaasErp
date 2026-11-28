'use client'

import { useState, useCallback } from 'react'
import { Search, Pencil, X, Save, Loader2, User } from 'lucide-react'
import { buscarPacientesAdmin, updatePaciente } from '@/actions/pacientes'
import { cn } from '@/shared/lib/utils'

interface Paciente {
  id: string
  nombre: string
  edad: number | null
  telefono: string | null
  email: string | null
  fecha_nacimiento: string | null
  created_at: string
}

interface FormEdit {
  id: string
  nombre: string
  telefono: string
  email: string
  edad: string
  fecha_nacimiento: string
}

export function PacientesAdmin() {
  const [search,     setSearch]     = useState('')
  const [resultados, setResultados] = useState<Paciente[]>([])
  const [buscando,   setBuscando]   = useState(false)
  const [buscado,    setBuscado]    = useState(false)
  const [editando,   setEditando]   = useState<FormEdit | null>(null)
  const [saving,     setSaving]     = useState(false)
  const [exito,      setExito]      = useState<string | null>(null)
  const [error,      setError]      = useState<string | null>(null)

  const handleBuscar = useCallback(async () => {
    setBuscando(true)
    setExito(null)
    setError(null)
    const rows = await buscarPacientesAdmin(search)
    setResultados(rows as Paciente[])
    setBuscado(true)
    setBuscando(false)
  }, [search])

  function abrirEditar(p: Paciente) {
    setEditando({
      id:               p.id,
      nombre:           p.nombre,
      telefono:         p.telefono ?? '',
      email:            p.email ?? '',
      edad:             p.edad?.toString() ?? '',
      fecha_nacimiento: p.fecha_nacimiento ?? '',
    })
    setExito(null)
    setError(null)
  }

  async function handleGuardar() {
    if (!editando) return
    if (!editando.nombre.trim()) { setError('El nombre es requerido'); return }
    setSaving(true)
    setError(null)
    const result = await updatePaciente(editando.id, {
      nombre:           editando.nombre.trim(),
      telefono:         editando.telefono || null,
      email:            editando.email    || null,
      edad:             editando.edad     ? parseInt(editando.edad) : null,
      fecha_nacimiento: editando.fecha_nacimiento || null,
    })
    if ('ok' in result) {
      // Actualizar en la lista local
      setResultados(prev => prev.map(p =>
        p.id === editando.id ? {
          ...p,
          nombre:           editando.nombre.trim(),
          telefono:         editando.telefono || null,
          email:            editando.email    || null,
          edad:             editando.edad ? parseInt(editando.edad) : null,
          fecha_nacimiento: editando.fecha_nacimiento || null,
        } : p
      ))
      setExito(`Paciente "${editando.nombre.trim()}" actualizado correctamente.`)
      setEditando(null)
    } else {
      setError(result.error ?? 'Error al guardar')
    }
    setSaving(false)
  }

  return (
    <div className="space-y-4">
      {/* Buscador */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleBuscar()}
            placeholder="Buscar por nombre de paciente..."
            className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <button
          onClick={handleBuscar}
          disabled={buscando}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
          {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Buscar
        </button>
      </div>

      {/* Mensajes */}
      {exito && (
        <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
          ✓ {exito}
        </div>
      )}

      {/* Vacío */}
      {buscado && resultados.length === 0 && !buscando && (
        <div className="rounded-lg border border-dashed border-gray-200 py-12 text-center text-sm text-gray-400">
          <User className="mx-auto mb-2 h-8 w-8 text-gray-300" />
          Sin pacientes para &ldquo;{search}&rdquo;
        </div>
      )}

      {/* Tabla */}
      {resultados.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2">
            <span className="text-xs text-gray-500 font-medium">
              {resultados.length} paciente{resultados.length !== 1 ? 's' : ''} encontrado{resultados.length !== 1 ? 's' : ''}
            </span>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left text-xs font-semibold text-gray-500">
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Teléfono</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Edad</th>
                <th className="px-4 py-3">Fecha Nac.</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {resultados.map(p => (
                <tr key={p.id} className={cn('hover:bg-gray-50/50', editando?.id === p.id && 'bg-blue-50/30')}>
                  <td className="px-4 py-2.5 font-medium text-gray-800">{p.nombre}</td>
                  <td className="px-4 py-2.5 text-gray-500">{p.telefono ?? '—'}</td>
                  <td className="px-4 py-2.5 text-gray-500">{p.email ?? '—'}</td>
                  <td className="px-4 py-2.5 text-gray-500 text-center">{p.edad ?? '—'}</td>
                  <td className="px-4 py-2.5 text-gray-500">{p.fecha_nacimiento ?? '—'}</td>
                  <td className="px-4 py-2.5">
                    <button
                      onClick={() => abrirEditar(p)}
                      className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-1 text-xs font-medium text-gray-600 hover:border-brand-300 hover:text-brand-600">
                      <Pencil className="h-3 w-3" /> Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de edición */}
      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-base font-semibold text-gray-900">Editar paciente</h2>
              <button onClick={() => { setEditando(null); setError(null) }}
                className="rounded p-1 text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nombre *</label>
                <input
                  type="text"
                  value={editando.nombre}
                  onChange={e => setEditando(f => f && ({ ...f, nombre: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Teléfono</label>
                  <input
                    type="tel"
                    value={editando.telefono}
                    onChange={e => setEditando(f => f && ({ ...f, telefono: e.target.value }))}
                    placeholder="10 dígitos"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Edad</label>
                  <input
                    type="number"
                    value={editando.edad}
                    onChange={e => setEditando(f => f && ({ ...f, edad: e.target.value }))}
                    min={0} max={130}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
                <input
                  type="email"
                  value={editando.email}
                  onChange={e => setEditando(f => f && ({ ...f, email: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Fecha de nacimiento</label>
                <input
                  type="date"
                  value={editando.fecha_nacimiento}
                  onChange={e => setEditando(f => f && ({ ...f, fecha_nacimiento: e.target.value }))}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
              </div>

              {error && (
                <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-600">{error}</p>
              )}
            </div>

            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button onClick={() => { setEditando(null); setError(null) }}
                className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">
                Cancelar
              </button>
              <button
                onClick={handleGuardar}
                disabled={saving}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Guardar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
