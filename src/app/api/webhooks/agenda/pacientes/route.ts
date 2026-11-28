import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import pool from '@/shared/lib/db/pool'
import { authenticateWebhook } from '@/shared/lib/api/webhook-auth'
import { runWithTenant } from '@/shared/lib/db/session-context'

const registrarPacienteSchema = z.object({
  nombre: z.string().trim().min(2, 'nombre debe tener al menos 2 caracteres'),
  telefono: z.string().trim().refine(v => {
    const digitos = v.replace(/\D/g, '')
    return digitos.length >= 7 && digitos.length <= 15
  }, 'telefono invalido (debe tener entre 7 y 15 digitos)'),
  email: z.string().trim().email('email invalido').optional(),
  fecha_nacimiento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'fecha_nacimiento invalida (formato YYYY-MM-DD)').optional(),
})

// POST /api/webhooks/agenda/pacientes — registro/actualizacion de paciente por telefono
export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateWebhook(req)
    if (auth instanceof NextResponse) return auth
    const { tenantId } = auth

    return await runWithTenant(
      { tenantId, role: 'webhook', userId: '00000000-0000-0000-0000-000000000000' },
      () => handlePost(req, tenantId)
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// Cuerpo original, ejecutado dentro de runWithTenant() para que los
// pool.query() de esta función lleven contexto de tenant (no hay cookie de
// sesión en un webhook — ver PRP-011 Fase 1, sección 5).
async function handlePost(req: NextRequest, tenantId: string) {
  try {
    const body = await req.json().catch(() => null)
    const parsed = registrarPacienteSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Datos invalidos', detalles: parsed.error.flatten() }, { status: 400 })
    }
    const data = parsed.data
    const telefonoNormalizado = data.telefono.replace(/\D/g, '')

    const { rows: existentes } = await pool.query<{ id: string }>(
      `SELECT id FROM pacientes WHERE tenant_id=$1 AND regexp_replace(telefono, '\\D', '', 'g') = $2`,
      [tenantId, telefonoNormalizado]
    )
    const existente = existentes[0]

    if (existente) {
      const { rows } = await pool.query<{ id: string; nombre: string; telefono: string | null; email: string | null }>(
        `UPDATE pacientes SET
           nombre = $1,
           email = COALESCE($2, email),
           fecha_nacimiento = COALESCE($3, fecha_nacimiento)
         WHERE id = $4 AND tenant_id = $5
         RETURNING id, nombre, telefono, email`,
        [data.nombre, data.email ?? null, data.fecha_nacimiento ?? null, existente.id, tenantId]
      )
      const paciente = rows[0]
      return NextResponse.json({
        paciente_id: paciente.id, nombre: paciente.nombre, telefono: paciente.telefono, email: paciente.email,
      })
    }

    const { rows } = await pool.query<{ id: string; nombre: string; telefono: string | null; email: string | null }>(
      `INSERT INTO pacientes (tenant_id, nombre, telefono, email, fecha_nacimiento)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING id, nombre, telefono, email`,
      [tenantId, data.nombre, telefonoNormalizado, data.email ?? null, data.fecha_nacimiento ?? null]
    )
    const paciente = rows[0]
    return NextResponse.json(
      { paciente_id: paciente.id, nombre: paciente.nombre, telefono: paciente.telefono, email: paciente.email },
      { status: 201 }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
