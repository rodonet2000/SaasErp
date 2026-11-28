'use client'

import { useTransition } from 'react'
import { Power, UserCheck, ExternalLink } from 'lucide-react'
import { toggleAsesor } from '@/actions/catalogos-crm'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import type { AsesorProfile } from '@/actions/catalogos-crm'

export function AsesorTable({ asesores }: { asesores: AsesorProfile[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const handleToggle = (id: string) =>
    startTransition(async () => { await toggleAsesor(id); router.refresh() })

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-500">
          Los asesores se crean desde{' '}
          <Link href="/admin/usuarios" className="font-medium text-brand-600 hover:underline">
            Administración → Usuarios
          </Link>
        </p>
        <Link href="/admin/usuarios"
          className="flex items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-100">
          <ExternalLink className="h-4 w-4" /> Gestionar usuarios
        </Link>
      </div>

      {asesores.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
          <UserCheck className="mb-4 h-12 w-12 text-gray-300" />
          <p className="mb-2 text-lg font-medium text-gray-500">Sin asesores registrados</p>
          <p className="text-sm text-gray-400">
            Crea usuarios con rol <span className="font-medium">Asesor</span> desde el módulo de Usuarios
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Nombre', 'Sucursal', 'Estado', 'Acciones'].map(h => (
                  <th key={h} className={`px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500 ${h === 'Acciones' ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {asesores.map(a => (
                <tr key={a.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{a.full_name}</td>
                  <td className="px-6 py-4 text-sm text-gray-500">{a.sucursal_nombre ?? '—'}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${a.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {a.is_active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button onClick={() => handleToggle(a.id)} disabled={isPending}
                      className={`rounded-lg p-2 hover:bg-gray-100 ${a.is_active ? 'text-gray-400 hover:text-red-500' : 'text-gray-400 hover:text-green-500'}`}
                      title={a.is_active ? 'Desactivar' : 'Activar'}>
                      <Power className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
