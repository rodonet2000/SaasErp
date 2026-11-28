'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { logAudit } from '@/shared/lib/db/audit'
import type { EmisorFiscal } from '@/shared/lib/db/emisores'

async function requireDireccion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'No autorizado' as const }
  return session
}

export interface EmisorListItem {
  id: string
  rfc: string
  razon_social: string
  is_default: boolean
  is_active: boolean
  timbres_disponibles: number
  timbres_alerta_umbral: number
  tiene_csd: boolean
}

export async function listEmisores(): Promise<EmisorListItem[]> {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query<EmisorListItem>(
    `SELECT e.id, e.rfc, e.razon_social, e.is_default, e.is_active,
            e.timbres_disponibles, e.timbres_alerta_umbral,
            EXISTS (
              SELECT 1 FROM csd_credentials c
              WHERE c.emisor_fiscal_id = e.id AND c.is_active = true
            ) AS tiene_csd
     FROM emisores_fiscales e
     WHERE e.tenant_id = $1
     ORDER BY e.is_default DESC, e.razon_social`,
    [session.tenantId]
  )
  return rows
}

export async function getEmisor(id: string): Promise<EmisorFiscal | null> {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query<EmisorFiscal>(
    `SELECT * FROM emisores_fiscales WHERE id = $1 AND tenant_id = $2`,
    [id, session.tenantId]
  )
  return rows[0] ?? null
}

const emisorSchema = z.object({
  rfc:            z.string().min(12, 'RFC inválido').max(13, 'RFC inválido').toUpperCase(),
  razon_social:   z.string().min(2, 'Razón social requerida'),
  regimen_fiscal: z.string().length(3, 'Régimen fiscal debe ser 3 dígitos'),
  codigo_postal:  z.string().length(5, 'Código postal debe ser 5 dígitos'),
})

export async function createEmisor(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = emisorSchema.safeParse({
    rfc:            formData.get('rfc'),
    razon_social:   formData.get('razon_social'),
    regimen_fiscal: formData.get('regimen_fiscal'),
    codigo_postal:  formData.get('codigo_postal'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  let id: string
  try {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO emisores_fiscales (tenant_id, rfc, razon_social, regimen_fiscal, codigo_postal, is_default, is_active)
       VALUES ($1, $2, $3, $4, $5, false, true)
       RETURNING id`,
      [auth.tenantId, parsed.data.rfc, parsed.data.razon_social, parsed.data.regimen_fiscal, parsed.data.codigo_postal]
    )
    id = rows[0].id
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Error desconocido'
    return { error: detail.includes('duplicate') ? 'Ya existe un emisor con ese RFC' : `Error al crear emisor: ${detail}` }
  }

  await logAudit({ action: 'create', resourceType: 'emisores_fiscales', resourceId: id })

  revalidatePath('/admin/emisores')
  return { success: true, id }
}

export async function updateEmisor(id: string, formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = emisorSchema.safeParse({
    rfc:            formData.get('rfc'),
    razon_social:   formData.get('razon_social'),
    regimen_fiscal: formData.get('regimen_fiscal'),
    codigo_postal:  formData.get('codigo_postal'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  await pool.query(
    `UPDATE emisores_fiscales
     SET rfc=$1, razon_social=$2, regimen_fiscal=$3, codigo_postal=$4
     WHERE id=$5 AND tenant_id=$6`,
    [parsed.data.rfc, parsed.data.razon_social, parsed.data.regimen_fiscal, parsed.data.codigo_postal, id, auth.tenantId]
  )

  await logAudit({ action: 'update', resourceType: 'emisores_fiscales', resourceId: id, details: { ...parsed.data } })

  revalidatePath('/admin/emisores')
  revalidatePath(`/admin/emisores/${id}`)
  return { success: true }
}

// El emisor default nunca se desactiva (siempre debe haber uno operable
// para las sucursales sin emisor propio asignado).
export async function toggleEmisorActivo(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const { rows } = await pool.query<{ is_default: boolean }>(
    `SELECT is_default FROM emisores_fiscales WHERE id=$1 AND tenant_id=$2`,
    [id, auth.tenantId]
  )
  if (!rows[0]) return { error: 'Emisor no encontrado' }
  if (rows[0].is_default) return { error: 'El emisor por defecto no se puede desactivar' }

  await pool.query(`UPDATE emisores_fiscales SET is_active = NOT is_active WHERE id=$1`, [id])

  await logAudit({
    action: 'update',
    resourceType: 'emisores_fiscales',
    resourceId: id,
    details: { campo: 'is_active', accion: 'toggle' },
  })

  revalidatePath('/admin/emisores')
  return { success: true }
}

const finkokSchema = z.object({
  finkok_user:     z.string().min(1, 'Usuario requerido'),
  finkok_password: z.string().min(1, 'Contraseña requerida'),
})

// Credenciales Finkok propias del emisor (opcional). Si se dejan vacías, el
// emisor sigue usando las variables de entorno globales del proceso.
export async function guardarCredencialesFinkok(id: string, formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = finkokSchema.safeParse({
    finkok_user:     formData.get('finkok_user'),
    finkok_password: formData.get('finkok_password'),
  })
  if (!parsed.success) return { error: parsed.error.errors[0].message }

  const { encryptSecret } = await import('@/features/csd-manager/csd-crypto')
  const encrypted = encryptSecret(parsed.data.finkok_password)

  await pool.query(
    `UPDATE emisores_fiscales
     SET finkok_user = $1, finkok_password_enc = $2, finkok_iv = $3, finkok_auth_tag = $4
     WHERE id = $5 AND tenant_id = $6`,
    [
      parsed.data.finkok_user,
      encrypted.encryptedKey.toString('base64'),
      encrypted.iv.toString('base64'),
      encrypted.authTag.toString('base64'),
      id, auth.tenantId,
    ]
  )

  // NUNCA loguear la contraseña de Finkok — solo metadatos.
  await logAudit({
    action: 'update',
    resourceType: 'emisores_fiscales',
    resourceId: id,
    details: { campo: 'finkok_credentials', accion: 'actualizado' },
  })

  revalidatePath(`/admin/emisores/${id}`)
  return { success: true }
}

export async function quitarCredencialesFinkok(id: string) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  await pool.query(
    `UPDATE emisores_fiscales
     SET finkok_user = NULL, finkok_password_enc = NULL, finkok_iv = NULL, finkok_auth_tag = NULL
     WHERE id = $1 AND tenant_id = $2`,
    [id, auth.tenantId]
  )

  await logAudit({
    action: 'update',
    resourceType: 'emisores_fiscales',
    resourceId: id,
    details: { campo: 'finkok_credentials', accion: 'eliminado' },
  })

  revalidatePath(`/admin/emisores/${id}`)
  return { success: true }
}
