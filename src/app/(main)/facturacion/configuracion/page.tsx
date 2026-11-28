import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'

// Esta pantalla mostraba los datos fiscales de un único emisor (modelo
// pre-multi-RFC). Ahora que cada sucursal puede facturar bajo su propio
// emisor fiscal (migración 028), la configuración vive en Admin → Emisores.
export default async function ConfiguracionFacturacionPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')
  redirect('/admin/emisores')
}
