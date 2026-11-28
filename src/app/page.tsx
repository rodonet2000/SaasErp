import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'

export default async function Home() {
  const session = await getSession()
  if (session) redirect('/dashboard')
  redirect('/login')
}
