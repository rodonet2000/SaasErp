'use client'

import { useState, useEffect, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { X, Loader2 } from 'lucide-react'
import { createDoctor, updateDoctor, getEspecialidades, getZonas, getAsesores } from '@/actions/doctores'
import type { DoctorConMetricas } from '@/shared/types/database'

interface DoctorFormProps {
  doctor?: DoctorConMetricas
  onSuccess?: () => void
  userRole?: string
}

interface SelectOption {
  id: string
  nombre?: string
  full_name?: string
}

interface DoctorSimilar {
  id: string
  nombre: string
  telefono: string | null
  is_active: boolean
}

export function DoctorForm({ doctor, onSuccess, userRole }: DoctorFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [especialidades, setEspecialidades] = useState<SelectOption[]>([])
  const [zonas, setZonas] = useState<SelectOption[]>([])
  const [asesores, setAsesores] = useState<SelectOption[]>([])

  const isEdit = Boolean(doctor)

  const [nombres, setNombres] = useState(doctor?.nombres ?? '')
  const [apellidoPaterno, setApellidoPaterno] = useState(doctor?.apellido_paterno ?? '')
  const [apellidoMaterno, setApellidoMaterno] = useState(doctor?.apellido_materno ?? '')
  const [similares, setSimilares] = useState<DoctorSimilar[]>([])
  const [confirmarDuplicado, setConfirmarDuplicado] = useState(false)

  useEffect(() => {
    async function loadCatalogs() {
      try {
        const [esp, zon, ase] = await Promise.all([
          getEspecialidades(),
          getZonas(),
          userRole === 'direccion' ? getAsesores() : Promise.resolve([]),
        ])
        setEspecialidades(esp)
        setZonas(zon)
        setAsesores(ase)
      } catch {
        // catalogs are optional — form still usable without them
      }
    }
    loadCatalogs()
  }, [userRole])

  useEffect(() => {
    const texto = `${nombres} ${apellidoPaterno} ${apellidoMaterno}`.trim().replace(/\s+/g, ' ')
    const palabras = texto.split(' ').filter((palabra) => palabra.length >= 3)

    if (palabras.length < 2) {
      setSimilares([])
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: texto })
        if (isEdit && doctor?.id) {
          params.set('excluir_id', doctor.id)
        }
        const res = await fetch(`/api/doctores/similares?${params.toString()}`, {
          signal: controller.signal,
        })
        if (!res.ok) return
        const data: DoctorSimilar[] = await res.json()
        setSimilares(data)
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // silent — el detector de duplicados es best-effort
        }
      }
    }, 400)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [nombres, apellidoPaterno, apellidoMaterno, isEdit, doctor?.id])

  useEffect(() => {
    if (similares.length === 0) {
      setConfirmarDuplicado(false)
    }
  }, [similares])

  function handleSubmit(formData: FormData) {
    setError(null)

    if (!isEdit && similares.length > 0 && !confirmarDuplicado) {
      setConfirmarDuplicado(true)
      return
    }

    startTransition(async () => {
      const result = doctor
        ? await updateDoctor(doctor.id, formData)
        : await createDoctor(formData)

      if (result.error) {
        setError(result.error)
        return
      }

      if (onSuccess) {
        onSuccess()
      } else {
        router.refresh()
      }
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <button
          onClick={onSuccess}
          className="absolute right-4 top-4 rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="mb-6 text-xl font-bold text-gray-900">
          {isEdit ? 'Editar Doctor' : 'Nuevo Doctor'}
        </h2>

        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form action={handleSubmit} className="space-y-4">
          {/* Nombres */}
          <div>
            <label htmlFor="nombres" className="mb-1 block text-sm font-medium text-gray-700">
              Nombres *
            </label>
            <input
              id="nombres"
              name="nombres"
              type="text"
              required
              defaultValue={doctor?.nombres ?? ''}
              onChange={(e) => setNombres(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Apellidos */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="apellido_paterno" className="mb-1 block text-sm font-medium text-gray-700">
                Apellido paterno *
              </label>
              <input
                id="apellido_paterno"
                name="apellido_paterno"
                type="text"
                required
                defaultValue={doctor?.apellido_paterno ?? ''}
                onChange={(e) => setApellidoPaterno(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <div>
              <label htmlFor="apellido_materno" className="mb-1 block text-sm font-medium text-gray-700">
                Apellido materno *
              </label>
              <input
                id="apellido_materno"
                name="apellido_materno"
                type="text"
                required
                defaultValue={doctor?.apellido_materno ?? ''}
                onChange={(e) => setApellidoMaterno(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Telefono + Email */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="telefono" className="mb-1 block text-sm font-medium text-gray-700">
                Telefono
              </label>
              <input
                id="telefono"
                name="telefono"
                type="tel"
                defaultValue={doctor?.telefono ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <div>
              <label htmlFor="email" className="mb-1 block text-sm font-medium text-gray-700">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                defaultValue={doctor?.email ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Especialidad + Zona */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="especialidad_id" className="mb-1 block text-sm font-medium text-gray-700">
                Especialidad
              </label>
              <select
                id="especialidad_id"
                name="especialidad_id"
                defaultValue={doctor?.especialidad_id ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">Sin especialidad</option>
                {especialidades.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="zona_id" className="mb-1 block text-sm font-medium text-gray-700">
                Zona
              </label>
              <select
                id="zona_id"
                name="zona_id"
                defaultValue={doctor?.zona_id ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">Sin zona</option>
                {zonas.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Direccion */}
          <div>
            <label htmlFor="direccion" className="mb-1 block text-sm font-medium text-gray-700">
              Direccion
            </label>
            <input
              id="direccion"
              name="direccion"
              type="text"
              defaultValue={doctor?.direccion ?? ''}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Colonia + CP + Ciudad */}
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="colonia" className="mb-1 block text-sm font-medium text-gray-700">
                Colonia
              </label>
              <input
                id="colonia"
                name="colonia"
                type="text"
                defaultValue={doctor?.colonia ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <div>
              <label htmlFor="codigo_postal" className="mb-1 block text-sm font-medium text-gray-700">
                C.P.
              </label>
              <input
                id="codigo_postal"
                name="codigo_postal"
                type="text"
                maxLength={5}
                defaultValue={doctor?.codigo_postal ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <div>
              <label htmlFor="ciudad" className="mb-1 block text-sm font-medium text-gray-700">
                Ciudad
              </label>
              <input
                id="ciudad"
                name="ciudad"
                type="text"
                defaultValue={doctor?.ciudad ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
          </div>

          {/* Asesor (solo direccion) */}
          {userRole === 'direccion' && (
            <div>
              <label htmlFor="asesor_id" className="mb-1 block text-sm font-medium text-gray-700">
                Asesor asignado
              </label>
              <select
                id="asesor_id"
                name="asesor_id"
                defaultValue={doctor?.asesor_id ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">Sin asignar</option>
                {asesores.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Notas */}
          <div>
            <label htmlFor="notas" className="mb-1 block text-sm font-medium text-gray-700">
              Notas
            </label>
            <textarea
              id="notas"
              name="notas"
              rows={3}
              defaultValue={doctor?.notas ?? ''}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Posibles duplicados */}
          {similares.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-4">
              <p className="mb-2 text-sm font-semibold text-amber-800">
                ⚠ Posibles doctores ya registrados
              </p>
              <ul className="space-y-1.5">
                {similares.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 text-sm text-amber-900">
                    <span className="truncate">
                      {s.nombre}
                      {s.telefono ? ` — ${s.telefono}` : ''}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {s.is_active ? 'Activo' : 'Inactivo'}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-amber-700">
                Verifica que el doctor no exista antes de crear un registro nuevo.
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onSuccess}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 ${
                !isEdit && confirmarDuplicado
                  ? 'bg-amber-500 hover:bg-amber-600'
                  : 'bg-brand-500 hover:bg-brand-600'
              }`}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {!isEdit && confirmarDuplicado
                ? 'Registrar de todas formas'
                : isEdit
                  ? 'Guardar cambios'
                  : 'Crear doctor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
