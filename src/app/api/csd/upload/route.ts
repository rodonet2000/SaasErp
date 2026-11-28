import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { logAuditFromRequest } from '@/shared/lib/db/audit'
import {
  loadPrivateKeyFromSAT,
  privateKeyToDER,
  encryptPrivateKey,
  extractNoCertificado,
  extractCertValidity,
} from '@/features/csd-manager/csd-crypto'

export async function POST(request: Request) {
  try {
    // 1. Auth check - only direccion
    const session = await getSession()
    if (!session) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
    }

    const profileRes = await pool.query<{ role: string; tenant_id: string }>(
      'SELECT role, tenant_id FROM profiles WHERE id = $1',
      [session.userId]
    )
    const profile = profileRes.rows[0] ?? null

    if (!profile || profile.role !== 'direccion') {
      return NextResponse.json(
        { error: 'Solo direccion puede subir CSD' },
        { status: 403 }
      )
    }

    // 2. Parse FormData
    const formData = await request.formData()
    const cerFile = formData.get('cer') as File | null
    const keyFile = formData.get('key') as File | null
    const password = formData.get('password') as string | null
    const emisorId = formData.get('emisorId') as string | null

    if (!cerFile || !keyFile || !password || !emisorId) {
      return NextResponse.json(
        { error: 'Se requieren archivos .cer, .key, contrasena y emisor' },
        { status: 400 }
      )
    }

    // 3. Read file buffers
    const cerBuffer = Buffer.from(await cerFile.arrayBuffer())
    const keyBuffer = Buffer.from(await keyFile.arrayBuffer())

    // 4. Parse certificate
    const cerBase64 = cerBuffer.toString('base64')
    let noCertificado: string
    let validFrom: Date
    let validTo: Date

    try {
      noCertificado = extractNoCertificado(cerBase64)
      const validity = extractCertValidity(cerBase64)
      validFrom = validity.validFrom
      validTo = validity.validTo
    } catch {
      return NextResponse.json(
        { error: 'El archivo .cer no es un certificado valido' },
        { status: 400 }
      )
    }

    // Check if certificate is expired
    if (validTo < new Date()) {
      return NextResponse.json(
        { error: 'El certificado esta vencido' },
        { status: 400 }
      )
    }

    // 5. Decrypt private key with password
    let keyObject: ReturnType<typeof loadPrivateKeyFromSAT>
    try {
      keyObject = loadPrivateKeyFromSAT(keyBuffer, password)
    } catch {
      return NextResponse.json(
        {
          error:
            'No se pudo descifrar la llave privada. Verifique la contrasena.',
        },
        { status: 400 }
      )
    }

    // 6. Convert to DER and encrypt with master key
    const privateKeyDER = privateKeyToDER(keyObject)
    const encrypted = encryptPrivateKey(privateKeyDER)

    // Zero out the unencrypted key
    privateKeyDER.fill(0)

    // 7. Get emisor RFC — valida que el emisor pertenece al tenant del usuario
    const emisorRes = await pool.query<{ rfc: string }>(
      'SELECT rfc FROM emisores_fiscales WHERE id = $1 AND tenant_id = $2',
      [emisorId, profile.tenant_id]
    )
    const emisor = emisorRes.rows[0] ?? null

    if (!emisor?.rfc) {
      return NextResponse.json(
        { error: 'Emisor fiscal no encontrado' },
        { status: 400 }
      )
    }

    // 8. Upsert CSD — ON CONFLICT actualiza el registro existente para el mismo RFC
    // Evita violación del UNIQUE (tenant_id, rfc) al renovar certificados
    try {
      await pool.query(
        `INSERT INTO csd_credentials (
           tenant_id, emisor_fiscal_id, rfc, no_certificado, cer_base64,
           encrypted_key, iv, auth_tag, valid_from, valid_to, is_active
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)
         ON CONFLICT (tenant_id, rfc) DO UPDATE SET
           emisor_fiscal_id = EXCLUDED.emisor_fiscal_id,
           no_certificado  = EXCLUDED.no_certificado,
           cer_base64      = EXCLUDED.cer_base64,
           encrypted_key   = EXCLUDED.encrypted_key,
           iv              = EXCLUDED.iv,
           auth_tag        = EXCLUDED.auth_tag,
           valid_from      = EXCLUDED.valid_from,
           valid_to        = EXCLUDED.valid_to,
           is_active       = true`,
        [
          profile.tenant_id,
          emisorId,
          emisor.rfc,
          noCertificado,
          cerBase64,
          encrypted.encryptedKey.toString('base64'),
          encrypted.iv.toString('base64'),
          encrypted.authTag.toString('base64'),
          validFrom.toISOString(),
          validTo.toISOString(),
        ]
      )
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Error desconocido'
      return NextResponse.json(
        { error: `Error al guardar CSD: ${detail}` },
        { status: 500 }
      )
    }

    // NUNCA loguear cerBase64/encrypted.encryptedKey/la contraseña del
    // archivo .key — ni en `details` ni en ningún lado, solo metadatos.
    await logAuditFromRequest(
      {
        action: 'create',
        resourceType: 'csd_credentials',
        resourceId: emisorId,
        details: { rfc: emisor.rfc, no_certificado: noCertificado, valid_to: validTo.toISOString() },
      },
      request
    )

    return NextResponse.json({
      success: true,
      noCertificado,
      validFrom: validFrom.toISOString(),
      validTo: validTo.toISOString(),
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error interno'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
