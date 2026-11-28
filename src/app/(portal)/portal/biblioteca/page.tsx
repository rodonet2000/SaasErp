import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { BookOpen, Lock, Tag, Calendar } from 'lucide-react'
import { TIER_PERMISSIONS, TIER_LABELS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

export default async function BibliotecaPage() {
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null }>(
    'SELECT doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile?.doctor_id) redirect('/portal-login')

  const { rows: membresiasRows } = await pool.query<{ tier: string }>(
    'SELECT tier FROM doctor_membresias WHERE doctor_id = $1',
    [profile.doctor_id]
  )
  const membresia = membresiasRows[0] ?? null

  const tier = (membresia?.tier ?? 'esencial') as TierMembresia
  const permissions = TIER_PERMISSIONS[tier]

  if (!permissions.biblioteca_casos) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Biblioteca de Casos Clínicos</h1>
          <p className="text-gray-500 text-sm mt-0.5">Casos curados por el Dr. Raúl</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <div className="w-14 h-14 bg-purple-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Lock className="w-7 h-7 text-purple-400" />
          </div>
          <h2 className="text-lg font-bold text-gray-900 mb-2">Exclusivo para Membresía Platino</h2>
          <p className="text-gray-500 text-sm max-w-md mx-auto">
            Accede a una selección curada de casos clínicos complejos: tomografías CBCT avanzadas,
            planificación de guías quirúrgicas, casos de ortodoncia y más.
          </p>
          <p className="text-xs text-gray-400 mt-4">
            Tu membresía actual: <strong className="text-gray-600">{TIER_LABELS[tier]}</strong>
          </p>
          <p className="text-xs text-gray-400 mt-1">Contacta a la clínica para mejorar tu membresía a Platino</p>
        </div>
      </div>
    )
  }

  // Cargar casos clínicos publicados del tenant
  const { rows: doctorRows } = await pool.query<{ tenant_id: string }>(
    'SELECT tenant_id FROM doctores WHERE id = $1',
    [profile.doctor_id]
  )
  const doctorData = doctorRows[0] ?? null

  const { rows: casos } = await pool.query<{
    id: string
    titulo: string
    descripcion: string | null
    tipo_estudio: string | null
    imagen_portada: string | null
    tags: string[] | null
    publicado_en: string | null
  }>(
    `SELECT id, titulo, descripcion, tipo_estudio, imagen_portada, tags, publicado_en
     FROM casos_clinicos
     WHERE tenant_id = $1 AND is_published = true
     ORDER BY publicado_en DESC`,
    [doctorData?.tenant_id ?? '']
  )

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Biblioteca de Casos Clínicos</h1>
        <p className="text-gray-500 text-sm mt-0.5">
          Casos clínicos seleccionados por el Dr. Raúl — Exclusivo Platino
        </p>
      </div>

      {!casos || casos.length === 0 ? (
        <div className="text-center py-16">
          <BookOpen className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">Próximamente</p>
          <p className="text-gray-400 text-sm mt-1">
            El Dr. Raúl está preparando los primeros casos clínicos. ¡Vuelve pronto!
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {casos.map((caso) => (
            <div key={caso.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow group">
              {caso.imagen_portada ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={caso.imagen_portada}
                  alt={caso.titulo}
                  className="w-full h-36 object-cover group-hover:opacity-90 transition-opacity"
                />
              ) : (
                <div className="w-full h-36 bg-gradient-to-br from-purple-50 to-indigo-100 flex items-center justify-center">
                  <BookOpen className="w-8 h-8 text-purple-300" />
                </div>
              )}
              <div className="p-4">
                {caso.tipo_estudio && (
                  <span className="text-xs font-semibold text-purple-600 bg-purple-50 px-2 py-0.5 rounded-full">
                    {caso.tipo_estudio}
                  </span>
                )}
                <h3 className="font-semibold text-gray-900 mt-2 line-clamp-2 text-sm">{caso.titulo}</h3>
                {caso.descripcion && (
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{caso.descripcion}</p>
                )}
                {caso.tags && caso.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {caso.tags.slice(0, 3).map(tag => (
                      <span key={tag} className="flex items-center gap-0.5 text-xs text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded">
                        <Tag className="w-2.5 h-2.5" /> {tag}
                      </span>
                    ))}
                  </div>
                )}
                {caso.publicado_en && (
                  <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    {format(new Date(caso.publicado_en), "d MMM yyyy", { locale: es })}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
