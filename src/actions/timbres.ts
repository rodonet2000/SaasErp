'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

async function requireDireccion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'No autorizado' as const }
  return session
}

// Valida que el emisor pertenece al tenant del usuario antes de mutar nada.
async function assertEmisorDelTenant(emisorId: string, tenantId: string) {
  const { rows } = await pool.query('SELECT 1 FROM emisores_fiscales WHERE id = $1 AND tenant_id = $2', [emisorId, tenantId])
  return rows.length > 0
}

const emisorIdSchema = z.string().uuid('Emisor inválido')

const recargaSchema = z.object({
  emisorId:  emisorIdSchema,
  cantidad:  z.coerce.number().int().positive('La cantidad debe ser mayor a 0'),
})

// Registra la compra de un nuevo paquete de timbres para un emisor: suma a
// lo asignado (histórico) y a lo disponible (saldo real que se va descontando).
export async function recargarTimbres(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = recargaSchema.safeParse({ emisorId: formData.get('emisorId'), cantidad: formData.get('cantidad') })
  if (!parsed.success) return { error: parsed.error.errors[0].message }
  if (!(await assertEmisorDelTenant(parsed.data.emisorId, auth.tenantId))) return { error: 'Emisor no encontrado' }

  await pool.query(
    `UPDATE emisores_fiscales
     SET timbres_asignados = timbres_asignados + $1,
         timbres_disponibles = timbres_disponibles + $1
     WHERE id = $2`,
    [parsed.data.cantidad, parsed.data.emisorId]
  )
  revalidatePath('/admin/emisores')
  return { success: true }
}

const ajusteSchema = z.object({
  emisorId:     emisorIdSchema,
  disponibles:  z.coerce.number().int().min(0, 'El saldo no puede ser negativo'),
})

// Corrección manual del saldo disponible de un emisor (para reconciliar
// contra el portal real del PAC). No toca timbres_asignados.
export async function ajustarSaldoTimbres(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = ajusteSchema.safeParse({ emisorId: formData.get('emisorId'), disponibles: formData.get('disponibles') })
  if (!parsed.success) return { error: parsed.error.errors[0].message }
  if (!(await assertEmisorDelTenant(parsed.data.emisorId, auth.tenantId))) return { error: 'Emisor no encontrado' }

  await pool.query(
    `UPDATE emisores_fiscales SET timbres_disponibles = $1 WHERE id = $2`,
    [parsed.data.disponibles, parsed.data.emisorId]
  )
  revalidatePath('/admin/emisores')
  return { success: true }
}

const umbralSchema = z.object({
  emisorId: emisorIdSchema,
  umbral:   z.coerce.number().int().min(1, 'El umbral debe ser mayor a 0'),
})

export async function actualizarUmbralAlerta(formData: FormData) {
  const auth = await requireDireccion()
  if ('error' in auth) return auth

  const parsed = umbralSchema.safeParse({ emisorId: formData.get('emisorId'), umbral: formData.get('umbral') })
  if (!parsed.success) return { error: parsed.error.errors[0].message }
  if (!(await assertEmisorDelTenant(parsed.data.emisorId, auth.tenantId))) return { error: 'Emisor no encontrado' }

  await pool.query(
    `UPDATE emisores_fiscales SET timbres_alerta_umbral = $1 WHERE id = $2`,
    [parsed.data.umbral, parsed.data.emisorId]
  )
  revalidatePath('/admin/emisores')
  return { success: true }
}
