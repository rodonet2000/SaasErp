'use client'

import { useState } from 'react'
import { ChevronRight, ChevronLeft, Check, CalendarDays, Clock, User } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import type { HorarioDisponible } from '@/shared/types/portal.types'
import { TIPOS_ESTUDIO } from '@/shared/types/portal.types'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'

interface Sucursal { id: string; nombre: string }

interface ScheduleWizardProps {
  sucursales: Sucursal[]
  onSubmit: (data: FormData) => Promise<{ error?: string }>
}

interface WizardData {
  sucursal_id: string
  horario_id: string
  fecha_hora: string
  paciente_nombre: string
  paciente_telefono: string
  paciente_fecha_nacimiento: string
  tipo_estudio: string
  notas_clinicas: string
}

const STEPS = [
  { id: 1, label: 'Sucursal y Fecha', icon: CalendarDays },
  { id: 2, label: 'Horario', icon: Clock },
  { id: 3, label: 'Datos del Paciente', icon: User },
]

export function ScheduleWizard({ sucursales, onSubmit }: ScheduleWizardProps) {
  const [step, setStep] = useState(1)
  const [data, setData] = useState<Partial<WizardData>>({})
  const [horarios, setHorarios] = useState<HorarioDisponible[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [selectedDate, setSelectedDate] = useState('')

  // Calcular la fecha mínima (mañana)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const minDate = tomorrow.toISOString().split('T')[0]

  async function fetchHorarios(sucursalId: string, fecha: string) {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/portal/horarios?sucursal_id=${sucursalId}&fecha=${fecha}`)
      const json = await res.json()
      setHorarios(json.horarios ?? [])
    } catch {
      setError('No se pudo cargar la disponibilidad. Intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  function handleStep1Next() {
    if (!data.sucursal_id || !selectedDate) {
      setError('Selecciona una sucursal y una fecha.')
      return
    }
    setError(null)
    fetchHorarios(data.sucursal_id, selectedDate)
    setStep(2)
  }

  function handleStep2Next(horario: HorarioDisponible) {
    setData(prev => ({
      ...prev,
      horario_id: horario.id,
      fecha_hora: `${horario.fecha}T${horario.hora_inicio}`,
    }))
    setStep(3)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!data.paciente_nombre?.trim() || !data.tipo_estudio) {
      setError('Completa todos los campos requeridos.')
      return
    }
    setSubmitting(true)
    setError(null)

    const formData = new FormData()
    Object.entries({ ...data, fecha: selectedDate }).forEach(([k, v]) => {
      if (v) formData.set(k, v)
    })

    const result = await onSubmit(formData)
    setSubmitting(false)

    if (result?.error) {
      setError(result.error)
    } else {
      setSuccess(true)
    }
  }

  if (success) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-8 h-8 text-green-600" />
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">¡Cita agendada con éxito!</h2>
        <p className="text-gray-500 mb-1">
          Se ha registrado la cita para <strong>{data.paciente_nombre}</strong>
        </p>
        {data.fecha_hora && (
          <p className="text-brand-600 font-medium">
            {format(parseISO(data.fecha_hora), "EEEE d 'de' MMMM 'a las' HH:mm 'h'", { locale: es })}
          </p>
        )}
        <p className="text-gray-400 text-sm mt-4">
          Recibirás confirmación por WhatsApp en breve.
        </p>
        <button
          onClick={() => { setStep(1); setData({}); setSuccess(false); setSelectedDate('') }}
          className="mt-6 px-6 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors"
        >
          Agendar otra cita
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stepper */}
      <nav aria-label="Pasos del agendamiento">
        <ol className="flex items-center gap-0">
          {STEPS.map((s, idx) => {
            const Icon = s.icon
            const isDone = step > s.id
            const isCurrent = step === s.id
            return (
              <li key={s.id} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center">
                  <div className={cn(
                    'w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-colors',
                    isDone  ? 'bg-brand-500 border-brand-500 text-white' :
                    isCurrent ? 'border-brand-500 text-brand-600 bg-brand-50' :
                    'border-gray-300 text-gray-400 bg-white'
                  )}>
                    {isDone ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </div>
                  <span className={cn('text-xs mt-1 font-medium hidden sm:block', isCurrent ? 'text-brand-600' : 'text-gray-400')}>
                    {s.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <div className={cn('flex-1 h-0.5 mx-2 mb-4 sm:mb-6', step > s.id ? 'bg-brand-500' : 'bg-gray-200')} />
                )}
              </li>
            )
          })}
        </ol>
      </nav>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Paso 1: Sucursal y fecha */}
      {step === 1 && (
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Sucursal <span className="text-red-500">*</span>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {sucursales.map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setData(prev => ({ ...prev, sucursal_id: s.id }))}
                  className={cn(
                    'px-4 py-3 rounded-lg border-2 text-sm font-medium text-left transition-colors',
                    data.sucursal_id === s.id
                      ? 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-gray-200 hover:border-gray-300 text-gray-700'
                  )}
                >
                  {s.nombre}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="fecha" className="block text-sm font-medium text-gray-700 mb-1">
              Fecha deseada <span className="text-red-500">*</span>
            </label>
            <input
              id="fecha"
              type="date"
              min={minDate}
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleStep1Next}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors"
            >
              Ver disponibilidad <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Paso 2: Horario */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 mb-2">
            <button type="button" onClick={() => setStep(1)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <p className="text-sm text-gray-600">
              Disponibilidad para <strong>{selectedDate && format(new Date(selectedDate + 'T00:00:00'), "EEEE d 'de' MMMM", { locale: es })}</strong>
            </p>
          </div>

          {loading ? (
            <div className="flex justify-center py-8">
              <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : horarios.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Clock className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm">No hay horarios disponibles para esta fecha.</p>
              <button type="button" onClick={() => setStep(1)} className="text-xs text-brand-500 hover:underline mt-1">
                Elegir otra fecha
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {horarios.map(h => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => handleStep2Next(h)}
                  className={cn(
                    'py-3 px-2 rounded-lg border text-sm font-medium transition-colors text-center',
                    data.horario_id === h.id
                      ? 'border-brand-500 bg-brand-500 text-white'
                      : 'border-gray-200 hover:border-brand-400 hover:bg-brand-50 text-gray-700'
                  )}
                >
                  {h.hora_inicio.substring(0, 5)}
                  <span className="block text-xs opacity-60">{h.capacidad - h.ocupados} disp.</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Paso 3: Datos del paciente */}
      {step === 3 && (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex items-center gap-2 mb-2">
            <button type="button" onClick={() => setStep(2)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
              <ChevronLeft className="w-5 h-5" />
            </button>
            {data.fecha_hora && (
              <p className="text-sm text-gray-600">
                Cita para el <strong>{format(parseISO(data.fecha_hora), "d 'de' MMMM 'a las' HH:mm 'h'", { locale: es })}</strong>
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Nombre del paciente <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={data.paciente_nombre ?? ''}
                onChange={e => setData(prev => ({ ...prev, paciente_nombre: e.target.value }))}
                className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder="Nombre completo del paciente"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Teléfono del paciente</label>
              <input
                type="tel"
                value={data.paciente_telefono ?? ''}
                onChange={e => setData(prev => ({ ...prev, paciente_telefono: e.target.value }))}
                className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder="555 000 0000"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de nacimiento</label>
              <input
                type="date"
                value={data.paciente_fecha_nacimiento ?? ''}
                onChange={e => setData(prev => ({ ...prev, paciente_fecha_nacimiento: e.target.value }))}
                className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Tipo de estudio solicitado <span className="text-red-500">*</span>
              </label>
              <select
                required
                value={data.tipo_estudio ?? ''}
                onChange={e => setData(prev => ({ ...prev, tipo_estudio: e.target.value }))}
                className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="">Seleccionar estudio...</option>
                {TIPOS_ESTUDIO.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Notas clínicas (opcional)
              </label>
              <textarea
                rows={3}
                value={data.notas_clinicas ?? ''}
                onChange={e => setData(prev => ({ ...prev, notas_clinicas: e.target.value }))}
                className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 resize-none"
                placeholder="Indicaciones especiales, alergias, motivo de estudio..."
              />
            </div>
          </div>

          <div className="flex justify-between items-center pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex items-center gap-1 px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
            >
              <ChevronLeft className="w-4 h-4" /> Anterior
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-6 py-2.5 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Agendando...</>
              ) : (
                <><Check className="w-4 h-4" /> Confirmar Cita</>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
