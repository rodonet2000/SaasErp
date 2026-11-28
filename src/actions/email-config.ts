'use server'

import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { buildTransporter } from '@/shared/lib/email'

const ALLOWED_ROLES = ['direccion', 'administracion']

const BaseSchema = z.object({
  smtp_host:   z.string().min(1, 'Requerido'),
  smtp_port:   z.coerce.number().int().min(1).max(65535),
  smtp_secure: z.enum(['ssl', 'tls', 'none']),
  smtp_user:   z.string().email('Debe ser un correo válido'),
  from_email:  z.string().email('Debe ser un correo válido'),
  from_name:   z.string().min(1, 'Requerido'),
  is_active:   z.coerce.boolean(),
  // contraseña vacía = conservar la existente en BD
  smtp_password: z.string(),
})

async function getProfile(userId: string) {
  const { rows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [userId]
  )
  return rows[0] ?? null
}

async function resolvePassword(tenantId: string, incoming: string): Promise<string | null> {
  if (incoming && incoming !== '__unchanged__') return incoming
  const { rows } = await pool.query<{ smtp_password: string }>(
    'SELECT smtp_password FROM tenant_email_config WHERE tenant_id = $1',
    [tenantId]
  )
  return rows[0]?.smtp_password ?? null
}

export async function saveEmailConfig(formData: FormData) {
  const session = await getSession()
  if (!session) return redirect('/login')

  const profile = await getProfile(session.userId)
  if (!profile || !ALLOWED_ROLES.includes(profile.role)) redirect('/dashboard')

  const parsed = BaseSchema.safeParse({
    smtp_host:     formData.get('smtp_host'),
    smtp_port:     formData.get('smtp_port'),
    smtp_secure:   formData.get('smtp_secure'),
    smtp_user:     formData.get('smtp_user'),
    smtp_password: formData.get('smtp_password') ?? '',
    from_email:    formData.get('from_email'),
    from_name:     formData.get('from_name'),
    is_active:     formData.get('is_active') === 'true',
  })

  if (!parsed.success) redirect('/admin/correo?error=datos_invalidos')

  const d = parsed.data
  const password = await resolvePassword(profile.tenant_id, d.smtp_password)
  if (!password) redirect('/admin/correo?error=sin_contrasena')

  await pool.query(
    `INSERT INTO tenant_email_config
       (tenant_id, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_password,
        from_email, from_name, is_active, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
     ON CONFLICT (tenant_id) DO UPDATE SET
       smtp_host     = EXCLUDED.smtp_host,
       smtp_port     = EXCLUDED.smtp_port,
       smtp_secure   = EXCLUDED.smtp_secure,
       smtp_user     = EXCLUDED.smtp_user,
       smtp_password = EXCLUDED.smtp_password,
       from_email    = EXCLUDED.from_email,
       from_name     = EXCLUDED.from_name,
       is_active     = EXCLUDED.is_active,
       updated_at    = NOW()`,
    [
      profile.tenant_id, d.smtp_host, d.smtp_port, d.smtp_secure,
      d.smtp_user, password, d.from_email, d.from_name, d.is_active,
    ]
  )

  redirect('/admin/correo?saved=1')
}

export async function testEmailConfig(
  prevState: { ok: boolean; message: string } | null,
  formData: FormData
) {
  const session = await getSession()
  if (!session) return { ok: false, message: 'No autorizado' }

  const profile = await getProfile(session.userId)
  if (!profile || !ALLOWED_ROLES.includes(profile.role)) {
    return { ok: false, message: 'Sin permisos' }
  }

  const parsed = BaseSchema.safeParse({
    smtp_host:     formData.get('smtp_host'),
    smtp_port:     formData.get('smtp_port'),
    smtp_secure:   formData.get('smtp_secure'),
    smtp_user:     formData.get('smtp_user'),
    smtp_password: formData.get('smtp_password') ?? '',
    from_email:    formData.get('from_email'),
    from_name:     formData.get('from_name'),
    is_active:     formData.get('is_active') === 'true',
  })

  if (!parsed.success) {
    return { ok: false, message: 'Datos inválidos: ' + parsed.error.errors[0]?.message }
  }

  const d = parsed.data
  const password = await resolvePassword(profile.tenant_id, d.smtp_password)
  if (!password) {
    return { ok: false, message: 'Ingresa la contraseña para poder probar la conexión.' }
  }

  try {
    const transporter = buildTransporter({ ...d, smtp_password: password })
    await transporter.verify()
    return { ok: true, message: 'Conexión exitosa. El servidor SMTP respondió correctamente.' }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { ok: false, message: `Error de conexión: ${msg}` }
  }
}
