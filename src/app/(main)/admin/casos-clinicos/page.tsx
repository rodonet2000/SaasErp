import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { BookOpen, Plus, Eye, EyeOff } from 'lucide-react'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

async function createCaso(formData: FormData) {
  'use server'
  const session = await getSession()
  if (!session) return

  const { rows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = rows[0] ?? null

  if (profile?.role !== 'direccion') return

  const tags = (formData.get('tags') as string)?.split(',').map((t: string) => t.trim()).filter(Boolean) ?? []

  await pool.query(
    `INSERT INTO casos_clinicos
       (tenant_id, titulo, descripcion, tipo_estudio, contenido, imagen_portada, tags, is_published, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8)`,
    [
      profile.tenant_id,
      formData.get('titulo') as string,
      (formData.get('descripcion') as string) || null,
      (formData.get('tipo_estudio') as string) || null,
      (formData.get('contenido') as string) || null,
      (formData.get('imagen_portada') as string) || null,
      tags.length > 0 ? tags : null,
      session.userId,
    ]
  )

  redirect('/admin/casos-clinicos')
}

async function togglePublish(formData: FormData) {
  'use server'
  const id = formData.get('id') as string
  const current = formData.get('published') === 'true'

  await pool.query(
    `UPDATE casos_clinicos
     SET is_published = $1, publicado_en = $2
     WHERE id = $3`,
    [!current, !current ? new Date().toISOString() : null, id]
  )

  redirect('/admin/casos-clinicos')
}

export default async function CasosClanicosAdminPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (profile?.role !== 'direccion') redirect('/dashboard')

  const { rows: casos } = await pool.query<{
    id: string
    titulo: string
    descripcion: string | null
    tipo_estudio: string | null
    is_published: boolean
    publicado_en: string | null
    tags: string[] | null
    created_at: string
  }>(
    `SELECT id, titulo, descripcion, tipo_estudio, is_published, publicado_en, tags, created_at
     FROM casos_clinicos
     WHERE tenant_id = $1
     ORDER BY created_at DESC`,
    [profile.tenant_id ?? '']
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Biblioteca de Casos Clínicos</h1>
        <p className="text-gray-500 text-sm mt-0.5">Contenido exclusivo para doctores Platino</p>
      </div>

      {/* Formulario nuevo caso */}
      <details className="bg-white rounded-xl border border-gray-200">
        <summary className="flex items-center gap-2 px-5 py-4 cursor-pointer font-semibold text-gray-800 hover:bg-gray-50 rounded-xl select-none">
          <Plus className="w-4 h-4 text-brand-500" />
          Agregar caso clínico
        </summary>
        <div className="px-5 pb-5 border-t border-gray-100 pt-4">
          <form action={createCaso} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Título *</label>
                <input type="text" name="titulo" required className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" placeholder="Ej. Planificación CBCT para implante unitario maxilar" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de estudio</label>
                <select name="tipo_estudio" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm">
                  <option value="">Seleccionar...</option>
                  <option>CBCT</option>
                  <option>Panorámica</option>
                  <option>iTero</option>
                  <option>Modelo 3D</option>
                  <option>Ortodoncia</option>
                  <option>Guía Quirúrgica</option>
                  <option>Otro</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">URL imagen portada</label>
                <input type="url" name="imagen_portada" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" placeholder="https://..." />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Descripción breve</label>
                <textarea rows={2} name="descripcion" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm resize-none" placeholder="Resumen del caso..." />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Contenido del caso</label>
                <textarea rows={6} name="contenido" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm font-mono resize-y" placeholder="Descripción detallada, hallazgos, diagnóstico, plan de tratamiento..." />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Tags (separados por coma)</label>
                <input type="text" name="tags" className="block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm" placeholder="implante, CBCT, maxilar, guía quirúrgica" />
              </div>
            </div>
            <button type="submit" className="px-6 py-2.5 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors">
              Crear Caso (Borrador)
            </button>
          </form>
        </div>
      </details>

      {/* Lista de casos */}
      <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
        {!casos || casos.length === 0 ? (
          <div className="text-center py-12">
            <BookOpen className="w-10 h-10 text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500 text-sm">No hay casos clínicos creados aún</p>
          </div>
        ) : casos.map(caso => (
          <div key={caso.id} className="px-5 py-4 flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <p className="font-medium text-sm text-gray-900 truncate">{caso.titulo}</p>
                <span className={`shrink-0 text-xs px-2 py-0.5 rounded-full font-medium ${caso.is_published ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                  {caso.is_published ? 'Publicado' : 'Borrador'}
                </span>
              </div>
              {caso.tipo_estudio && (
                <p className="text-xs text-gray-500">{caso.tipo_estudio}</p>
              )}
              {caso.tags && caso.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {caso.tags.slice(0, 5).map((tag: string) => (
                    <span key={tag} className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{tag}</span>
                  ))}
                </div>
              )}
              <p className="text-xs text-gray-400 mt-1">
                {caso.is_published && caso.publicado_en
                  ? `Publicado ${format(new Date(caso.publicado_en), "d MMM yyyy", { locale: es })}`
                  : `Creado ${format(new Date(caso.created_at), "d MMM yyyy", { locale: es })}`}
              </p>
            </div>
            <form action={togglePublish}>
              <input type="hidden" name="id" value={caso.id} />
              <input type="hidden" name="published" value={String(caso.is_published)} />
              <button
                type="submit"
                className={`flex items-center gap-1 text-xs px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  caso.is_published
                    ? 'bg-gray-100 text-gray-600 hover:bg-red-50 hover:text-red-600'
                    : 'bg-green-50 text-green-700 hover:bg-green-100'
                }`}
              >
                {caso.is_published
                  ? <><EyeOff className="w-3.5 h-3.5" /> Despublicar</>
                  : <><Eye className="w-3.5 h-3.5" /> Publicar</>}
              </button>
            </form>
          </div>
        ))}
      </div>
    </div>
  )
}
