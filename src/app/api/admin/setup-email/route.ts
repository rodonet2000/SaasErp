import { type NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

const ALLOWED_ROLES = ['direccion', 'administracion']

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null
  if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
    return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tenant_email_config (
      id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id     UUID NOT NULL UNIQUE,
      smtp_host     TEXT NOT NULL DEFAULT 'smtp.gmail.com',
      smtp_port     INTEGER NOT NULL DEFAULT 465,
      smtp_secure   TEXT NOT NULL DEFAULT 'ssl',
      smtp_user     TEXT NOT NULL DEFAULT '',
      smtp_password TEXT NOT NULL DEFAULT '',
      from_email    TEXT NOT NULL DEFAULT '',
      from_name     TEXT NOT NULL DEFAULT '',
      is_active     BOOLEAN NOT NULL DEFAULT false,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  return NextResponse.json({ ok: true, message: 'Tabla tenant_email_config lista' })
}
