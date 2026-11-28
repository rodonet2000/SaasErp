'use client'

import { useState } from 'react'
import {
  Search, Trash2, Merge, AlertTriangle, Check, Loader2,
  BookOpen, ChevronDown, ChevronUp,
} from 'lucide-react'
import {
  buscarDoctoresParaBorrar, borrarDoctor,
  getDoctoresParaUnificar, unificarDoctores,
  getBitacora,
} from '@/actions/coordinador'
import { formatDate } from '@/shared/lib/utils'
import { cn } from '@/shared/lib/utils'

interface DoctorBorrar {
  id: string; nombre: string; telefono: string | null; email: string | null
  especialidad: string; total_ordenes: number; ultima_orden: string | null
}
interface Doctor {
  id: string; nombre: string; especialidad: string; total_ordenes: number
}
interface BitacoraRow {
  id: string; usuario_nombre: string; accion: string
  entidad: string; entidad_id: string
  detalle: Record<string, unknown>; created_at: string
}

// ── Panel: Borrar Doctor ──────────────────────────────────────────────────────
function PanelBorrarDoctor() {
  const [search,      setSearch]      = useState('')
  const [resultados,  setResultados]  = useState<DoctorBorrar[]>([])
  const [buscando,    setBuscando]    = useState(false)
  const [confirmando, setConfirmando] = useState<DoctorBorrar | null>(null)
  const [motivo,      setMotivo]      = useState('')
  const [procesando,  setProcesando]  = useState(false)
  const [exito,       setExito]       = useState<string | null>(null)
  const [error,       setError]       = useState<string | null>(null)

  async function handleBuscar() {
    if (search.trim().length < 2) return
    setBuscando(true)
    setExito(null)
    setError(null)
    const rows = await buscarDoctoresParaBorrar(search.trim())
    setResultados(rows as DoctorBorrar[])
    setBuscando(false)
  }

  async function handleConfirmar() {
    if (!confirmando || !motivo.trim()) return
    setProcesando(true)
    setError(null)
    const result = await borrarDoctor(confirmando.id, motivo.trim())
    if ('ok' in result) {
      setExito(`Doctor "${result.nombre}" eliminado del catálogo. Órdenes conservadas: ${result.total_ordenes}`)
      setResultados(prev => prev.filter(d => d.id !== confirmando.id))
      setConfirmando(null)
      setMotivo('')
    } else {
      setError(result.error ?? 'Error desconocido')
    }
    setProcesando(false)
  }

  return (
    <div className="space-y-4">
      {exito && (
        <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
          <Check className="h-4 w-4 shrink-0" /> {exito}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>
      )}

      <p className="text-xs text-gray-500">
        Busca el doctor por nombre o teléfono y elimínalo del catálogo.
        Sus órdenes de servicio se conservan en el historial.
      </p>

      <div className="flex gap-2">
        <input value={search} onChange={e => setSearch(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleBuscar()}
          placeholder="Nombre o teléfono del doctor (mín. 2 caracteres)..."
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        <button onClick={handleBuscar} disabled={buscando || search.trim().length < 2}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
          {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Buscar
        </button>
      </div>

      {resultados.length === 0 && !buscando && search.trim().length >= 2 && (
        <p className="text-sm text-gray-400 text-center py-4">Sin resultados para &quot;{search}&quot;</p>
      )}

      {resultados.length > 0 && (
        <div className="rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500 text-left">
                <th className="px-4 py-2">Doctor</th>
                <th className="px-4 py-2">Especialidad</th>
                <th className="px-4 py-2">Teléfono</th>
                <th className="px-4 py-2 text-center">Órdenes</th>
                <th className="px-4 py-2 text-center">Última visita</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {resultados.map(d => (
                <tr key={d.id} className="hover:bg-gray-50/50">
                  <td className="px-4 py-2 font-medium text-gray-800">{d.nombre}</td>
                  <td className="px-4 py-2 text-gray-500 text-xs">{d.especialidad}</td>
                  <td className="px-4 py-2 text-gray-500">{d.telefono ?? '—'}</td>
                  <td className="px-4 py-2 text-center tabular-nums">{d.total_ordenes}</td>
                  <td className="px-4 py-2 text-center text-gray-400 text-xs">
                    {d.ultima_orden ? formatDate(d.ultima_orden) : '—'}
                  </td>
                  <td className="px-4 py-2">
                    <button
                      onClick={() => { setConfirmando(d); setMotivo(''); setExito(null); setError(null) }}
                      className="flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-100">
                      <Trash2 className="h-3 w-3" /> Borrar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal confirmación borrar doctor */}
      {confirmando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-full bg-red-100 p-2">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">Confirmar eliminación del doctor</h3>
            </div>
            <p className="text-sm text-gray-700 mb-1">
              Se eliminará del catálogo al doctor <strong>{confirmando.nombre}</strong>.
            </p>
            {confirmando.total_ordenes > 0 && (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2 mb-4">
                ⚠ Este doctor tiene <strong>{confirmando.total_ordenes} orden(es)</strong>.
                Se conservarán en el historial con la referencia al doctor.
              </p>
            )}
            <label className="block text-xs font-medium text-gray-600 mb-1">Motivo (obligatorio)</label>
            <textarea value={motivo} onChange={e => setMotivo(e.target.value)} rows={2}
              placeholder="Ej. Doctor duplicado, error de captura, ya no trabaja aquí..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none mb-4" />
            {error && <p className="text-xs text-red-600 mb-3">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setConfirmando(null); setError(null) }}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button onClick={handleConfirmar} disabled={!motivo.trim() || procesando}
                className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">
                {procesando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Confirmar borrado
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Panel: Unificar Doctores ──────────────────────────────────────────────────
function PanelUnificarDoctores() {
  const [search,      setSearch]      = useState('')
  const [doctores,    setDoctores]    = useState<Doctor[]>([])
  const [buscando,    setBuscando]    = useState(false)

  // Usamos strings simples en lugar de Set para evitar stale closure
  const [maestroId,   setMaestroId]   = useState('')
  const [dupIds,      setDupIds]      = useState<string[]>([])

  const [motivo,      setMotivo]      = useState('')
  const [procesando,  setProcesando]  = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [exito,       setExito]       = useState<string | null>(null)
  const [error,       setError]       = useState<string | null>(null)

  async function handleBuscar() {
    setBuscando(true)
    setExito(null)
    setError(null)
    setMaestroId('')
    setDupIds([])
    const rows = await getDoctoresParaUnificar(search)
    setDoctores(rows as Doctor[])
    setBuscando(false)
  }

  function selectMaestro(id: string) {
    setMaestroId(id)
    setDupIds(prev => prev.filter(x => x !== id))
  }

  function toggleDup(id: string) {
    if (id === maestroId) return
    setDupIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  async function handleUnificar() {
    if (!maestroId || dupIds.length === 0 || !motivo.trim()) return
    setProcesando(true)
    setError(null)
    const result = await unificarDoctores(maestroId, dupIds, motivo.trim())
    if ('ok' in result) {
      const maestro = doctores.find(d => d.id === maestroId)
      setExito(
        `✓ Unificación completada. ${result.doctores_unificados} doctor(es) fusionados en "${maestro?.nombre}". ` +
        `${result.ordenes_reasignadas} órdenes reasignadas.`
      )
      setDoctores(prev => prev.filter(d => !dupIds.includes(d.id)))
      setDupIds([])
      setMaestroId('')
      setConfirmOpen(false)
      setMotivo('')
    } else {
      setError(result.error ?? 'Error desconocido')
    }
    setProcesando(false)
  }

  const maestro  = doctores.find(d => d.id === maestroId)
  const dupDocs  = doctores.filter(d => dupIds.includes(d.id))
  const canMerge = maestroId !== '' && dupIds.length > 0

  return (
    <div className="space-y-4">
      {exito && (
        <div className="flex items-center gap-2 rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">
          <Check className="h-4 w-4 shrink-0" /> {exito}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>
      )}

      <p className="text-xs text-gray-500">
        Busca los doctores a unificar. Marca <strong className="text-green-700">Maestro</strong> al que se conservará
        y <strong className="text-red-600">Dup</strong> a los que se fusionarán (sus órdenes pasarán al maestro y quedarán inactivos).
      </p>

      <div className="flex gap-2">
        <input value={search} onChange={e => setSearch(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleBuscar()}
          placeholder="Nombre del doctor..."
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
        <button onClick={handleBuscar} disabled={buscando}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
          {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Buscar
        </button>
      </div>

      {doctores.length > 0 && (
        <>
          <div className="rounded-xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-xs font-semibold text-gray-500">
                  <th className="px-3 py-2 text-center">Rol</th>
                  <th className="px-3 py-2 text-left">Doctor</th>
                  <th className="px-3 py-2 text-left">Especialidad</th>
                  <th className="px-3 py-2 text-center">Órdenes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {doctores.map(d => {
                  const esMaestro = d.id === maestroId
                  const esDup     = dupIds.includes(d.id)
                  return (
                    <tr key={d.id}
                      className={cn(
                        'transition-colors',
                        esMaestro ? 'bg-green-50'
                          : esDup ? 'bg-red-50'
                          : 'hover:bg-gray-50/50'
                      )}>
                      <td className="px-3 py-2">
                        <div className="flex gap-1 justify-center">
                          <button
                            type="button"
                            onClick={() => selectMaestro(d.id)}
                            className={cn(
                              'rounded px-2 py-0.5 text-xs font-semibold border',
                              esMaestro
                                ? 'bg-green-600 text-white border-green-600'
                                : 'text-green-700 border-green-300 hover:bg-green-50'
                            )}>
                            Maestro
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDup(d.id)}
                            disabled={esMaestro}
                            className={cn(
                              'rounded px-2 py-0.5 text-xs font-semibold border',
                              esDup
                                ? 'bg-red-600 text-white border-red-600'
                                : 'text-red-600 border-red-300 hover:bg-red-50',
                              esMaestro && 'opacity-25 cursor-not-allowed'
                            )}>
                            Dup
                          </button>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-medium text-gray-800">{d.nombre}</td>
                      <td className="px-3 py-2 text-gray-500 text-xs">{d.especialidad}</td>
                      <td className="px-3 py-2 text-center tabular-nums text-gray-700">{d.total_ordenes}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Resumen de selección */}
          {canMerge && (
            <div className="rounded-lg border border-brand-200 bg-brand-50 p-4 space-y-2">
              <p className="text-sm font-bold text-brand-800">Resumen:</p>
              <p className="text-xs text-green-700">
                ✅ <strong>Maestro:</strong> {maestro?.nombre} ({maestro?.total_ordenes} órdenes)
              </p>
              {dupDocs.map(d => (
                <p key={d.id} className="text-xs text-red-700">
                  🔀 <strong>Duplicado:</strong> {d.nombre} ({d.total_ordenes} órdenes → se reasignarán)
                </p>
              ))}
              <button
                type="button"
                onClick={() => { setConfirmOpen(true); setError(null) }}
                className="mt-2 flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600">
                <Merge className="h-4 w-4" /> Unificar ({dupDocs.length} duplicado{dupDocs.length !== 1 ? 's' : ''})
              </button>
            </div>
          )}

          {!canMerge && (
            <p className="text-xs text-gray-400 text-center">
              Selecciona un <strong className="text-green-700">Maestro</strong> y al menos un <strong className="text-red-600">Dup</strong> para poder unificar.
            </p>
          )}
        </>
      )}

      {/* Modal confirmación unificación */}
      {confirmOpen && maestro && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center gap-3">
              <div className="rounded-full bg-brand-100 p-2">
                <Merge className="h-5 w-5 text-brand-600" />
              </div>
              <h3 className="text-lg font-semibold text-gray-900">Confirmar unificación</h3>
            </div>
            <div className="mb-4 rounded-lg bg-gray-50 border border-gray-200 p-3 space-y-1 text-sm">
              <p className="text-green-700">✅ Conservar: <strong>{maestro.nombre}</strong></p>
              {dupDocs.map(d => (
                <p key={d.id} className="text-red-700">
                  🔀 Fusionar: <strong>{d.nombre}</strong> ({d.total_ordenes} órdenes)
                </p>
              ))}
            </div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Motivo (obligatorio)</label>
            <textarea
              value={motivo}
              onChange={e => setMotivo(e.target.value)}
              rows={2}
              placeholder="Ej. Nombres duplicados, corrección de captura..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none mb-4" />
            {error && <p className="text-xs text-red-600 mb-3">{error}</p>}
            <div className="flex gap-2 justify-end">
              <button onClick={() => { setConfirmOpen(false); setError(null) }}
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50">
                Cancelar
              </button>
              <button
                onClick={handleUnificar}
                disabled={!motivo.trim() || procesando}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
                {procesando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Merge className="h-4 w-4" />}
                Confirmar unificación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Panel: Bitácora ───────────────────────────────────────────────────────────
function PanelBitacora() {
  const [rows,    setRows]    = useState<BitacoraRow[]>([])
  const [loading, setLoading] = useState(false)
  const [open,    setOpen]    = useState(false)

  const ACCION: Record<string, string> = {
    anonimizar_paciente: '🗑 Anonimizar paciente',
    unificar_doctores:   '🔀 Unificar doctores',
  }

  function detalle(d: Record<string, unknown> | null): string {
    if (!d) return '—'
    if (typeof d.nombre_original === 'string') return d.nombre_original
    if (d.doctor_maestro && typeof d.doctor_maestro === 'object') {
      return `→ ${(d.doctor_maestro as { nombre: string }).nombre}`
    }
    return '—'
  }

  async function cargar() {
    setLoading(true)
    const data = await getBitacora()
    setRows(data as BitacoraRow[])
    setLoading(false)
    setOpen(true)
  }

  return (
    <div>
      <button onClick={open ? () => setOpen(false) : cargar}
        className="flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50">
        <BookOpen className="h-4 w-4" />
        Bitácora de acciones
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div className="mt-3 rounded-xl border border-gray-200 overflow-hidden">
          {rows.length === 0 ? (
            <p className="px-4 py-6 text-sm text-gray-400 text-center">Sin acciones registradas.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 font-semibold text-gray-500 text-left">
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Usuario</th>
                  <th className="px-3 py-2">Acción</th>
                  <th className="px-3 py-2">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50/50">
                    <td className="px-3 py-2 whitespace-nowrap text-gray-500">{formatDate(r.created_at)}</td>
                    <td className="px-3 py-2 font-medium text-gray-700">{r.usuario_nombre}</td>
                    <td className="px-3 py-2">{ACCION[r.accion] ?? r.accion}</td>
                    <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{detalle(r.detalle)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────
export function HerramientasCoordinador() {
  const [tab, setTab] = useState<'borrar' | 'unificar'>('borrar')

  return (
    <div className="space-y-6">
      <div className="flex gap-1 rounded-xl border border-gray-200 bg-gray-100 p-1 w-fit">
        <button
          onClick={() => setTab('borrar')}
          className={cn(
            'flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-all',
            tab === 'borrar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          )}>
          <Trash2 className="h-4 w-4" /> Borrar Doctor
        </button>
        <button
          onClick={() => setTab('unificar')}
          className={cn(
            'flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-all',
            tab === 'unificar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
          )}>
          <Merge className="h-4 w-4" /> Unificar Doctores
        </button>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-5">
        {tab === 'borrar' ? <PanelBorrarDoctor /> : <PanelUnificarDoctores />}
      </div>

      <PanelBitacora />
    </div>
  )
}
