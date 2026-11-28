'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  MapPin, Search, Clock, CalendarDays, CheckCircle2,
  Loader2, ChevronRight, X, User, Phone, FileText, AlertCircle, Mail, Calendar,
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { format, addDays } from 'date-fns'
import { es } from 'date-fns/locale'

interface Sucursal {
  id: string
  nombre: string
  hora_apertura: string
  hora_cierre: string
  hora_apertura_sab: string | null
  hora_cierre_sab: string | null
}
interface Estudio {
  id: string
  nombre: string
  duracion_minutos: number
  sucursal_ids: string[]
}
interface CitaExistente {
  id: string
  fecha: string
  hora_inicio: string
  paciente_nombre: string
  sucursal_nombre: string
  estudio_nombre_cat: string | null
  status: string
}

interface Props {
  sucursales: Sucursal[]
  estudios: Estudio[]
  proximasCitas: CitaExistente[]
}

const STATUS_COLOR: Record<string, string> = {
  agendada:   'bg-blue-100 text-blue-700',
  confirmada: 'bg-green-100 text-green-700',
  completada: 'bg-gray-100 text-gray-600',
}

const CONSIDERACIONES_OPCIONES = [
  'Paciente pediátrico menores de 15 años +10 min.',
  'Silla de ruedas',
  'Paciente con discapacidad motriz apoyo de personal',
  'Adulto mayor',
  'Requiere atención especial',
  'Requiere apoyo durante la toma',
  'Dificultad para permanecer quieto',
  'Paciente neurodivergente',
  'Requiere acompañante',
  'Sensibilidad al entorno/equipo',
]

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

export function PortalReservaView({ sucursales, estudios, proximasCitas: initialCitas }: Props) {
  /* ── filtros ──────────────────────────────────────────────────── */
  const [sucursalId, setSucursalId]         = useState(sucursales[0]?.id ?? '')
  const [estudiosIds, setEstudiosIds]       = useState<string[]>([])
  const [busquedaEst, setBusquedaEst]       = useState('')
  const [fecha, setFecha]                   = useState(todayStr())

  /* ── slots ────────────────────────────────────────────────────── */
  const [slots, setSlots]         = useState<string[] | null>(null)
  const [loadingSlots, setLoading] = useState(false)
  const [slotError, setSlotError] = useState('')

  /* ── modal confirmación ───────────────────────────────────────── */
  const [slotSel, setSlotSel]       = useState<string | null>(null)
  const [pacNombre, setPacNombre]   = useState('')
  const [pacTel, setPacTel]         = useState('')
  const [pacEmail, setPacEmail]     = useState('')
  const [pacEdad, setPacEdad]       = useState('')
  const [pacFechaNac, setPacFechaNac] = useState('')
  const [notas, setNotas]           = useState('')
  const [consideraciones, setConsideraciones] = useState<string[]>([])
  const [saving, setSaving]         = useState(false)
  const [saveErr, setSaveErr]       = useState('')

  /* ── citas propias ────────────────────────────────────────────── */
  const [proximasCitas, setProximasCitas] = useState<CitaExistente[]>(initialCitas)

  /* ── cálculos derivados ───────────────────────────────────────── */
  const duracionTotal = estudiosIds.reduce((sum, id) => {
    const est = estudios.find(e => e.id === id)
    return sum + (est?.duracion_minutos ?? 15)
  }, 0)

  const estudiosSelNombres = estudiosIds
    .map(id => estudios.find(e => e.id === id)?.nombre ?? '')
    .filter(Boolean)

  const estudiosDisponibles = estudios.filter(e =>
    e.sucursal_ids.length === 0 || e.sucursal_ids.includes(sucursalId)
  )

  const estudiosFiltrados = estudiosDisponibles.filter(e =>
    e.nombre.toLowerCase().includes(busquedaEst.toLowerCase())
  )

  const sucursal = sucursales.find(s => s.id === sucursalId) ?? null

  /* ── limpiar estudios que dejaron de estar disponibles al cambiar sucursal ── */
  useEffect(() => {
    setEstudiosIds(prev => prev.filter(id => estudiosDisponibles.some(e => e.id === id)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucursalId])

  /* ── fetch slots ──────────────────────────────────────────────── */
  const fetchSlots = useCallback(async () => {
    if (!sucursalId || estudiosIds.length === 0 || !fecha) {
      setSlots(null)
      return
    }
    setLoading(true)
    setSlotError('')
    try {
      const res = await fetch(
        `/api/portal/slots?sucursal_id=${sucursalId}&fecha=${fecha}&duracion=${duracionTotal}`
      )
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setSlotError(`Error ${res.status}: ${body.error ?? 'Error al cargar horarios'}`)
        setSlots([])
        return
      }
      const data = await res.json()
      setSlots(data.slots ?? [])
    } catch {
      setSlotError('Error de conexión')
      setSlots([])
    } finally {
      setLoading(false)
    }
  }, [sucursalId, estudiosIds, fecha, duracionTotal])

  useEffect(() => { fetchSlots() }, [fetchSlots])

  /* ── toggle estudio ───────────────────────────────────────────── */
  function toggleEstudio(id: string) {
    setEstudiosIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
    setSlots(null)
  }

  /* ── confirmar cita ───────────────────────────────────────────── */
  async function handleConfirmar() {
    if (!pacNombre.trim()) { setSaveErr('El nombre del paciente es requerido'); return }
    setSaving(true)
    setSaveErr('')
    const [h, m] = slotSel!.split(':').map(Number)
    const finMin = h * 60 + m + duracionTotal
    const hora_fin = `${String(Math.floor(finMin / 60)).padStart(2, '0')}:${String(finMin % 60).padStart(2, '0')}`

    try {
      const res = await fetch('/api/portal/citas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sucursal_id:               sucursalId,
          paciente_nombre:           pacNombre.trim(),
          paciente_telefono:         pacTel.trim() || null,
          paciente_email:            pacEmail.trim() || null,
          paciente_edad:             pacEdad ? parseInt(pacEdad, 10) : null,
          paciente_fecha_nacimiento: pacFechaNac || null,
          estudio_nombre:            estudiosSelNombres.join(' + '),
          estudios_json:             estudiosIds.map(id => ({
            id,
            nombre: estudios.find(e => e.id === id)?.nombre ?? '',
          })),
          fecha,
          hora_inicio:               `${slotSel}:00`,
          hora_fin:                  `${hora_fin}:00`,
          notas:                     notas.trim() || null,
          consideraciones:           consideraciones.length > 0 ? consideraciones : null,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setSaveErr(data.error ?? 'Error al guardar'); return }

      // Agregar a la lista local de citas
      setProximasCitas(prev => [{
        id: data.id,
        fecha,
        hora_inicio: `${slotSel}:00`,
        paciente_nombre: pacNombre.trim(),
        sucursal_nombre: sucursal?.nombre ?? '',
        estudio_nombre_cat: estudiosSelNombres.join(' + '),
        status: 'agendada',
      }, ...prev])

      // Reset modal
      setSlotSel(null)
      setPacNombre('')
      setPacTel('')
      setPacEmail('')
      setPacEdad('')
      setPacFechaNac('')
      setNotas('')
      setConsideraciones([])
      // Refrescar slots disponibles
      fetchSlots()
    } finally {
      setSaving(false)
    }
  }

  /* ── render ───────────────────────────────────────────────────── */
  const fechaLabel = fecha
    ? format(new Date(`${fecha}T12:00:00`), "EEEE d 'de' MMMM", { locale: es })
    : ''

  return (
    <div className="space-y-6 max-w-5xl mx-auto">

      {/* ── Panel de selección ── */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 bg-gray-50">
          <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">
            Buscar horario disponible
          </h2>
        </div>

        <div className="p-5 grid md:grid-cols-3 gap-5">

          {/* Sucursal */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              <MapPin className="w-3.5 h-3.5" /> Sucursal
            </label>
            <select
              value={sucursalId}
              onChange={e => { setSucursalId(e.target.value); setSlots(null) }}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              {sucursales.map(s => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
            {sucursal && (
              <p className="text-xs text-gray-400">
                L-V {sucursal.hora_apertura.slice(0,5)}–{sucursal.hora_cierre.slice(0,5)}
                {sucursal.hora_apertura_sab && (
                  <> · Sáb {sucursal.hora_apertura_sab.slice(0,5)}–{sucursal.hora_cierre_sab?.slice(0,5)}</>
                )}
              </p>
            )}
          </div>

          {/* Fecha */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              <CalendarDays className="w-3.5 h-3.5" /> Fecha
            </label>
            <input
              type="date"
              value={fecha}
              min={todayStr()}
              max={addDays(new Date(), 90).toISOString().slice(0, 10)}
              onChange={e => { setFecha(e.target.value); setSlots(null) }}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            {fechaLabel && (
              <p className="text-xs text-gray-400 capitalize">{fechaLabel}</p>
            )}
          </div>

          {/* Duración */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 uppercase tracking-wide">
              <Clock className="w-3.5 h-3.5" /> Duración estimada
            </label>
            <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
              {estudiosIds.length === 0 ? (
                <p className="text-sm text-gray-400">Selecciona un estudio</p>
              ) : (
                <p className="text-sm font-semibold text-gray-900">
                  {duracionTotal} minutos
                  <span className="ml-1.5 text-xs font-normal text-gray-400">
                    ({estudiosIds.length} {estudiosIds.length === 1 ? 'estudio' : 'estudios'})
                  </span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Estudios selector */}
        <div className="px-5 pb-5 space-y-2">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 uppercase tracking-wide">
            <FileText className="w-3.5 h-3.5" /> Estudio(s) a realizar
          </label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={busquedaEst}
              onChange={e => setBusquedaEst(e.target.value)}
              placeholder="Buscar estudio..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 divide-y divide-gray-100">
            {estudiosFiltrados.length === 0 ? (
              <p className="px-3 py-3 text-sm text-gray-400 text-center">Sin resultados</p>
            ) : (
              estudiosFiltrados.map(est => {
                const checked = estudiosIds.includes(est.id)
                return (
                  <label
                    key={est.id}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors select-none',
                      checked ? 'bg-brand-50' : 'hover:bg-gray-50'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEstudio(est.id)}
                      className="w-4 h-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 truncate">{est.nombre}</p>
                      <p className="text-xs text-gray-400">{est.duracion_minutos} min</p>
                    </div>
                    {checked && <CheckCircle2 className="w-4 h-4 text-brand-500 shrink-0" />}
                  </label>
                )
              })
            )}
          </div>
          {estudiosIds.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {estudiosSelNombres.map((n, i) => (
                <span key={i} className="inline-flex items-center gap-1 text-xs bg-brand-50 text-brand-700 border border-brand-200 rounded-full px-2.5 py-0.5">
                  {n}
                  <button type="button" onClick={() => toggleEstudio(estudiosIds[i])} className="hover:text-brand-900">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Horarios disponibles ── */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
          <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">
            Horarios disponibles
            {fecha && <span className="ml-2 text-gray-400 font-normal normal-case capitalize">{fechaLabel}</span>}
          </h2>
          {slots !== null && (
            <span className="text-xs text-gray-500">
              {slots.length} {slots.length === 1 ? 'espacio libre' : 'espacios libres'}
            </span>
          )}
        </div>

        <div className="p-5">
          {estudiosIds.length === 0 ? (
            <div className="text-center py-10">
              <CalendarDays className="w-10 h-10 text-gray-200 mx-auto mb-3" />
              <p className="text-sm text-gray-500">Selecciona un estudio para ver los horarios disponibles</p>
            </div>
          ) : loadingSlots ? (
            <div className="flex items-center justify-center py-10 gap-2 text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Calculando disponibilidad...</span>
            </div>
          ) : slotError ? (
            <div className="flex items-center gap-2 text-red-600 text-sm py-4">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {slotError}
            </div>
          ) : slots === null || slots.length === 0 ? (
            <div className="text-center py-10">
              <Clock className="w-10 h-10 text-gray-200 mx-auto mb-3" />
              <p className="text-sm text-gray-500">
                {slots === null
                  ? 'Selecciona fecha y estudio'
                  : 'No hay horarios disponibles para esta fecha y sucursal'}
              </p>
              {slots !== null && slots.length === 0 && (
                <p className="text-xs text-gray-400 mt-1">Intenta con otra fecha o sucursal</p>
              )}
            </div>
          ) : (
            <>
              <p className="text-xs text-gray-400 mb-3 flex items-center gap-1">
                <ChevronRight className="w-3.5 h-3.5" />
                Haz clic en un horario para capturar los datos del paciente y confirmar la cita
              </p>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {slots.map(slot => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSlotSel(slot)}
                  className="rounded-xl border-2 border-brand-200 bg-brand-50 px-2 py-3 text-center text-sm font-semibold text-brand-700 hover:bg-brand-500 hover:text-white hover:border-brand-500 transition-colors"
                >
                  {slot}
                </button>
              ))}
            </div>
            </>
          )}
        </div>
      </div>

      {/* ── Mis próximas citas ── */}
      {proximasCitas.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 bg-gray-50">
            <h2 className="font-semibold text-gray-900 text-sm uppercase tracking-wide">
              Mis próximas citas
            </h2>
          </div>
          <ul className="divide-y divide-gray-100">
            {proximasCitas.slice(0, 10).map(c => (
              <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 flex flex-col items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-brand-600 leading-none">
                    {format(new Date(`${c.fecha}T12:00:00`), 'dd', { locale: es })}
                  </span>
                  <span className="text-[10px] text-brand-400 uppercase">
                    {format(new Date(`${c.fecha}T12:00:00`), 'MMM', { locale: es })}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{c.paciente_nombre}</p>
                  <p className="text-xs text-gray-500 truncate">
                    {c.hora_inicio.slice(0, 5)} · {c.sucursal_nombre}
                    {c.estudio_nombre_cat && <> · {c.estudio_nombre_cat}</>}
                  </p>
                </div>
                <span className={cn(
                  'text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0',
                  STATUS_COLOR[c.status] ?? 'bg-gray-100 text-gray-500'
                )}>
                  {c.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Modal de confirmación ── */}
      {slotSel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-xl flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gray-50 shrink-0 rounded-t-2xl">
              <h3 className="font-semibold text-gray-900">Confirmar cita</h3>
              <button
                type="button"
                onClick={() => { setSlotSel(null); setSaveErr('') }}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 p-5 space-y-4">
              {/* Resumen */}
              <div className="rounded-xl bg-brand-50 border border-brand-100 p-4 space-y-1.5 text-sm">
                <div className="flex items-center gap-2 text-brand-800">
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span className="font-medium">{sucursal?.nombre}</span>
                </div>
                <div className="flex items-center gap-2 text-brand-700">
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span className="capitalize">{fechaLabel} · {slotSel}</span>
                </div>
                <div className="flex items-center gap-2 text-brand-700">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{duracionTotal} min · {estudiosSelNombres.join(' + ')}</span>
                </div>
              </div>

              {/* Datos del paciente */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide flex items-center gap-1">
                  <User className="w-3.5 h-3.5" /> Datos del paciente
                </p>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Nombre completo *</label>
                  <input
                    type="text"
                    value={pacNombre}
                    onChange={e => setPacNombre(e.target.value)}
                    placeholder="Nombre completo"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                      <Phone className="w-3 h-3" /> Teléfono
                    </label>
                    <input
                      type="tel"
                      value={pacTel}
                      onChange={e => setPacTel(e.target.value)}
                      placeholder="10 dígitos"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Edad</label>
                    <input
                      type="number"
                      value={pacEdad}
                      onChange={e => setPacEdad(e.target.value)}
                      placeholder="Años"
                      min="0" max="150"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                    <Mail className="w-3 h-3" /> Correo electrónico
                  </label>
                  <input
                    type="email"
                    value={pacEmail}
                    onChange={e => setPacEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Fecha de nacimiento
                  </label>
                  <input
                    type="date"
                    value={pacFechaNac}
                    onChange={e => setPacFechaNac(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" /> Notas
                  </label>
                  <textarea
                    value={notas}
                    onChange={e => setNotas(e.target.value)}
                    rows={2}
                    placeholder="Indicaciones especiales (opcional)"
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm resize-none focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                  />
                </div>
              </div>

              {/* Consideraciones del paciente */}
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                <p className="text-xs font-semibold uppercase text-amber-700 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> Consideraciones del paciente
                </p>
                <div className="grid grid-cols-1 gap-1.5">
                  {CONSIDERACIONES_OPCIONES.map(opcion => (
                    <label key={opcion} className="flex items-start gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={consideraciones.includes(opcion)}
                        onChange={e => {
                          const next = e.target.checked
                            ? [...consideraciones, opcion]
                            : consideraciones.filter(x => x !== opcion)
                          setConsideraciones(next)
                        }}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="text-xs text-gray-700">{opcion}</span>
                    </label>
                  ))}
                </div>
              </div>

              {saveErr && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {saveErr}
                </p>
              )}
            </div>

            <div className="flex gap-3 px-5 py-4 border-t border-gray-100 shrink-0 rounded-b-2xl bg-white">
              <button
                type="button"
                onClick={() => { setSlotSel(null); setSaveErr('') }}
                className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmar}
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-brand-500 py-2.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50 transition-colors"
              >
                {saving
                  ? <><Loader2 className="w-4 h-4 animate-spin" /> Guardando...</>
                  : <><ChevronRight className="w-4 h-4" /> Confirmar cita</>
                }
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
