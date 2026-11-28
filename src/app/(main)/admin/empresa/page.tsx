import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'

// Reemplazada por Admin → Emisores Fiscales (multi-RFC, migración 028).
export default async function EmpresaPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')
  redirect('/admin/emisores')
}
