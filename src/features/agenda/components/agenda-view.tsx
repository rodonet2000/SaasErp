'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import {
  ChevronLeft, ChevronRight, Plus, X, Loader2,
  Clock, User, Stethoscope, Tag, Phone, FileText,
  Calendar, UserPlus, CheckCircle2, Search, AlertCircle,
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'

// ── Tipos ─────────────────────────────────────────────────────────────────────

interface Cita {
  id: string
  fecha: string
  hora_inicio: string
  hora_fin: string | null
  status: 'agendada' | 'confirmada' | 'atendida' | 'cancelada'
  paciente_nombre: string
  paciente_telefono: string | null
  doctor_nombre: string
  doctor_id: string
  estudio_nombre_cat: string | null
  estudio_nombre: string | null
  estudio_id: string | null
  estudios_json: { id: string; nombre: string }[] | null
  convenio_nombre: string | null
  convenio_id: string | null
  descuento_porcentaje: number | null
  sucursal_nombre: string | null
  notas: string | null
  consideraciones: string[] | null
}

interface Doctor   { id: string; nombre: string; telefono?: string | null }
interface Estudio  { id: string; nombre: string; precio: number; duracion_minutos: number; sucursal_ids: string[] }
interface Convenio { id: string; nombre: string; descuento_porcentaje: number }
interface Sucursal {
  id: string; nombre: string;
  hora_apertura: string; hora_cierre: string;
  hora_apertura_sab: string | null; hora_cierre_sab: string | null;
}

type Vista = 'dia' | 'semana'

export interface FormCita {
  pacNombre:       string
  pacTel:          string
  doctorId:        string
  doctorNombre:    string
  estudios:        { id: string; nombre: string }[]
  convenioId:      string
  fecha:           string
  horaIni:         string
  horaFin:         string
  notas:           string
  status:          string
  guardarPaciente: boolean
  consideraciones: string[]
}

const FORM_EMPTY: FormCita = {
  pacNombre: '', pacTel: '', doctorId: '', doctorNombre: '', estudios: [],
  convenioId: '', fecha: '', horaIni: '09:00', horaFin: '09:30',
  notas: '', status: 'agendada', guardarPaciente: false, consideraciones: [],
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

// ── Helpers ───────────────────────────────────────────────────────────────────

type Slot = { h: number; m: number }

function computeSlots(horaApertura: string | null | undefined, horaCierre: string | null | undefined): Slot[] {
  if (!horaApertura || !horaCierre) return []
  const ini = parseInt(horaApertura.slice(0, 2), 10)
  const fin = parseInt(horaCierre.slice(0, 2), 10)
  const horas = Array.from({ length: Math.max(fin - ini, 1) }, (_, i) => i + ini)
  return horas.flatMap(h => [0, 15, 30, 45].map(m => ({ h, m })))
}

const SLOTS_DEFAULT = computeSlots('07:00', '20:00')

const STATUS_STYLE: Record<string, string> = {
  agendada:   'bg-blue-100  border-blue-400  text-blue-900',
  confirmada: 'bg-green-100 border-green-400 text-green-900',
  atendida:   'bg-gray-100  border-gray-400  text-gray-700',
  cancelada:  'bg-red-100   border-red-400   text-red-700',
}
const STATUS_LABELS: Record<string, string> = {
  agendada: 'Agendada', confirmada: 'Confirmada', atendida: 'Atendida', cancelada: 'Cancelada',
}

function fmtDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}
function addDays(date: Date, n: number) {
  const d = new Date(date); d.setDate(d.getDate() + n); return d
}
function startOfWeek(date: Date) {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1))
  return d
}
function horaToMinutes(h: string) {
  const [hh, mm] = h.split(':').map(Number)
  return hh * 60 + (mm ?? 0)
}
function normFecha(f: string): string { return f.slice(0, 10) }

function currentTimeSlot() {
  const now = new Date()
  const totalMin = now.getHours() * 60 + now.getMinutes()
  const roundedMin = Math.ceil(totalMin / 30) * 30
  const iniH = Math.floor(roundedMin / 60) % 24
  const iniM = roundedMin % 60
  const finMin = roundedMin + 30
  const finH = Math.floor(finMin / 60) % 24
  const finM = finMin % 60
  return {
    ini: `${String(iniH).padStart(2, '0')}:${String(iniM).padStart(2, '0')}`,
    fin: `${String(finH).padStart(2, '0')}:${String(finM).padStart(2, '0')}`,
  }
}

const DIAS  = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

// ── DoctorSearchInline ────────────────────────────────────────────────────────

interface DoctorSearchInlineProps {
  value: { id: string; nombre: string } | null
  onChange: (d: { id: string; nombre: string }) => void
}

function DoctorSearchInline({ value, onChange }: DoctorSearchInlineProps) {
  const [query, setQuery]             = useState(value?.nombre ?? '')
  const [resultados, setResultados]   = useState<Doctor[]>([])
  const [abierto, setAbierto]         = useState(false)
  const [buscando, setBuscando]       = useState(false)
  const [showForm, setShowForm]       = useState(false)
  const [nuevoNombres, setNuevoNombres]         = useState('')
  const [nuevoApPaterno, setNuevoApPaterno]     = useState('')
  const [nuevoApMaterno, setNuevoApMaterno]     = useState('')
  const [guardando, setGuardando]     = useState(false)
  const [dupDoctor, setDupDoctor]     = useState<Doctor | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef  = useRef<HTMLDivElement>(null)

  useEffect(() => { setQuery(value?.nombre ?? '') }, [value])

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setAbierto(false)
        setShowForm(false)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  function buscar(q: string) {
    if (timerRef.current) clearTimeout(timerRef.current)
    setBuscando(true)
    timerRef.current = setTimeout(async () => {
      const r = await fetch(`/api/doctores/search?q=${encodeURIComponent(q)}`)
      if (r.ok) setResultados(await r.json())
      setBuscando(false)
    }, 250)
  }

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value
    setQuery(v)
    setAbierto(true)
    setShowForm(false)
    setDupDoctor(null)
    buscar(v)
  }

  function seleccionar(d: Doctor) {
    onChange(d)
    setQuery(d.nombre)
    setAbierto(false)
    setResultados([])
  }

  function limpiarNuevoForm() {
    setNuevoNombres(''); setNuevoApPaterno(''); setNuevoApMaterno('')
  }

  async function crearDoctor() {
    if (!nuevoNombres.trim() || !nuevoApPaterno.trim() || !nuevoApMaterno.trim()) return
    setGuardando(true)
    setDupDoctor(null)
    const r = await fetch('/api/doctores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombres: nuevoNombres.trim(),
        apellido_paterno: nuevoApPaterno.trim(),
        apellido_materno: nuevoApMaterno.trim(),
      }),
    })
    const data = await r.json()
    setGuardando(false)
    if (r.status === 409) { setDupDoctor(data.doctor); return }
    if (r.ok) { seleccionar(data); setShowForm(false); limpiarNuevoForm() }
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
        <input
          type="text"
          value={query}
          onChange={handleInput}
          onFocus={() => { setAbierto(true); buscar(query) }}
          placeholder="Buscar doctor..."
          className="w-full rounded-md border border-gray-300 pl-8 pr-8 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        {buscando && <Loader2 className="absolute right-3 top-2.5 h-3.5 w-3.5 animate-spin text-gray-400" />}
      </div>

      {abierto && !showForm && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg max-h-48 overflow-y-auto">
          {resultados.map(d => (
            <button
              key={d.id} type="button" onMouseDown={() => seleccionar(d)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-blue-50"
            >
              <span>{d.nombre}</span>
              {d.telefono && <span className="shrink-0 text-xs text-gray-400">{d.telefono}</span>}
            </button>
          ))}
          {!buscando && query.trim() && (
            <button
              type="button"
              onMouseDown={() => { setShowForm(true); setNuevoNombres(query.trim()); setAbierto(false) }}
              className="flex items-center gap-2 w-full px-3 py-2 text-left text-sm text-blue-600 hover:bg-blue-50 border-t border-gray-100"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Agregar &ldquo;{query}&rdquo; como nuevo doctor
            </button>
          )}
        </div>
      )}

      {showForm && (
        <div className="mt-2 rounded-md border border-blue-200 bg-blue-50 p-3 space-y-2">
          <p className="text-xs font-medium text-blue-800">Nuevo doctor</p>
          <input
            type="text"
            value={nuevoNombres}
            onChange={e => { setNuevoNombres(e.target.value); setDupDoctor(null) }}
            placeholder="Nombre(s) *"
            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <input
            type="text"
            value={nuevoApPaterno}
            onChange={e => { setNuevoApPaterno(e.target.value); setDupDoctor(null) }}
            placeholder="Apellido paterno *"
            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          <input
            type="text"
            value={nuevoApMaterno}
            onChange={e => { setNuevoApMaterno(e.target.value); setDupDoctor(null) }}
            placeholder="Apellido materno *"
            className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {dupDoctor && (
            <div className="rounded bg-amber-100 px-2 py-1.5 text-xs text-amber-800">
              Ya existe: <strong>{dupDoctor.nombre}</strong>
              <button
                type="button"
                onMouseDown={() => { seleccionar(dupDoctor); setShowForm(false) }}
                className="ml-2 underline"
              >
                Usar este doctor
              </button>
            </div>
          )}
          <div className="flex gap-2">
            <button
              type="button" onClick={crearDoctor}
              disabled={guardando || !nuevoNombres.trim() || !nuevoApPaterno.trim() || !nuevoApMaterno.trim()}
              className="flex items-center gap-1 rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {guardando && <Loader2 className="h-3 w-3 animate-spin" />}
              Guardar
            </button>
            <button
              type="button"
              onClick={() => { setShowForm(false); setDupDoctor(null) }}
              className="rounded border border-gray-300 px-3 py-1 text-xs text-gray-600 hover:bg-gray-100"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── EstudiosPicker ────────────────────────────────────────────────────────────

interface EstudiosPickerProps {
  catalogo:      Estudio[]
  seleccionados: { id: string; nombre: string }[]
  onChange:      (estudios: { id: string; nombre: string }[]) => void
}

function EstudiosPicker({ catalogo, seleccionados, onChange }: EstudiosPickerProps) {
  const [abierto, setAbierto] = useState(false)
  const [busq, setBusq]       = useState('')
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setAbierto(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [])

  const filtrados = catalogo.filter(e =>
    e.nombre.toLowerCase().includes(busq.toLowerCase()) &&
    !seleccionados.some(s => s.id === e.id)
  )

  return (
    <div ref={wrapRef} className="relative">
      {seleccionados.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1">
          {seleccionados.map(s => (
            <span
              key={s.id}
              className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800"
            >
              {s.nombre}
              <button
                type="button"
                onClick={() => onChange(seleccionados.filter(x => x.id !== s.id))}
                className="text-blue-600 hover:text-blue-900"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setAbierto(v => !v)}
        className="w-full rounded-md border border-gray-300 px-3 py-2 text-left text-sm text-gray-500 hover:bg-gray-50 focus:outline-none"
      >
        <span className="flex items-center gap-2">
          <Stethoscope className="h-3.5 w-3.5" />
          {seleccionados.length === 0 ? '— Sin servicio específico —' : 'Agregar otro servicio'}
        </span>
      </button>
      {abierto && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg max-h-48 overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-100 p-2">
            <input
              type="text" value={busq} onChange={e => setBusq(e.target.value)}
              placeholder="Buscar servicio..." autoFocus
              className="w-full rounded border border-gray-200 px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          {filtrados.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">Sin resultados</div>
          ) : filtrados.map(e => (
            <button
              key={e.id} type="button"
              onMouseDown={() => {
                onChange([...seleccionados, { id: e.id, nombre: e.nombre }])
                setAbierto(false)
                setBusq('')
              }}
              className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50"
            >
              {e.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── CitaCard ──────────────────────────────────────────────────────────────────

interface CitaCardProps {
  c: Cita
  compact?: boolean
  onEdit: (c: Cita) => void
}

function CitaCard({ c, compact = false, onEdit }: CitaCardProps) {
  const estudiosLabel = c.estudios_json?.map(e => e.nombre).join(', ') ?? c.estudio_nombre_cat ?? c.estudio_nombre

  return (
    <div
      draggable
      onDragStart={e => {
        e.stopPropagation()
        e.dataTransfer.setData('text/plain', c.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
      onClick={e => { e.stopPropagation(); onEdit(c) }}
      className={cn(
        'cursor-pointer rounded border-l-4 px-2 py-1 text-xs transition hover:opacity-80',
        STATUS_STYLE[c.status]
      )}
    >
      <div className="font-semibold truncate">{c.hora_inicio.slice(0, 5)} {c.paciente_nombre}</div>
      {!compact && (
        <>
          <div className="truncate opacity-75">{c.doctor_nombre}</div>
          {estudiosLabel && <div className="truncate opacity-60">{estudiosLabel}</div>}
          {c.convenio_nombre && (
            <span className="inline-block rounded bg-green-200 px-1 text-green-800">
              {c.convenio_nombre}
            </span>
          )}
          {c.consideraciones && c.consideraciones.length > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded bg-amber-200 px-1 text-amber-900">
              <AlertCircle className="h-2.5 w-2.5" />
              {c.consideraciones.length === 1 ? c.consideraciones[0].split(' ').slice(0,3).join(' ') : `${c.consideraciones.length} consideraciones`}
            </span>
          )}
        </>
      )}
    </div>
  )
}

// ── VistaSemana ───────────────────────────────────────────────────────────────

interface VistaSemanaProps {
  diasSemana: Date[]
  hoy: Date
  citas: Cita[]
  slots: Slot[]
  onCeldaClick: (fecha: string, hora: string) => void
  onEdit: (c: Cita) => void
  onDrop: (citaId: string, fecha: string, minutos: number) => void
}

function VistaSemana({ diasSemana, hoy, citas, slots, onCeldaClick, onEdit, onDrop }: VistaSemanaProps) {
  const citasPorFecha = (fecha: string) => citas.filter(c => normFecha(c.fecha) === fecha)

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[580px]">
        {/* Encabezado de días */}
        <div className="grid grid-cols-7 border-b border-gray-200 bg-white sticky top-0 z-10">
          <div className="py-2 text-center text-xs text-gray-400">Hora</div>
          {diasSemana.map((d, i) => {
            const esHoy = fmtDate(d) === fmtDate(hoy)
            return (
              <div key={i} className="py-2 text-center">
                <div className="text-xs text-gray-500">{DIAS[i]}</div>
                <div className={cn(
                  'mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold',
                  esHoy ? 'bg-blue-600 text-white' : 'text-gray-800'
                )}>{d.getDate()}</div>
              </div>
            )
          })}
        </div>

        {/* Filas de 15 minutos */}
        <div>
          {slots.map(({ h, m }) => {
            const isHour   = m === 0
            const slotMin  = h * 60 + m
            return (
              <div
                key={`${h}-${m}`}
                className={cn(
                  'grid grid-cols-7 min-h-[14px]',
                  isHour
                    ? 'border-t border-gray-300'
                    : 'border-t border-dashed border-gray-200',
                )}
              >
                {/* Etiqueta de hora */}
                <div className={cn(
                  'pr-2 text-right leading-none select-none',
                  isHour
                    ? 'text-xs font-bold text-gray-700 pt-0.5'
                    : 'text-[9px] text-gray-300 pt-0.5',
                )}>
                  {isHour
                    ? `${String(h).padStart(2, '0')}:00`
                    : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`}
                </div>

                {/* Celdas por día */}
                {diasSemana.map((d, i) => {
                  const fechaStr  = fmtDate(d)
                  const citasSlot = citasPorFecha(fechaStr).filter(c => {
                    const min = horaToMinutes(c.hora_inicio)
                    return min >= slotMin && min < slotMin + 15
                  })
                  return (
                    <div
                      key={i}
                      onClick={() => {
                        const horaStr = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
                        onCeldaClick(fechaStr, horaStr)
                      }}
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => {
                        e.preventDefault()
                        const citaId = e.dataTransfer.getData('text/plain')
                        if (citaId) onDrop(citaId, fechaStr, slotMin)
                      }}
                      className="border-l border-gray-200 p-0.5 space-y-0.5 cursor-pointer bg-[#FFFEF0] hover:bg-amber-100"
                    >
                      {citasSlot.map(c => (
                        <CitaCard key={c.id} c={c} compact onEdit={onEdit} />
                      ))}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ── VistaDia ──────────────────────────────────────────────────────────────────

interface VistaDiaProps {
  fechaActual: Date
  citas: Cita[]
  slots: Slot[]
  onCeldaClick: (fecha: string, hora: string) => void
  onEdit: (c: Cita) => void
  onDrop: (citaId: string, fecha: string, minutos: number) => void
}

function VistaDia({ fechaActual, citas, slots, onCeldaClick, onEdit, onDrop }: VistaDiaProps) {
  const fechaStr  = fmtDate(fechaActual)
  const citasDelDia = citas.filter(c => normFecha(c.fecha) === fechaStr)

  return (
    <div>
      {slots.map(({ h, m }) => {
        const isHour   = m === 0
        const slotMin  = h * 60 + m
        const citasSlot = citasDelDia.filter(c => {
          const min = horaToMinutes(c.hora_inicio)
          return min >= slotMin && min < slotMin + 15
        })
        return (
          <div
            key={`${h}-${m}`}
            className={cn(
              'flex gap-4 min-h-[16px] bg-[#FFFEF0]',
              isHour
                ? 'border-t border-gray-300'
                : 'border-t border-dashed border-gray-200',
            )}
          >
            <div className={cn(
              'w-14 shrink-0 text-right leading-none pr-2 select-none',
              isHour
                ? 'text-sm font-bold text-gray-700 pt-0.5'
                : 'text-[10px] text-gray-300 pt-0.5',
            )}>
              {isHour
                ? `${String(h).padStart(2, '0')}:00`
                : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`}
            </div>
            <div
              className="flex-1 py-0.5 space-y-0.5 cursor-pointer hover:bg-amber-100"
              onClick={() => {
                if (citasSlot.length === 0) {
                  const horaStr = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
                  onCeldaClick(fechaStr, horaStr)
                }
              }}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                e.preventDefault()
                const citaId = e.dataTransfer.getData('text/plain')
                if (citaId) onDrop(citaId, fechaStr, slotMin)
              }}
            >
              {citasSlot.map(c => <CitaCard key={c.id} c={c} onEdit={onEdit} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── CitaModal ─────────────────────────────────────────────────────────────────

interface CitaModalProps {
  mode: 'new' | 'edit'
  form: FormCita
  onChange: (patch: Partial<FormCita>) => void
  estudios:  Estudio[]
  convenios: Convenio[]
  saving: boolean
  error: string
  pacienteSaved: boolean
  onClose:    () => void
  onSave:     () => void
  onCancelar: () => void
}

function CitaModal({
  mode, form, onChange, estudios, convenios,
  saving, error, pacienteSaved, onClose, onSave, onCancelar,
}: CitaModalProps) {
  const convenioSel = convenios.find(c => c.id === form.convenioId)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl flex flex-col max-h-[90vh]">

        <div className="flex items-center justify-between border-b px-6 py-4 shrink-0">
          <h2 className="text-base font-semibold text-gray-900">
            {mode === 'new' ? 'Nueva cita' : 'Editar cita'}
          </h2>
          <div className="flex items-center gap-2">
            {mode === 'edit' && (
              <button onClick={onCancelar} className="rounded px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">
                Cancelar cita
              </button>
            )}
            <button onClick={onClose} className="rounded p-1 text-gray-400 hover:text-gray-600">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-4 space-y-4">

          {/* Paciente */}
          <div className="rounded-lg bg-gray-50 p-3 space-y-3">
            <p className="text-xs font-semibold uppercase text-gray-500 flex items-center gap-1">
              <User className="h-3.5 w-3.5" /> Paciente
            </p>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nombre *</label>
              <input
                type="text" value={form.pacNombre}
                onChange={e => onChange({ pacNombre: e.target.value })}
                placeholder="Nombre completo"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                <Phone className="inline h-3 w-3 mr-1" />Teléfono
              </label>
              <input
                type="tel" value={form.pacTel}
                onChange={e => onChange({ pacTel: e.target.value })}
                placeholder="10 dígitos"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox" checked={form.guardarPaciente}
                onChange={e => onChange({ guardarPaciente: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="flex items-center gap-1 text-xs text-gray-600">
                <UserPlus className="h-3.5 w-3.5 text-blue-500" />
                Guardar en catálogo de pacientes
              </span>
            </label>
            {pacienteSaved && (
              <p className="flex items-center gap-1 text-xs text-green-600">
                <CheckCircle2 className="h-3.5 w-3.5" /> Paciente guardado en catálogo
              </p>
            )}
          </div>

          {/* Doctor */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
              <User className="h-3.5 w-3.5" /> Doctor *
            </label>
            <DoctorSearchInline
              value={form.doctorId ? { id: form.doctorId, nombre: form.doctorNombre } : null}
              onChange={d => onChange({ doctorId: d.id, doctorNombre: d.nombre })}
            />
          </div>

          {/* Servicios */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
              <Stethoscope className="h-3.5 w-3.5" /> Servicios / Estudios
            </label>
            <EstudiosPicker
              catalogo={estudios}
              seleccionados={form.estudios}
              onChange={est => onChange({ estudios: est })}
            />
          </div>

          {/* Convenio */}
          {convenios.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Tag className="h-3.5 w-3.5" /> Convenio
              </label>
              <select
                value={form.convenioId}
                onChange={e => onChange({ convenioId: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="">— Sin convenio —</option>
                {convenios.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} ({Number(c.descuento_porcentaje).toFixed(0)}% off)
                  </option>
                ))}
              </select>
              {convenioSel && (
                <p className="mt-1 text-xs text-green-600">
                  Descuento: {Number(convenioSel.descuento_porcentaje).toFixed(0)}%
                </p>
              )}
            </div>
          )}

          {/* Fecha y hora */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> Fecha *
              </label>
              <input
                type="date" value={form.fecha}
                onChange={e => onChange({ fecha: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> Inicio *
              </label>
              <input
                type="time" value={form.horaIni}
                onChange={e => onChange({ horaIni: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Fin</label>
              <input
                type="time" value={form.horaFin}
                onChange={e => onChange({ horaFin: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Duración estimada por estudios */}
          {form.estudios.length > 0 && (
            <p className="flex items-center gap-1 text-xs text-blue-600">
              <Clock className="h-3 w-3" />
              Duración estimada: {form.estudios.reduce((s, e) => {
                const cat = estudios.find(c => c.id === e.id)
                return s + (cat?.duracion_minutos ?? 15)
              }, 0)} min
            </p>
          )}

          {/* Estado (solo edición) */}
          {mode === 'edit' && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Estado</label>
              <div className="flex gap-2 flex-wrap">
                {(['agendada', 'confirmada', 'atendida'] as const).map(s => (
                  <button
                    key={s} type="button" onClick={() => onChange({ status: s })}
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-medium border transition',
                      form.status === s
                        ? STATUS_STYLE[s] + ' ring-2 ring-offset-1 ring-current'
                        : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                    )}
                  >
                    {STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Notas */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
              <FileText className="h-3.5 w-3.5" /> Notas
            </label>
            <textarea
              value={form.notas} onChange={e => onChange({ notas: e.target.value })}
              rows={2} placeholder="Indicaciones, observaciones..."
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none"
            />
          </div>

          {/* Consideraciones del Paciente */}
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
            <p className="text-xs font-semibold uppercase text-amber-700 flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5" /> Consideraciones del Paciente
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {CONSIDERACIONES_OPCIONES.map(opcion => (
                <label key={opcion} className="flex items-start gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.consideraciones.includes(opcion)}
                    onChange={e => {
                      const next = e.target.checked
                        ? [...form.consideraciones, opcion]
                        : form.consideraciones.filter(x => x !== opcion)
                      onChange({ consideraciones: next })
                    }}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                  />
                  <span className="text-xs text-gray-700">{opcion}</span>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t px-6 py-4 shrink-0">
          <button onClick={onClose} className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">
            Cerrar
          </button>
          <button
            onClick={onSave} disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'new' ? 'Agendar cita' : 'Guardar cambios'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────────────────────

interface Props {
  sucursales: Sucursal[]
  sucursalDefault: string | null
}

export function AgendaView({ sucursales, sucursalDefault }: Props) {
  const [vista, setVista]             = useState<Vista>('semana')
  const [hoy]                         = useState(new Date())
  const [fechaActual, setFechaActual] = useState(new Date())
  const [sucursalId, setSucursalId]   = useState(sucursalDefault ?? '')
  const [citas, setCitas]             = useState<Cita[]>([])
  const [loading, setLoading]         = useState(false)

  const [estudios,  setEstudios]  = useState<Estudio[]>([])
  const [convenios, setConvenios] = useState<Convenio[]>([])

  const [modal, setModal]                   = useState<'new' | 'edit' | null>(null)
  const [editCitaId, setEditCitaId]         = useState<string | null>(null)
  const [form, setForm]                     = useState<FormCita>({ ...FORM_EMPTY })
  const [saving, setSaving]                 = useState(false)
  const [modalErr, setModalErr]             = useState('')
  const [pacienteSaved, setPacienteSaved]   = useState(false)

  // Sucursal seleccionada (con horarios)
  const sucursalSel = useMemo(
    () => sucursales.find(s => s.id === sucursalId) ?? null,
    [sucursales, sucursalId]
  )

  // Estudios disponibles para la sucursal elegida en el toolbar (la misma que se usa
  // al guardar la cita). Sin sucursal seleccionada ("Todas") => sin filtro.
  const estudiosDisponibles = useMemo(() => {
    if (!sucursalId) return estudios
    return estudios.filter(e => e.sucursal_ids.length === 0 || e.sucursal_ids.includes(sucursalId))
  }, [estudios, sucursalId])

  // Al cambiar de sucursal, quita del formulario los estudios que dejaron de estar disponibles
  useEffect(() => {
    setForm(f => {
      const estudiosFiltrados = f.estudios.filter(e => estudiosDisponibles.some(ed => ed.id === e.id))
      if (estudiosFiltrados.length === f.estudios.length) return f
      return { ...f, estudios: estudiosFiltrados, horaFin: calcHoraFin(f.horaIni, estudiosFiltrados) }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sucursalId, estudiosDisponibles])

  // Slots visibles según horario de la sucursal
  const slotsBase = useMemo(() => {
    if (!sucursalSel) return SLOTS_DEFAULT
    const slots = computeSlots(sucursalSel.hora_apertura, sucursalSel.hora_cierre)
    return slots.length > 0 ? slots : SLOTS_DEFAULT
  }, [sucursalSel])

  // Slots del día actual (considera sábado)
  const slotsDia = useMemo(() => {
    if (!sucursalSel) return SLOTS_DEFAULT
    const esSab = fechaActual.getDay() === 6
    const ap = (esSab && sucursalSel.hora_apertura_sab) ? sucursalSel.hora_apertura_sab : sucursalSel.hora_apertura
    const ci = (esSab && sucursalSel.hora_cierre_sab)   ? sucursalSel.hora_cierre_sab   : sucursalSel.hora_cierre
    const slots = computeSlots(ap, ci)
    return slots.length > 0 ? slots : SLOTS_DEFAULT
  }, [sucursalSel, fechaActual])

  // Calcula la hora fin a partir de horaIni + duración total de los estudios seleccionados
  function calcHoraFin(horaIni: string, estudiosSeleccionados: { id: string; nombre: string }[]): string {
    const totalMin = estudiosSeleccionados.reduce((sum, e) => {
      const cat = estudios.find(c => c.id === e.id)
      return sum + (cat?.duracion_minutos ?? 15)
    }, 0)
    const durMin = totalMin > 0 ? totalMin : 30
    const [hh, mm] = horaIni.split(':').map(Number)
    const finMin = hh * 60 + mm + durMin
    return `${String(Math.floor(finMin / 60) % 24).padStart(2, '0')}:${String(finMin % 60).padStart(2, '0')}`
  }

  const patchForm = useCallback((patch: Partial<FormCita>) => {
    setForm(f => {
      const next = { ...f, ...patch }
      // Auto-recalcular horaFin cuando cambian estudios o horaIni
      if ('estudios' in patch || 'horaIni' in patch) {
        next.horaFin = calcHoraFin(next.horaIni, next.estudios)
      }
      return next
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estudios])

  const rangoFechas = useCallback(() => {
    if (vista === 'dia') {
      const f = fmtDate(fechaActual)
      return { inicio: f, fin: f }
    }
    const lunes = startOfWeek(fechaActual)
    return { inicio: fmtDate(lunes), fin: fmtDate(addDays(lunes, 5)) }
  }, [vista, fechaActual])

  const fetchCitas = useCallback(async () => {
    setLoading(true)
    const { inicio, fin } = rangoFechas()
    const params = new URLSearchParams({ fecha_inicio: inicio, fecha_fin: fin })
    if (sucursalId) params.set('sucursal_id', sucursalId)
    const res = await fetch(`/api/citas?${params}`)
    if (res.ok) setCitas(await res.json())
    setLoading(false)
  }, [rangoFechas, sucursalId])

  useEffect(() => { fetchCitas() }, [fetchCitas])

  useEffect(() => {
    Promise.all([
      fetch('/api/estudios').then(r => r.ok ? r.json() : []),
      fetch('/api/convenios').then(r => r.ok ? r.json() : []),
    ]).then(([e, c]) => { setEstudios(e); setConvenios(c) })
  }, [])

  const navAnterior  = () => setFechaActual(d => addDays(d, vista === 'dia' ? -1 : -7))
  const navSiguiente = () => setFechaActual(d => addDays(d, vista === 'dia' ? 1 : 7))
  const irHoy        = () => setFechaActual(new Date())

  function abrirNueva(fechaPre?: string, horaPre?: string) {
    setModal('new')
    setEditCitaId(null)
    setModalErr('')
    setPacienteSaved(false)
    const ini = horaPre ?? currentTimeSlot().ini
    setForm({ ...FORM_EMPTY, fecha: fechaPre ?? fmtDate(new Date()), horaIni: ini, horaFin: calcHoraFin(ini, []) })
  }

  function abrirEditar(c: Cita) {
    setModal('edit')
    setEditCitaId(c.id)
    setModalErr('')
    setPacienteSaved(false)
    let estudiosForm: { id: string; nombre: string }[] = []
    if (c.estudios_json && c.estudios_json.length > 0) {
      estudiosForm = c.estudios_json
    } else if (c.estudio_id && c.estudio_nombre_cat) {
      estudiosForm = [{ id: c.estudio_id, nombre: c.estudio_nombre_cat }]
    }
    setForm({
      pacNombre:       c.paciente_nombre,
      pacTel:          c.paciente_telefono ?? '',
      doctorId:        c.doctor_id,
      doctorNombre:    c.doctor_nombre,
      estudios:        estudiosForm,
      convenioId:      c.convenio_id ?? '',
      fecha:           normFecha(c.fecha),
      horaIni:         c.hora_inicio.slice(0, 5),
      horaFin:         c.hora_fin?.slice(0, 5) ?? '',
      notas:           c.notas ?? '',
      status:          c.status,
      guardarPaciente: false,
      consideraciones: c.consideraciones ?? [],
    })
  }

  async function guardarCita() {
    if (!form.pacNombre.trim()) { setModalErr('Nombre del paciente requerido'); return }
    if (!form.doctorId)          { setModalErr('Selecciona un doctor'); return }
    if (!form.fecha || !form.horaIni) { setModalErr('Fecha y hora de inicio requeridas'); return }

    setSaving(true)
    setModalErr('')
    setPacienteSaved(false)

    if (form.guardarPaciente && form.pacNombre.trim()) {
      await fetch('/api/pacientes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: form.pacNombre.trim(), telefono: form.pacTel || null }),
      })
      setPacienteSaved(true)
    }

    const convenio = convenios.find(c => c.id === form.convenioId)

    const body = {
      id:                   editCitaId ?? undefined,
      sucursal_id:          sucursalId || null,
      paciente_nombre:      form.pacNombre.trim(),
      paciente_telefono:    form.pacTel || null,
      doctor_id:            form.doctorId,
      estudio_id:           form.estudios[0]?.id ?? null,
      estudio_nombre:       form.estudios[0]?.nombre ?? null,
      estudios_json:        form.estudios.length > 0 ? form.estudios : null,
      convenio_id:          form.convenioId || null,
      descuento_porcentaje: convenio?.descuento_porcentaje ?? null,
      fecha:                form.fecha,
      hora_inicio:          form.horaIni,
      hora_fin:             form.horaFin || null,
      notas:                form.notas || null,
      status:               form.status,
      consideraciones:      form.consideraciones.length > 0 ? form.consideraciones : null,
    }

    const res = await fetch('/api/citas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) { setModalErr(data.error ?? 'Error al guardar'); setSaving(false); return }

    setSaving(false)
    setModal(null)
    fetchCitas()
  }

  async function cancelarCita(id: string) {
    if (!confirm('¿Cancelar esta cita?')) return
    await fetch(`/api/citas?id=${id}`, { method: 'DELETE' })
    setModal(null)
    fetchCitas()
  }

  async function moveCita(citaId: string, nuevaFecha: string, minutos: number) {
    const cita = citas.find(c => c.id === citaId)
    if (!cita) return
    const hh = Math.floor(minutos / 60)
    const mm = minutos % 60
    const horaIni = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
    let horaFin: string | null = null
    if (cita.hora_fin) {
      const durMin = horaToMinutes(cita.hora_fin) - horaToMinutes(cita.hora_inicio)
      const finMin = minutos + durMin
      horaFin = `${String(Math.floor(finMin / 60)).padStart(2, '0')}:${String(finMin % 60).padStart(2, '0')}`
    }
    // Optimistic update before server round-trip
    setCitas(prev => prev.map(c =>
      c.id === citaId ? { ...c, fecha: nuevaFecha, hora_inicio: horaIni, hora_fin: horaFin } : c
    ))
    await fetch('/api/citas', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: citaId, fecha: nuevaFecha, hora_inicio: horaIni, hora_fin: horaFin }),
    })
  }

  const diasSemana = (() => {
    const lunes = startOfWeek(fechaActual)
    return Array.from({ length: 6 }, (_, i) => addDays(lunes, i))
  })()

  const tituloNav = vista === 'dia'
    ? `${fechaActual.getDate()} de ${MESES[fechaActual.getMonth()]} ${fechaActual.getFullYear()}`
    : `Semana del ${diasSemana[0].getDate()} al ${diasSemana[5].getDate()} de ${MESES[diasSemana[5].getMonth()]} ${diasSemana[5].getFullYear()}`

  const totalDelRango = citas.length

  return (
    <div className="flex flex-col gap-4">

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button onClick={navAnterior} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button onClick={irHoy} className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
            Hoy
          </button>
          <button onClick={navSiguiente} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">
            <ChevronRight className="h-5 w-5" />
          </button>
          <span className="ml-2 text-sm font-semibold text-gray-800">{tituloNav}</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {sucursales.length > 1 && (
            <select
              value={sucursalId}
              onChange={e => setSucursalId(e.target.value)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          )}
          <div className="flex rounded-lg border border-gray-200 overflow-hidden">
            {(['dia', 'semana'] as Vista[]).map(v => (
              <button
                key={v} onClick={() => setVista(v)}
                className={cn(
                  'px-3 py-1.5 text-sm font-medium transition',
                  vista === v ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'
                )}
              >
                {v === 'dia' ? 'Día' : 'Semana'}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              const todayStr = fmtDate(new Date())
              let defaultFecha: string
              if (vista === 'dia') {
                defaultFecha = fmtDate(fechaActual)
              } else {
                const todayInWeek = diasSemana.some(d => fmtDate(d) === todayStr)
                defaultFecha = todayInWeek ? todayStr : fmtDate(diasSemana[0])
              }
              abrirNueva(defaultFecha)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Nueva cita
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-xs text-gray-500">
        <span>{loading ? 'Cargando...' : `${totalDelRango} cita${totalDelRango !== 1 ? 's' : ''}`}</span>
        {Object.entries(STATUS_LABELS).filter(([k]) => k !== 'cancelada').map(([k, label]) => {
          const n = citas.filter(c => c.status === k).length
          return n > 0 ? (
            <span key={k} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5', STATUS_STYLE[k])}>
              {n} {label.toLowerCase()}
            </span>
          ) : null
        })}
      </div>

      {/* Calendario */}
      <div className="rounded-xl border border-gray-200 bg-white shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center p-16">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          </div>
        ) : vista === 'semana' ? (
          <VistaSemana
            diasSemana={diasSemana} hoy={hoy} citas={citas} slots={slotsBase}
            onCeldaClick={abrirNueva} onEdit={abrirEditar} onDrop={moveCita}
          />
        ) : (
          <VistaDia
            fechaActual={fechaActual} citas={citas} slots={slotsDia}
            onCeldaClick={abrirNueva} onEdit={abrirEditar} onDrop={moveCita}
          />
        )}
      </div>

      {/* Modal */}
      {modal && (
        <CitaModal
          mode={modal} form={form} onChange={patchForm}
          estudios={estudiosDisponibles} convenios={convenios}
          saving={saving} error={modalErr} pacienteSaved={pacienteSaved}
          onClose={() => setModal(null)}
          onSave={guardarCita}
          onCancelar={() => editCitaId && cancelarCita(editCitaId)}
        />
      )}
    </div>
  )
}
