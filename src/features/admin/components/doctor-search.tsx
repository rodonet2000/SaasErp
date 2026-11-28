'use client'

import { useState, useRef, useEffect } from 'react'
import { Search, X, User } from 'lucide-react'

interface Doctor {
  id: string
  nombre: string
  email: string | null
}

export function DoctorSearch({ doctors }: { doctors: Doctor[] }) {
  const [query, setQuery]       = useState('')
  const [selected, setSelected] = useState<Doctor | null>(null)
  const [open, setOpen]         = useState(false)
  const containerRef            = useRef<HTMLDivElement>(null)

  const q = query.trim().toLowerCase()
  const filtered = q.length === 0
    ? doctors
    : doctors.filter(d =>
        d.nombre.toLowerCase().includes(q) ||
        (d.email ?? '').toLowerCase().includes(q)
      )

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  function handleSelect(doctor: Doctor) {
    setSelected(doctor)
    setQuery(doctor.nombre)
    setOpen(false)
  }

  function handleClear() {
    setSelected(null)
    setQuery('')
    setOpen(true)
  }

  return (
    <div ref={containerRef} className="relative">
      {/* hidden input que lee la Server Action */}
      <input type="hidden" name="doctor_id" value={selected?.id ?? ''} required />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <input
          type="text"
          value={query}
          onChange={e => { setQuery(e.target.value); setSelected(null); setOpen(true) }}
          onFocus={() => setOpen(true)}
          placeholder="Buscar por nombre o apellido…"
          autoComplete="off"
          className="block w-full rounded-lg border border-gray-300 pl-9 pr-9 py-2.5 text-sm focus:border-brand-500 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Resultados */}
      {open && (
        <ul className="absolute z-20 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg max-h-64 overflow-y-auto">
          {filtered.length > 0 ? (
            filtered.map(d => (
              <li key={d.id}>
                <button
                  type="button"
                  onMouseDown={() => handleSelect(d)}
                  className="flex w-full items-start gap-3 px-4 py-2.5 text-left text-sm hover:bg-gray-50"
                >
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                  <span>
                    <span className="font-medium text-gray-900">{d.nombre}</span>
                    {d.email && (
                      <span className="ml-2 text-xs text-gray-400">{d.email}</span>
                    )}
                  </span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-4 py-3 text-sm text-gray-500">
              Sin resultados para &ldquo;{query}&rdquo;
            </li>
          )}
        </ul>
      )}

      {/* Confirmación de selección */}
      {selected && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-green-700">
          <User className="h-3 w-3" />
          Doctor seleccionado: <strong>{selected.nombre}</strong>
        </p>
      )}
    </div>
  )
}
