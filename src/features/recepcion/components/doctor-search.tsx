'use client'

import { useRef, useEffect, useState } from 'react'
import { Search, Loader2, UserRound, UserPlus, Check, AlertTriangle, X } from 'lucide-react'
import { useDoctorSearch } from '@/features/recepcion/hooks/use-doctor-search'
import { SIN_REFERENCIA_ID, SIN_REFERENCIA_LABEL } from '@/shared/lib/constants'
import { cn } from '@/shared/lib/utils'

interface DoctorSearchProps {
  onSelect: (doctorId: string, doctorNombre: string) => void
  selectedDoctor?: string
  hasError?: boolean
}

type FormState = 'idle' | 'saving' | 'duplicate'

interface DuplicateDoctor {
  id: string
  nombre: string
}

export function DoctorSearch({ onSelect, selectedDoctor, hasError }: DoctorSearchProps) {
  const { searchTerm, setSearchTerm, results, isLoading } = useDoctorSearch()
  const [isOpen, setIsOpen] = useState(false)
  const [showNewForm, setShowNewForm] = useState(false)
  const [newNombre, setNewNombre] = useState('')
  const [formState, setFormState] = useState<FormState>('idle')
  const [duplicate, setDuplicate] = useState<DuplicateDoctor | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const newInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
        setShowNewForm(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Pre-fill new name with the current search term when form opens
  useEffect(() => {
    if (showNewForm) {
      setNewNombre(searchTerm)
      setFormState('idle')
      setDuplicate(null)
      setTimeout(() => newInputRef.current?.focus(), 50)
    }
  }, [showNewForm, searchTerm])

  function handleSelect(id: string, nombre: string) {
    onSelect(id, nombre)
    setSearchTerm('')
    setIsOpen(false)
    setShowNewForm(false)
  }

  function openNewForm() {
    setShowNewForm(true)
    setIsOpen(true)
  }

  function cancelNewForm() {
    setShowNewForm(false)
    setFormState('idle')
    setDuplicate(null)
  }

  async function handleCreate() {
    const nombre = newNombre.trim()
    if (!nombre) return
    setFormState('saving')
    setDuplicate(null)

    const res = await fetch('/api/doctores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombre }),
    })
    const data = await res.json()

    if (res.status === 409) {
      // Duplicate — show warning with option to use existing
      setFormState('duplicate')
      setDuplicate(data.doctor as DuplicateDoctor)
      return
    }

    if (!res.ok) {
      setFormState('idle')
      return
    }

    // Success — auto-select the new doctor
    handleSelect(data.id, data.nombre)
  }

  const showAddButton = searchTerm.length > 0 && !isLoading

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-sm font-medium text-gray-700 mb-1">
        Doctor que refiere <span className="text-red-500">*</span>
      </label>

      {selectedDoctor ? (
        <div className="flex items-center justify-between rounded-lg border border-gray-300 bg-gray-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 text-gray-500" />
            <span className="text-sm text-gray-900">{selectedDoctor}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect('', '')
              setIsOpen(false)
            }}
            className="text-xs text-red-500 hover:text-red-700"
          >
            Cambiar
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setIsOpen(true)
              setShowNewForm(false)
            }}
            onFocus={() => setIsOpen(true)}
            placeholder="Buscar doctor por nombre..."
            className={cn(
              'block w-full rounded-lg border px-4 py-3 pl-10 text-sm text-gray-900 placeholder-gray-400',
              'focus:outline-none focus:ring-2 focus:ring-brand-500/20',
              hasError
                ? 'border-red-500 focus:border-red-500'
                : 'border-gray-300 focus:border-brand-500'
            )}
          />
          {isLoading && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-gray-400" />
          )}
        </div>
      )}

      {isOpen && !selectedDoctor && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg max-h-72 overflow-y-auto">
          {/* SIN REFERENCIA always first */}
          <button
            type="button"
            onClick={() => handleSelect(SIN_REFERENCIA_ID, SIN_REFERENCIA_LABEL)}
            className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-gray-50 border-b border-gray-100"
          >
            <UserRound className="h-4 w-4 text-gray-400" />
            <span className="font-medium text-gray-700">{SIN_REFERENCIA_LABEL}</span>
          </button>

          {results.map((doctor) => (
            <button
              key={doctor.id}
              type="button"
              onClick={() => handleSelect(doctor.id, doctor.nombre)}
              className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-gray-50"
            >
              <UserRound className="h-4 w-4 text-gray-400" />
              <div>
                <span className="font-medium text-gray-900">{doctor.nombre}</span>
                {doctor.especialidad_nombre && (
                  <span className="ml-2 text-xs text-gray-500">{doctor.especialidad_nombre}</span>
                )}
              </div>
            </button>
          ))}

          {/* Inline new-doctor form */}
          {showNewForm ? (
            <div className="border-t border-gray-100 bg-blue-50 px-4 py-3 space-y-3">
              <p className="text-xs font-semibold text-blue-700 flex items-center gap-1">
                <UserPlus className="h-3.5 w-3.5" />
                Nuevo Doctor
              </p>

              <input
                ref={newInputRef}
                type="text"
                value={newNombre}
                onChange={(e) => {
                  setNewNombre(e.target.value)
                  setFormState('idle')
                  setDuplicate(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreate()
                  if (e.key === 'Escape') cancelNewForm()
                }}
                placeholder="Nombre completo del doctor"
                className="block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />

              {/* Duplicate warning */}
              {formState === 'duplicate' && duplicate && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <div className="flex items-start gap-1.5 mb-2">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-600" />
                    <span>Ya existe un doctor con ese nombre: <strong>{duplicate.nombre}</strong></span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelect(duplicate.id, duplicate.nombre)}
                    className="flex items-center gap-1 rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-200"
                  >
                    <Check className="h-3 w-3" />
                    Usar doctor existente
                  </button>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={!newNombre.trim() || formState === 'saving'}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-brand-500 px-3 py-2 text-xs font-medium text-white hover:bg-brand-600 disabled:opacity-50"
                >
                  {formState === 'saving'
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <UserPlus className="h-3.5 w-3.5" />
                  }
                  {formState === 'saving' ? 'Guardando...' : 'Crear Doctor'}
                </button>
                <button
                  type="button"
                  onClick={cancelNewForm}
                  className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50"
                >
                  <X className="h-3.5 w-3.5" />
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            /* Add new button — shown when user has typed something */
            showAddButton && (
              <button
                type="button"
                onClick={openNewForm}
                className="flex w-full items-center gap-2 border-t border-gray-100 px-4 py-3 text-left text-sm text-brand-600 hover:bg-brand-50"
              >
                <UserPlus className="h-4 w-4" />
                <span className="font-medium">Agregar &ldquo;{searchTerm}&rdquo; como nuevo doctor</span>
              </button>
            )
          )}

          {searchTerm.length > 0 && results.length === 0 && !isLoading && !showNewForm && (
            <div className="px-4 py-2 text-xs text-gray-400">
              No se encontraron doctores con ese nombre
            </div>
          )}
        </div>
      )}
    </div>
  )
}
