/**
 * Cifrado en reposo para campos clínicos sensibles — PRP-011 (Fase 5).
 *
 * SEGURIDAD: Este módulo es SERVER-ONLY. Mismo algoritmo (AES-256-GCM) que
 * `src/features/csd-manager/csd-crypto.ts`, pero con una clave DEDICADA
 * (`CLINICAL_MASTER_KEY`, distinta de `CSD_MASTER_KEY`) — un certificado CSD
 * se reemplaza cada 4 años; un dato clínico puede vivir décadas y su
 * exposición es mucho más sensible, así que no comparte rotación ni blast
 * radius con la clave fiscal.
 *
 * A diferencia de `csd-crypto.ts` (que devuelve 3 Buffers separados para 3
 * columnas de BD fijas: cer/key/tag), este módulo empaqueta todo en un solo
 * string versionado (`v1:<iv>:<authTag>:<ciphertext>`, todo en base64) para
 * poder guardarse como el VALOR de un campo dentro de un JSONB
 * (`clinical_records.content`, etc.) sin necesitar columnas nuevas por cada
 * campo cifrado. El prefijo de versión permite introducir un algoritmo o
 * clave nueva en el futuro sin romper la lectura de registros viejos.
 */
import 'server-only'
import crypto from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const TAG_LENGTH = 16
const FORMAT_VERSION = 'v1'

function getClinicalMasterKey(): Buffer {
  const hexKey = process.env.CLINICAL_MASTER_KEY
  if (!hexKey || hexKey.length !== 64) {
    throw new Error(
      'CLINICAL_MASTER_KEY no configurada o invalida. ' +
        'Debe ser 32 bytes en hex (64 caracteres), DISTINTA de CSD_MASTER_KEY. ' +
        'Generar con: openssl rand -hex 32'
    )
  }
  return Buffer.from(hexKey, 'hex')
}

/**
 * Cifra un valor de texto para guardarlo como campo dentro de un JSONB (o
 * columna text) de una tabla clínica. Devuelve un string autocontenido —
 * no hay que guardar iv/authTag en columnas aparte.
 */
export function encryptField(plaintext: string): string {
  const masterKey = getClinicalMasterKey()
  const iv = crypto.randomBytes(IV_LENGTH)

  const cipher = crypto.createCipheriv(ALGORITHM, masterKey, iv, {
    authTagLength: TAG_LENGTH,
  })
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()

  return [
    FORMAT_VERSION,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':')
}

/**
 * Descifra un valor producido por `encryptField`. Lanza si el formato no es
 * reconocido, si la versión no es soportada, o si la autenticación GCM falla
 * (dato corrupto o `CLINICAL_MASTER_KEY` incorrecta/rotada sin migración).
 */
export function decryptField(packed: string): string {
  const parts = packed.split(':')
  if (parts.length !== 4) {
    throw new Error('Formato de campo cifrado inválido (se esperaban 4 segmentos separados por ":")')
  }
  const [version, ivB64, authTagB64, ciphertextB64] = parts
  if (version !== FORMAT_VERSION) {
    throw new Error(`Versión de cifrado no soportada: "${version}" (esperado "${FORMAT_VERSION}")`)
  }

  const masterKey = getClinicalMasterKey()
  const iv = Buffer.from(ivB64, 'base64')
  const authTag = Buffer.from(authTagB64, 'base64')
  const ciphertext = Buffer.from(ciphertextB64, 'base64')

  const decipher = crypto.createDecipheriv(ALGORITHM, masterKey, iv, {
    authTagLength: TAG_LENGTH,
  })
  decipher.setAuthTag(authTag)

  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
  } catch {
    throw new Error(
      'Error al descifrar el campo clínico. ' +
        'CLINICAL_MASTER_KEY puede haber cambiado o los datos están corruptos.'
    )
  }
}

/**
 * `true` si el string parece un valor producido por `encryptField` (para que
 * el código de lectura pueda decidir si debe llamar a `decryptField` o
 * tratarlo como texto plano — útil durante una migración gradual de campos
 * existentes de texto plano a cifrado).
 */
export function isEncryptedField(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(`${FORMAT_VERSION}:`) && value.split(':').length === 4
}
