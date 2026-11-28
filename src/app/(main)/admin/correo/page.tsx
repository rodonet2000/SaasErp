import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { saveEmailConfig } from '@/actions/email-config'
import { EmailConfigForm } from '@/features/admin/components/email-config-form'
import { Mail, CheckCircle2, AlertCircle, Info } from 'lucide-react'

const ALLOWED_ROLES = ['direccion', 'administracion']

export default async function EmailConfigPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>
}) {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: pRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = pRows[0] ?? null

  if (!profile || !ALLOWED_ROLES.includes(profile.role)) redirect('/dashboard')

  // Auto-create table on first access (idempotent)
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

  const { rows: cfgRows } = await pool.query<{
    smtp_host: string
    smtp_port: number
    smtp_secure: string
    smtp_user: string
    from_email: string
    from_name: string
    is_active: boolean
    smtp_password: string
  }>(
    `SELECT smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password,
            from_email, from_name, is_active
     FROM tenant_email_config
     WHERE tenant_id = $1`,
    [profile.tenant_id]
  )

  const raw = cfgRows[0] ?? null
  const config = raw
    ? {
        smtp_host:    raw.smtp_host,
        smtp_port:    raw.smtp_port,
        smtp_secure:  raw.smtp_secure,
        smtp_user:    raw.smtp_user,
        from_email:   raw.from_email,
        from_name:    raw.from_name,
        is_active:    raw.is_active,
        has_password: raw.smtp_password.length > 0,
      }
    : null

  const sp = await searchParams
  const saved = sp.saved === '1'
  const hasError = !!sp.error

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-brand-50 p-2.5">
          <Mail className="h-6 w-6 text-brand-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Correo Electrónico</h1>
          <p className="text-sm text-gray-500">Configura el servidor SMTP para envíos automáticos</p>
        </div>
      </div>

      {saved && (
        <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
          Configuración guardada correctamente.
        </div>
      )}

      {hasError && (
        <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          Datos inválidos. Revisa los campos e intenta de nuevo.
        </div>
      )}

      {/* Info general */}
      <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-xs text-blue-800 flex gap-2">
        <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-500" />
        <div className="space-y-1">
          <p>Esta configuración se usa para enviar <strong>facturas por correo</strong>, notificaciones a pacientes y cualquier comunicado automático del sistema.</p>
          <p>La contraseña se almacena de forma segura en la base de datos del sistema y nunca se transmite a terceros.</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6">
        <form action={saveEmailConfig}>
          <EmailConfigForm config={config} />
        </form>
      </div>

      {/* Estado actual */}
      <div className="rounded-lg border border-gray-200 bg-white px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-3">Estado actual</p>
        <div className="grid grid-cols-2 gap-y-2 text-sm">
          <span className="text-gray-500">Servidor</span>
          <span className="font-medium text-gray-900">{config?.smtp_host || '—'}</span>
          <span className="text-gray-500">Puerto / Cifrado</span>
          <span className="font-medium text-gray-900">
            {config ? `${config.smtp_port} / ${config.smtp_secure.toUpperCase()}` : '—'}
          </span>
          <span className="text-gray-500">Cuenta</span>
          <span className="font-medium text-gray-900">{config?.smtp_user || '—'}</span>
          <span className="text-gray-500">Remitente</span>
          <span className="font-medium text-gray-900">
            {config ? `"${config.from_name}" <${config.from_email}>` : '—'}
          </span>
          <span className="text-gray-500">Estado</span>
          <span>
            {config?.is_active
              ? <span className="inline-flex items-center gap-1 text-green-700 font-medium"><CheckCircle2 className="h-3.5 w-3.5" /> Activo</span>
              : <span className="text-gray-400">Inactivo</span>
            }
          </span>
        </div>
      </div>
    </div>
  )
}
