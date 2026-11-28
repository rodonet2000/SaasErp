/**
 * CSD Manager — Gestion de Certificados de Sello Digital
 *
 * SEGURIDAD: Este modulo es SERVER-ONLY.
 * Las llaves privadas NUNCA salen del servidor.
 * Cifrado AES-256-GCM con autenticacion integrada.
 *
 * Adaptado de Facturacion project
 */
import 'server-only'
import crypto from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 16
const TAG_LENGTH = 16

/**
 * Obtiene la clave maestra desde variables de entorno.
 */
function getMasterKey(): Buffer {
  const hexKey = process.env.CSD_MASTER_KEY
  if (!hexKey || hexKey.length !== 64) {
    throw new Error(
      'CSD_MASTER_KEY no configurada o invalida. ' +
        'Debe ser 32 bytes en hex (64 caracteres). ' +
        'Generar con: openssl rand -hex 32'
    )
  }
  return Buffer.from(hexKey, 'hex')
}

// --- Cifrado ---

export interface EncryptedCSD {
  encryptedKey: Buffer
  iv: Buffer
  authTag: Buffer
}

/**
 * Cifra la llave privada (.key descifrado) con AES-256-GCM.
 */
export function encryptPrivateKey(privateKeyBuffer: Buffer): EncryptedCSD {
  const masterKey = getMasterKey()
  const iv = crypto.randomBytes(IV_LENGTH)

  const cipher = crypto.createCipheriv(ALGORITHM, masterKey, iv, {
    authTagLength: TAG_LENGTH,
  })

  const encrypted = Buffer.concat([
    cipher.update(privateKeyBuffer),
    cipher.final(),
  ])

  return {
    encryptedKey: encrypted,
    iv,
    authTag: cipher.getAuthTag(),
  }
}

/**
 * Descifra la llave privada almacenada.
 */
export function decryptPrivateKey(
  encryptedKey: Buffer,
  iv: Buffer,
  authTag: Buffer
): Buffer {
  const masterKey = getMasterKey()

  const decipher = crypto.createDecipheriv(ALGORITHM, masterKey, iv, {
    authTagLength: TAG_LENGTH,
  })
  decipher.setAuthTag(authTag)

  try {
    const decrypted = Buffer.concat([
      decipher.update(encryptedKey),
      decipher.final(),
    ])
    return decrypted
  } catch {
    throw new Error(
      'Error al descifrar la llave privada. ' +
        'La CSD_MASTER_KEY puede haber cambiado o los datos estan corruptos.'
    )
  }
}

// --- Cifrado genérico de secretos cortos (ej. contraseña Finkok por emisor) ---
// Mismo AES-256-GCM que encryptPrivateKey/decryptPrivateKey; alias con nombre
// claro para no confundir "llave privada CSD" con "credencial de terceros".
export const encryptSecret = (secret: string): EncryptedCSD => encryptPrivateKey(Buffer.from(secret, 'utf8'))
export const decryptSecret = (encrypted: Buffer, iv: Buffer, authTag: Buffer): string =>
  decryptPrivateKey(encrypted, iv, authTag).toString('utf8')

// --- Procesamiento del archivo .key del SAT ---

/**
 * Descifra el archivo .key del SAT con la contrasena PKCS#8 del contribuyente.
 */
export function loadPrivateKeyFromSAT(
  keyFileBuffer: Buffer,
  password: string
): crypto.KeyObject {
  try {
    return crypto.createPrivateKey({
      key: keyFileBuffer,
      format: 'der',
      type: 'pkcs8',
      passphrase: password,
    })
  } catch {
    throw new Error(
      'No se pudo cargar la llave privada. ' +
        'Verifique que la contrasena sea correcta y que el archivo .key sea valido.'
    )
  }
}

/**
 * Convierte un KeyObject de Node.js a Buffer DER sin contrasena.
 */
export function privateKeyToDER(keyObject: crypto.KeyObject): Buffer {
  return keyObject.export({ format: 'der', type: 'pkcs8' }) as Buffer
}

/**
 * Reconstruye un KeyObject desde el DER descifrado.
 */
export function privateKeyFromDER(derBuffer: Buffer): crypto.KeyObject {
  return crypto.createPrivateKey({
    key: derBuffer,
    format: 'der',
    type: 'pkcs8',
  })
}

// --- Lectura del certificado .cer ---

/**
 * Extrae el numero de certificado (NoCertificado) del .cer en base64.
 */
export function extractNoCertificado(cerBase64: string): string {
  const cerDer = Buffer.from(cerBase64, 'base64')
  const cert = new crypto.X509Certificate(cerDer)

  // El SAT codifica el serial como 20 bytes ASCII ('0'-'9').
  // serialNumber devuelve esos bytes en hex → decodificar como ascii da los 20 dígitos.
  const serialHex = cert.serialNumber
  const serialAscii = Buffer.from(serialHex, 'hex').toString('ascii')

  if (/^\d{16,22}$/.test(serialAscii)) {
    return serialAscii.padStart(20, '0')
  }
  // Fallback para certificados con serial numérico estándar (no SAT)
  return BigInt('0x' + serialHex).toString().padStart(20, '0')
}

/**
 * Extrae las fechas de vigencia del certificado .cer
 */
export function extractCertValidity(cerBase64: string): {
  validFrom: Date
  validTo: Date
} {
  const cerDer = Buffer.from(cerBase64, 'base64')
  const cert = new crypto.X509Certificate(cerDer)

  return {
    validFrom: new Date(cert.validFrom),
    validTo: new Date(cert.validTo),
  }
}
