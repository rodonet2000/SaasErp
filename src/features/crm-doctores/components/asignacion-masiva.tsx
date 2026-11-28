'use client'

import { useState, useEffect, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Loader2, Users } from 'lucide-react'
import { NivelBadge } from './metric-badges'
import {
  getDoctoresConMetricas,
  getAsesores,
  getZonas,
  asignarCarteraMasiva,
} from '@/actions/doctores'
import { NIVELES_FIDELIZACION } from '@/shared/lib/constants'
import type { DoctorConMetricas, NivelFidelizacion } from '@/shared/types/database'

interface SelectOption {
  id: string
  nombre?: string
  full_name?: string
}

export function AsignacionMasiva() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [doctors, setDoctors] = useState<DoctorConMetricas[]>([])
  const [asesores, setAsesores] = useState<SelectOption[]>([])
  const [zonas, setZonas] = useState<SelectOption[]>([])

  const [zonaFilter, setZonaFilter] = useState('')
  const [nivelFilter, setNivelFilter] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [asesorId, setAsesorId] = useState('')
  const [showConfirm, setShowConfirm] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  useEffect(() => {
    async function loadCatalogs() {
      const [zon, ase] = await Promise.all([getZonas(), getAsesores()])
      setZonas(zon)
      setAsesores(ase)
    }
    loadCatalogs()
  }, [])

  useEffect(() => {
    async function fetchDoctors() {
      const result = await getDoctoresConMetricas({
        zona: zonaFilter || undefined,
        nivel: (nivelFilter as NivelFidelizacion) || undefined,
        per_page: 200,
      })
      if (result.data) {
        setDoctors(result.data as DoctorConMetricas[])
      }
    }
    fetchDoctors()
  }, [zonaFilter, nivelFilter])

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function toggleSelectAll() {
    if (selected.size === doctors.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(doctors.map((d) => d.id)))
    }
  }

  function handleAssign() {
    if (!asesorId || selected.size === 0) return
    setFeedback(null)

    startTransition(async () => {
      const result = await asignarCarteraMasiva(
        Array.from(selected),
        asesorId
      )
      if (result.error) {
        setFeedback({ type: 'error', message: result.error })
      } else {
        setFeedback({
          type: 'success',
          message: `Se asignaron ${result.count} doctores correctamente`,
        })
        setSelected(new Set())
        setShowConfirm(false)
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">
        Asignacion masiva de cartera
      </h1>

      {feedback && (
        <div
          className={`rounded-lg p-3 text-sm ${
            feedback.type === 'success'
              ? 'bg-green-50 text-green-700'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-4 rounded-xl border border-gray-200 bg-white p-4">
        <select
          value={zonaFilter}
          onChange={(e) => setZonaFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Todas las zonas</option>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>
              {z.nombre}
            </option>
          ))}
        </select>

        <select
          value={nivelFilter}
          onChange={(e) => setNivelFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
        >
          <option value="">Todos los niveles</option>
          {NIVELES_FIDELIZACION.map((n) => (
            <option key={n.value} value={n.value}>
              {n.label}
            </option>
          ))}
        </select>

        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-gray-500">
            {selected.size} seleccionados
          </span>
          <select
            value={asesorId}
            onChange={(e) => setAsesorId(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">Seleccionar asesor</option>
            {asesores.map((a) => (
              <option key={a.id} value={a.id}>
                {a.full_name}
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowConfirm(true)}
            disabled={selected.size === 0 || !asesorId}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
          >
            Asignar {selected.size} doctores
          </button>
        </div>
      </div>

      {/* Table */}
      {doctors.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
          <Users className="mb-4 h-12 w-12 text-gray-300" />
          <p className="text-gray-500">Sin doctores para mostrar</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      selected.size === doctors.length && doctors.length > 0
                    }
                    onChange={toggleSelectAll}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Nombre
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Zona
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Nivel
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  Asesor actual
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {doctors.map((doc) => (
                <tr key={doc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={selected.has(doc.id)}
                      onChange={() => toggleSelect(doc.id)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-gray-900">
                    {doc.nombre}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                    {doc.zona_nombre ?? '---'}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <NivelBadge nivel={doc.nivel_fidelizacion} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
                    {doc.asesor_nombre ?? 'Sin asignar'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation dialog */}
      {showConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h3 className="mb-2 text-lg font-bold text-gray-900">
              Confirmar asignacion
            </h3>
            <p className="mb-6 text-sm text-gray-600">
              Se asignaran {selected.size} doctores al asesor seleccionado.
              Esta accion reemplazara el asesor actual de cada doctor.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowConfirm(false)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleAssign}
                disabled={isPending}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
