'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, ExternalLink, Calendar, User } from 'lucide-react'
import { NivelBadge } from './metric-badges'
import { getDoctoresEnRiesgo } from '@/actions/doctores'
import { formatDate } from '@/shared/lib/utils'
import type { DoctorConMetricas } from '@/shared/types/database'

function daysSince(dateStr: string | null): number {
  if (!dateStr) return 999
  const diff = Date.now() - new Date(dateStr).getTime()
  return Math.floor(diff / (1000 * 60 * 60 * 24))
}

export function DoctoresRiesgo() {
  const [doctors, setDoctors] = useState<DoctorConMetricas[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const data = await getDoctoresEnRiesgo()
      setDoctors(data as DoctorConMetricas[])
      setIsLoading(false)
    }
    load()
  }, [])

  const platino = doctors
    .filter((d) => d.nivel_fidelizacion === 'platino')
    .sort((a, b) => daysSince(b.ultima_visita) - daysSince(a.ultima_visita))

  const oro = doctors
    .filter((d) => d.nivel_fidelizacion === 'oro')
    .sort((a, b) => daysSince(b.ultima_visita) - daysSince(a.ultima_visita))

  const totalRiesgo = doctors.length

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-16 animate-pulse rounded-lg bg-gray-100" />
        <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">
        Doctores en riesgo
      </h1>

      {/* Alert banner */}
      {totalRiesgo > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <AlertTriangle className="h-6 w-6 shrink-0 text-red-600" />
          <div>
            <p className="font-semibold text-red-800">
              {totalRiesgo} doctor{totalRiesgo !== 1 ? 'es' : ''} Platino/Oro en
              riesgo
            </p>
            <p className="text-sm text-red-600">
              Doctores de alto valor que estan inactivos o en estado critico.
              Requieren atencion inmediata.
            </p>
          </div>
        </div>
      )}

      {totalRiesgo === 0 && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
          <p className="text-lg font-medium text-gray-500">
            Sin doctores en riesgo
          </p>
          <p className="text-sm text-gray-400">
            Todos los doctores Platino y Oro estan activos
          </p>
        </div>
      )}

      {/* Platino section */}
      {platino.length > 0 && (
        <RiskSection
          title="Platino en riesgo"
          doctors={platino}
          borderColor="border-blue-200"
        />
      )}

      {/* Oro section */}
      {oro.length > 0 && (
        <RiskSection
          title="Oro en riesgo"
          doctors={oro}
          borderColor="border-amber-200"
        />
      )}
    </div>
  )
}

function RiskSection({
  title,
  doctors,
  borderColor,
}: {
  title: string
  doctors: DoctorConMetricas[]
  borderColor: string
}) {
  return (
    <div>
      <h2 className="mb-3 text-lg font-semibold text-gray-900">{title}</h2>
      <div className="space-y-2">
        {doctors.map((doc) => {
          const days = daysSince(doc.ultima_visita)
          return (
            <div
              key={doc.id}
              className={`flex items-center justify-between rounded-xl border bg-white p-4 ${borderColor}`}
            >
              <div className="flex items-center gap-4">
                <NivelBadge nivel={doc.nivel_fidelizacion} />
                <div>
                  <p className="font-medium text-gray-900">{doc.nombre}</p>
                  <div className="mt-1 flex items-center gap-4 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {doc.ultima_visita
                        ? formatDate(doc.ultima_visita)
                        : 'Sin visitas'}
                    </span>
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {doc.asesor_nombre ?? 'Sin asignar'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <span
                  className={`text-sm font-semibold ${
                    days > 60 ? 'text-red-600' : 'text-yellow-600'
                  }`}
                >
                  {days} dias sin visita
                </span>
                <Link
                  href={`/doctores/${doc.id}`}
                  className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Ver perfil
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
