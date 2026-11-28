import 'server-only'
import { AwsClient } from 'aws4fetch'

// No default endpoint/bucket on purpose. A hardcoded fallback would silently
// write this deployment's files into another deployment's bucket whenever the
// environment variables are missing. Fail loudly instead.
function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set. Configure it in .env.local (see .env.local.example).`)
  return value
}

function getClient(): AwsClient | null {
  const accessKeyId = process.env.R2_ACCESS_KEY_ID
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
  if (!accessKeyId || !secretAccessKey) return null
  return new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' })
}

/** True si las credenciales de R2 estan configuradas. */
export function r2Configured(): boolean {
  return !!(process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY)
}

function objectUrl(key: string): string {
  return `${requireEnv('R2_ENDPOINT')}/${requireEnv('R2_BUCKET')}/${key}`
}

/** Sube un objeto a R2. Lanza error si la respuesta no es 2xx. */
export async function r2Put(key: string, body: ArrayBuffer | Uint8Array, contentType: string): Promise<void> {
  const client = getClient()
  if (!client) throw new Error('R2 no configurado: faltan credenciales')

  // R2 exige Content-Length explicito; el fetch de Node usa chunked encoding
  // si no se declara y R2 responde 411 MissingContentLength.
  const byteLength = body.byteLength
  const res = await client.fetch(objectUrl(key), {
    method: 'PUT',
    body: body as BodyInit,
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(byteLength),
    },
  })
  if (!res.ok) {
    throw new Error(`Error al subir a R2 (status ${res.status}): ${await res.text().catch(() => '')}`)
  }
}

/** Descarga un objeto de R2 (retorna el Response firmado para streamear). */
export async function r2Get(key: string): Promise<Response> {
  const client = getClient()
  if (!client) throw new Error('R2 no configurado: faltan credenciales')

  return client.fetch(objectUrl(key), { method: 'GET' })
}

/** Elimina un objeto de R2. Ignora 404 (best-effort). */
export async function r2Delete(key: string): Promise<void> {
  const client = getClient()
  if (!client) throw new Error('R2 no configurado: faltan credenciales')

  const res = await client.fetch(objectUrl(key), { method: 'DELETE' })
  if (!res.ok && res.status !== 404) {
    throw new Error(`Error al eliminar de R2 (status ${res.status}): ${await res.text().catch(() => '')}`)
  }
}
