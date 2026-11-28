'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import {
  ChevronLeft, ChevronRight, Plus, X, Loader2,
  Clock, User, Phone, FileText, Calendar, Check, AlertCircle, Mail,
} from 'lucide-react'
import { cn } from '@/shared/lib/utils'

// ── Tipos ─────────────────────────────────────────────────────────────────────

interface Cita {
  id: string
  fecha: string
  hora_inicio: string
  hora_fin: string | null
  status: 'agendada' | 'confirmada' | 'atendida' | 'cancelada'
  paciente_id: string | null
  paciente_nombre: string
  paciente_telefono: string | null
  paciente_email: string | null
  paciente_edad: number | null
  paciente_fecha_nacimiento: string | null
  doctor_nombre: string
  doctor_id: string
  estudio_nombre_cat: string | null
  sucursal_nombre: string | null
  notas: string | null
  consideraciones: string[] | null
}

interface Sucursal {
  id: string; nombre: string
  hora_apertura: string; hora_cierre: string
  hora_apertura_sab: string | null; hora_cierre_sab: string | null
}

type Vista = 'dia' | 'semana'

interface FormCita {
  pacNombre:       string
  pacTel:          string
  pacEmail:        string
  pacEdad:         string
  pacFechaNac:     string
  estudio:         string
  fecha:           string
  horaIni:         string
  horaFin:         string
  notas:           string
  status:          string
  consideraciones: string[]
}

const FORM_EMPTY: FormCita = {
  pacNombre: '', pacTel: '', pacEmail: '', pacEdad: '', pacFechaNac: '',
  estudio: '',
  fecha: '', horaIni: '09:00', horaFin: '09:30', notas: '', status: 'agendada',
  consideraciones: [],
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

function computeSlots(ap: string | null | undefined, ci: string | null | undefined): Slot[] {
  if (!ap || !ci) return []
  const ini = parseInt(ap.slice(0, 2), 10)
  const fin = parseInt(ci.slice(0, 2), 10)
  return Array.from({ length: Math.max(fin - ini, 1) }, (_, i) => i + ini)
    .flatMap(h => [0, 15, 30, 45].map(m => ({ h, m })))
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

function fmtDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
function addDays(d: Date, n: number) { const r = new Date(d); r.setDate(r.getDate()+n); return r }
function startOfWeek(d: Date) {
  const r = new Date(d); const day = r.getDay()
  r.setDate(r.getDate() - (day === 0 ? 6 : day - 1)); return r
}
function horaToMin(h: string) { const [hh,mm] = h.split(':').map(Number); return hh*60+(mm??0) }
function normFecha(f: string) { return f.slice(0,10) }

function currentSlot() {
  const now = new Date()
  const tot = now.getHours()*60+now.getMinutes()
  const r   = Math.ceil(tot/30)*30
  const fi  = r+30
  const fmt = (n: number) => `${String(Math.floor(n/60)%24).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`
  return { ini: fmt(r), fin: fmt(fi) }
}

const DIAS  = ['Lun','Mar','Mié','Jue','Vie','Sáb']
const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

// ── CitaCard ──────────────────────────────────────────────────────────────────

function CitaCard({ c, compact=false, onEdit }: { c: Cita; compact?: boolean; onEdit: (c: Cita) => void }) {
  return (
    <div
      draggable
      onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed='move' }}
      onClick={e => { e.stopPropagation(); onEdit(c) }}
      className={cn('cursor-pointer rounded border-l-4 px-2 py-1 text-xs transition hover:opacity-80', STATUS_STYLE[c.status])}
    >
      <div className="font-semibold truncate">{c.hora_inicio.slice(0,5)} {c.paciente_nombre}</div>
      {!compact && c.estudio_nombre_cat && <div className="truncate opacity-60">{c.estudio_nombre_cat}</div>}
      {!compact && c.consideraciones && c.consideraciones.length > 0 && (
        <span className="inline-flex items-center gap-0.5 rounded bg-amber-200 px-1 text-amber-900">
          <AlertCircle className="h-2.5 w-2.5" />
          {c.consideraciones.length === 1 ? c.consideraciones[0].split(' ').slice(0,3).join(' ') : `${c.consideraciones.length} consideraciones`}
        </span>
      )}
    </div>
  )
}

// ── VistaSemana ───────────────────────────────────────────────────────────────

function VistaSemana({ diasSemana, hoy, citas, slots, onCeldaClick, onEdit, onDrop }: {
  diasSemana: Date[]; hoy: Date; citas: Cita[]; slots: Slot[]
  onCeldaClick: (fecha: string, hora: string) => void
  onEdit: (c: Cita) => void
  onDrop: (id: string, fecha: string, min: number) => void
}) {
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[580px]">
        <div className="grid grid-cols-7 border-b border-gray-200 bg-white sticky top-0 z-10">
          <div className="py-2 text-center text-xs text-gray-400">Hora</div>
          {diasSemana.map((d,i) => {
            const esHoy = fmtDate(d) === fmtDate(hoy)
            return (
              <div key={i} className="py-2 text-center">
                <div className="text-xs text-gray-500">{DIAS[i]}</div>
                <div className={cn('mx-auto mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold',
                  esHoy ? 'bg-blue-600 text-white' : 'text-gray-800'
                )}>{d.getDate()}</div>
              </div>
            )
          })}
        </div>
        <div>
          {slots.map(({ h, m }) => {
            const isHour = m === 0
            const slotMin = h*60+m
            return (
              <div key={`${h}-${m}`} className={cn('grid grid-cols-7 min-h-[14px]',
                isHour ? 'border-t border-gray-300' : 'border-t border-dashed border-gray-200'
              )}>
                <div className={cn('pr-2 text-right leading-none select-none',
                  isHour ? 'text-xs font-bold text-gray-700 pt-0.5' : 'text-[9px] text-gray-300 pt-0.5'
                )}>
                  {isHour ? `${String(h).padStart(2,'0')}:00` : `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`}
                </div>
                {diasSemana.map((d,i) => {
                  const fechaStr = fmtDate(d)
                  const citasSlot = citas.filter(c => normFecha(c.fecha) === fechaStr && horaToMin(c.hora_inicio) >= slotMin && horaToMin(c.hora_inicio) < slotMin+15)
                  return (
                    <div key={i}
                      onClick={() => onCeldaClick(fechaStr, `${String(h).padStart(2,'0')}:${String(m).padStart(2,'00')}`)}
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) onDrop(id, fechaStr, slotMin) }}
                      className="border-l border-gray-200 p-0.5 space-y-0.5 cursor-pointer bg-[#FFFEF0] hover:bg-amber-100"
                    >
                      {citasSlot.map(c => <CitaCard key={c.id} c={c} compact onEdit={onEdit} />)}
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

function VistaDia({ fechaActual, citas, slots, onCeldaClick, onEdit, onDrop }: {
  fechaActual: Date; citas: Cita[]; slots: Slot[]
  onCeldaClick: (fecha: string, hora: string) => void
  onEdit: (c: Cita) => void
  onDrop: (id: string, fecha: string, min: number) => void
}) {
  const fechaStr = fmtDate(fechaActual)
  const citasDia = citas.filter(c => normFecha(c.fecha) === fechaStr)
  return (
    <div>
      {slots.map(({ h, m }) => {
        const isHour = m === 0
        const slotMin = h*60+m
        const citasSlot = citasDia.filter(c => horaToMin(c.hora_inicio) >= slotMin && horaToMin(c.hora_inicio) < slotMin+15)
        return (
          <div key={`${h}-${m}`} className={cn('flex gap-4 min-h-[16px] bg-[#FFFEF0]',
            isHour ? 'border-t border-gray-300' : 'border-t border-dashed border-gray-200'
          )}>
            <div className={cn('w-14 shrink-0 text-right leading-none pr-2 select-none',
              isHour ? 'text-sm font-bold text-gray-700 pt-0.5' : 'text-[10px] text-gray-300 pt-0.5'
            )}>
              {isHour ? `${String(h).padStart(2,'0')}:00` : `${String(h).padStart(2,'0')}:${String(m).padStart(2,'00')}`}
            </div>
            <div className="flex-1 py-0.5 space-y-0.5 cursor-pointer hover:bg-amber-100"
              onClick={() => { if (!citasSlot.length) onCeldaClick(fechaStr, `${String(h).padStart(2,'0')}:${String(m).padStart(2,'00')}`) }}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) onDrop(id, fechaStr, slotMin) }}
            >
              {citasSlot.map(c => <CitaCard key={c.id} c={c} onEdit={onEdit} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Modal ─────────────────────────────────────────────────────────────────────

function CitaModal({ mode, form, onChange, saving, error, onClose, onSave, onCancelar }: {
  mode: 'new' | 'edit'; form: FormCita
  onChange: (p: Partial<FormCita>) => void
  saving: boolean; error: string
  onClose: () => void; onSave: () => void; onCancelar: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white shadow-2xl flex flex-col max-h-[90vh]">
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
              <User className="h-3.5 w-3.5" /> Datos del Paciente
            </p>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nombre completo *</label>
              <input type="text" value={form.pacNombre} onChange={e => onChange({ pacNombre: e.target.value })}
                placeholder="Nombre completo"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                  <Phone className="h-3 w-3" /> Teléfono
                </label>
                <input type="tel" value={form.pacTel} onChange={e => onChange({ pacTel: e.target.value })}
                  placeholder="10 dígitos"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Edad</label>
                <input type="number" value={form.pacEdad} onChange={e => onChange({ pacEdad: e.target.value })}
                  placeholder="Años" min="0" max="150"
                  className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Mail className="h-3 w-3" /> Correo electrónico
              </label>
              <input type="email" value={form.pacEmail} onChange={e => onChange({ pacEmail: e.target.value })}
                placeholder="correo@ejemplo.com"
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Fecha de nacimiento
              </label>
              <input type="date" value={form.pacFechaNac} onChange={e => onChange({ pacFechaNac: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Estudio */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo de estudio</label>
            <input type="text" value={form.estudio} onChange={e => onChange({ estudio: e.target.value })}
              placeholder="Ej. Ultrasonido, Tomografía..."
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Fecha y hora */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-1">
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> Fecha *
              </label>
              <input type="date" value={form.fecha} onChange={e => onChange({ fecha: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> Inicio *
              </label>
              <input type="time" value={form.horaIni} onChange={e => onChange({ horaIni: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Fin</label>
              <input type="time" value={form.horaFin} onChange={e => onChange({ horaFin: e.target.value })}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Estado (solo edición) */}
          {mode === 'edit' && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Estado</label>
              <div className="flex gap-2 flex-wrap">
                {(['agendada', 'confirmada', 'atendida'] as const).map(s => (
                  <button key={s} type="button" onClick={() => onChange({ status: s })}
                    className={cn('rounded-full px-3 py-1 text-xs font-medium border transition',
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
            <textarea value={form.notas} onChange={e => onChange({ notas: e.target.value })}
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

          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        </div>

        <div className="flex justify-end gap-3 border-t px-6 py-4 shrink-0">
          <button onClick={onClose} className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200">
            Cerrar
          </button>
          <button onClick={onSave} disabled={saving}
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

export function PortalAgendaView({ sucursales, sucursalDefault }: Props) {
  const [vista, setVista]             = useState<Vista>('semana')
  const [hoy]                         = useState(new Date())
  const [fechaActual, setFechaActual] = useState(new Date())
  const [sucursalId, setSucursalId]   = useState(sucursalDefault ?? '')
  const [citas, setCitas]             = useState<Cita[]>([])
  const [loading, setLoading]         = useState(false)

  const [modal, setModal]         = useState<'new' | 'edit' | null>(null)
  const [editCitaId, setEditCitaId] = useState<string | null>(null)
  const [form, setForm]           = useState<FormCita>({ ...FORM_EMPTY })
  const [saving, setSaving]       = useState(false)
  const [modalErr, setModalErr]   = useState('')

  const sucursalSel = useMemo(() => sucursales.find(s => s.id === sucursalId) ?? null, [sucursales, sucursalId])

  const slotsBase = useMemo(() => {
    if (!sucursalSel) return SLOTS_DEFAULT
    const slots = computeSlots(sucursalSel.hora_apertura, sucursalSel.hora_cierre)
    return slots.length > 0 ? slots : SLOTS_DEFAULT
  }, [sucursalSel])

  const slotsDia = useMemo(() => {
    if (!sucursalSel) return SLOTS_DEFAULT
    const esSab = fechaActual.getDay() === 6
    const ap = (esSab && sucursalSel.hora_apertura_sab) ? sucursalSel.hora_apertura_sab : sucursalSel.hora_apertura
    const ci = (esSab && sucursalSel.hora_cierre_sab)   ? sucursalSel.hora_cierre_sab   : sucursalSel.hora_cierre
    const slots = computeSlots(ap, ci)
    return slots.length > 0 ? slots : SLOTS_DEFAULT
  }, [sucursalSel, fechaActual])

  const rangoFechas = useCallback(() => {
    if (vista === 'dia') { const f = fmtDate(fechaActual); return { inicio: f, fin: f } }
    const lunes = startOfWeek(fechaActual)
    return { inicio: fmtDate(lunes), fin: fmtDate(addDays(lunes, 5)) }
  }, [vista, fechaActual])

  const fetchCitas = useCallback(async () => {
    setLoading(true)
    const { inicio, fin } = rangoFechas()
    const params = new URLSearchParams({ fecha_inicio: inicio, fecha_fin: fin })
    if (sucursalId) params.set('sucursal_id', sucursalId)
    const res = await fetch(`/api/portal/citas?${params}`)
    if (res.ok) setCitas(await res.json())
    setLoading(false)
  }, [rangoFechas, sucursalId])

  useEffect(() => { fetchCitas() }, [fetchCitas])

  const navAnterior  = () => setFechaActual(d => addDays(d, vista === 'dia' ? -1 : -7))
  const navSiguiente = () => setFechaActual(d => addDays(d, vista === 'dia' ? 1 : 7))
  const irHoy        = () => setFechaActual(new Date())

  function abrirNueva(fechaPre?: string, horaPre?: string) {
    const ini = horaPre ?? currentSlot().ini
    const [hh, mm] = ini.split(':').map(Number)
    const finMin = hh*60+mm+30
    const fin = `${String(Math.floor(finMin/60)%24).padStart(2,'0')}:${String(finMin%60).padStart(2,'00')}`
    setModal('new'); setEditCitaId(null); setModalErr('')
    setForm({ ...FORM_EMPTY, fecha: fechaPre ?? fmtDate(new Date()), horaIni: ini, horaFin: fin })
  }

  function abrirEditar(c: Cita) {
    setModal('edit'); setEditCitaId(c.id); setModalErr('')
    setForm({
      pacNombre:       c.paciente_nombre,
      pacTel:          c.paciente_telefono ?? '',
      pacEmail:        c.paciente_email ?? '',
      pacEdad:         c.paciente_edad?.toString() ?? '',
      pacFechaNac:     c.paciente_fecha_nacimiento?.slice(0,10) ?? '',
      estudio:         c.estudio_nombre_cat ?? '',
      fecha:           normFecha(c.fecha),
      horaIni:         c.hora_inicio.slice(0,5),
      horaFin:         c.hora_fin?.slice(0,5) ?? '',
      notas:           c.notas ?? '',
      status:          c.status,
      consideraciones: c.consideraciones ?? [],
    })
  }

  async function guardarCita() {
    if (!form.pacNombre.trim()) { setModalErr('Nombre del paciente requerido'); return }
    if (!form.fecha || !form.horaIni) { setModalErr('Fecha y hora de inicio requeridas'); return }
    setSaving(true); setModalErr('')

    const body = {
      id:               editCitaId ?? undefined,
      sucursal_id:      sucursalId || null,
      paciente_nombre:  form.pacNombre.trim(),
      paciente_telefono: form.pacTel || null,
      paciente_email:   form.pacEmail || null,
      paciente_edad:    form.pacEdad ? parseInt(form.pacEdad, 10) : null,
      paciente_fecha_nacimiento: form.pacFechaNac || null,
      estudio_nombre:   form.estudio || null,
      fecha:            form.fecha,
      hora_inicio:      form.horaIni,
      hora_fin:         form.horaFin || null,
      notas:            form.notas || null,
      status:           form.status,
      consideraciones:  form.consideraciones.length > 0 ? form.consideraciones : null,
    }

    const method = editCitaId ? 'PATCH' : 'POST'
    const res = await fetch('/api/portal/citas', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) { setModalErr(data.error ?? 'Error al guardar'); setSaving(false); return }
    setSaving(false); setModal(null); fetchCitas()
  }

  async function cancelarCita(id: string) {
    if (!confirm('¿Cancelar esta cita?')) return
    await fetch(`/api/portal/citas?id=${id}`, { method: 'DELETE' })
    setModal(null); fetchCitas()
  }

  async function moveCita(citaId: string, nuevaFecha: string, minutos: number) {
    const cita = citas.find(c => c.id === citaId)
    if (!cita) return
    const hh = Math.floor(minutos/60), mm = minutos%60
    const horaIni = `${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'00')}`
    let horaFin: string | null = null
    if (cita.hora_fin) {
      const dur = horaToMin(cita.hora_fin) - horaToMin(cita.hora_inicio)
      const fin = minutos+dur
      horaFin = `${String(Math.floor(fin/60)).padStart(2,'0')}:${String(fin%60).padStart(2,'00')}`
    }
    setCitas(prev => prev.map(c => c.id === citaId ? { ...c, fecha: nuevaFecha, hora_inicio: horaIni, hora_fin: horaFin } : c))
    await fetch('/api/portal/citas', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: citaId, fecha: nuevaFecha, hora_inicio: horaIni, hora_fin: horaFin }),
    })
  }

  const diasSemana = useMemo(() => {
    const lunes = startOfWeek(fechaActual)
    return Array.from({ length: 6 }, (_, i) => addDays(lunes, i))
  }, [fechaActual])

  const tituloNav = vista === 'dia'
    ? `${fechaActual.getDate()} de ${MESES[fechaActual.getMonth()]} ${fechaActual.getFullYear()}`
    : `Semana del ${diasSemana[0].getDate()} al ${diasSemana[5].getDate()} de ${MESES[diasSemana[5].getMonth()]} ${diasSemana[5].getFullYear()}`

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button onClick={navAnterior} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"><ChevronLeft className="h-5 w-5" /></button>
          <button onClick={irHoy} className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">Hoy</button>
          <button onClick={navSiguiente} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"><ChevronRight className="h-5 w-5" /></button>
          <span className="ml-2 text-sm font-semibold text-gray-800">{tituloNav}</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {sucursales.length > 0 && (
            <select value={sucursalId} onChange={e => setSucursalId(e.target.value)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700"
            >
              <option value="">Todas las sucursales</option>
              {sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          )}
          <div className="flex rounded-lg border border-gray-200 overflow-hidden">
            {(['dia','semana'] as Vista[]).map(v => (
              <button key={v} onClick={() => setVista(v)}
                className={cn('px-3 py-1.5 text-sm font-medium transition',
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
              const defaultFecha = (vista === 'dia' || diasSemana.some(d => fmtDate(d) === todayStr))
                ? (vista === 'dia' ? fmtDate(fechaActual) : todayStr)
                : fmtDate(diasSemana[0])
              abrirNueva(defaultFecha)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Nueva cita
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 text-xs text-gray-500">
        <span>{loading ? 'Cargando...' : `${citas.length} cita${citas.length !== 1 ? 's' : ''}`}</span>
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
          <VistaSemana diasSemana={diasSemana} hoy={hoy} citas={citas} slots={slotsBase}
            onCeldaClick={abrirNueva} onEdit={abrirEditar} onDrop={moveCita}
          />
        ) : (
          <VistaDia fechaActual={fechaActual} citas={citas} slots={slotsDia}
            onCeldaClick={abrirNueva} onEdit={abrirEditar} onDrop={moveCita}
          />
        )}
      </div>

      {modal && (
        <CitaModal
          mode={modal} form={form} onChange={p => setForm(f => ({ ...f, ...p }))}
          saving={saving} error={modalErr}
          onClose={() => setModal(null)}
          onSave={guardarCita}
          onCancelar={() => editCitaId && cancelarCita(editCitaId)}
        />
      )}
    </div>
  )
}
