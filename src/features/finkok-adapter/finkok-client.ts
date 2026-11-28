/**
 * Finkok PAC Adapter
 *
 * Implementa los servicios de timbrado y cancelacion de Finkok
 * mediante SOAP (WSDL) conforme al Anexo 20 version 4.0.
 *
 * Adaptado de Facturacion project
 */
import 'server-only'
import soap from 'soap'
import crypto from 'node:crypto'

// --- Configuracion ---

// Credenciales propias de un emisor fiscal (multi-RFC). Si no se pasan,
// se usan las variables de entorno globales del proceso — comportamiento
// histórico, sin cambios para el emisor por defecto del tenant.
export interface FinkokCredenciales {
  user:     string
  password: string
}

function getFinkokConfig(credenciales?: FinkokCredenciales) {
  const user = credenciales?.user ?? process.env.FINKOK_USER
  const password = credenciales?.password ?? process.env.FINKOK_PASSWORD
  const env = process.env.FINKOK_ENV ?? 'staging'

  if (!user || !password) {
    throw new Error(
      'FINKOK_USER y FINKOK_PASSWORD son requeridos en las variables de entorno.'
    )
  }

  const baseUrl =
    env === 'production'
      ? 'https://facturacion.finkok.com/servicios/soap'
      : 'https://demo-facturacion.finkok.com/servicios/soap'

  return { user, password, baseUrl }
}

// --- Tipos de respuesta Finkok ---

export interface FinkokStampResponse {
  success: boolean
  xml?: string
  uuid?: string
  fechaTimbrado?: string
  noCertSAT?: string
  selloSAT?: string
  error?: {
    code: string
    message: string
  }
}

export interface FinkokCancelResponse {
  success: boolean
  acuse?: string
  status?: string
  error?: {
    code: string
    message: string
  }
}

export interface FinkokStatusResponse {
  estado: string
  esCancelable: string
  estatusCancelacion: string
}

// --- Mapeo de errores Finkok ---

const FINKOK_ERROR_MESSAGES: Record<string, string> = {
  '301': 'XML mal formado o invalido.',
  '302': 'Sello digital incorrecto — verifique que el certificado subido es un CSD (Certificado de Sello Digital), no la e.Firma personal.',
  '303': 'El certificado no pertenece al emisor del comprobante.',
  '304': 'El certificado esta revocado.',
  '305': 'El RFC del emisor no esta registrado ante el SAT.',
  '306': 'El RFC del receptor no esta en la lista de RFC inscritos.',
  '401': 'El comprobante ya fue timbrado anteriormente (UUID duplicado).',
  '402': 'Fecha de expedicion fuera del rango permitido (72 horas).',
  '403': 'El total del comprobante no coincide con los calculos.',
  '601': 'Cancelacion no autorizada por el receptor.',
  '602': 'Comprobante ya cancelado.',
  CF001: 'Usuario o contrasena de Finkok invalidos.',
  CF002: 'Saldo insuficiente en cuenta Finkok.',
  CFDI40102: 'Sello invalido — el certificado subido es una e.Firma personal, no un CSD. Descargue su CSD desde csd.sat.gob.mx y subalo en Empresa / CSD.',
}

function mapFinkokError(code: string, rawMessage: string): string {
  return FINKOK_ERROR_MESSAGES[code] ?? rawMessage ?? `Error Finkok: ${code}`
}

// --- Timbrado (stamp) ---

/**
 * Timbra un CFDI sellado enviandolo a Finkok.
 */
export async function stampCFDI(
  xmlSellado: string,
  credenciales?: FinkokCredenciales
): Promise<FinkokStampResponse> {
  const { user, password, baseUrl } = getFinkokConfig(credenciales)
  const wsdlUrl = `${baseUrl}/stamp.wsdl`

  let client: soap.Client
  try {
    client = await soap.createClientAsync(wsdlUrl)
  } catch (err) {
    throw new Error(
      `No se pudo conectar al WSDL de Finkok: ${wsdlUrl}. ${String(err)}`
    )
  }

  const args = {
    xml: Buffer.from(xmlSellado, 'utf8').toString('base64'),
    username: user,
    password,
    CFDI_type: 'I',
  }

  try {
    const [result] = await client.stampAsync(args)
    const stampResult = result?.stampResult

    if (!stampResult) {
      return {
        success: false,
        error: {
          code: 'EMPTY_RESPONSE',
          message: 'Respuesta vacia de Finkok.',
        },
      }
    }

    const incidencias = stampResult.Incidencias?.Incidencia
    if (incidencias) {
      const inc = Array.isArray(incidencias) ? incidencias[0] : incidencias
      return {
        success: false,
        error: {
          code: inc.CodigoError ?? 'UNKNOWN',
          message: mapFinkokError(inc.CodigoError, inc.MensajeIncidencia),
        },
      }
    }

    let xml = ''
    if (Buffer.isBuffer(stampResult.xml)) {
      xml = stampResult.xml.toString('utf8')
    } else if (typeof stampResult.xml === 'string') {
      if (stampResult.xml.trim().startsWith('<')) {
        xml = stampResult.xml
      } else {
        xml = Buffer.from(stampResult.xml, 'base64').toString('utf8')
      }
    } else {
      xml = stampResult.xml_timbrado ?? ''
    }

    if (!xml) {
      return {
        success: false,
        error: {
          code: 'NO_XML',
          message: 'Finkok no retorno el XML timbrado.',
        },
      }
    }

    return {
      success: true,
      xml,
      uuid: stampResult.UUID,
      fechaTimbrado: stampResult.Fecha,
      noCertSAT: stampResult.NoCertificadoSAT,
      selloSAT: stampResult.SelloSAT,
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      success: false,
      error: {
        code: 'SOAP_ERROR',
        message: `Error SOAP Finkok stamp: ${message}`,
      },
    }
  }
}

// --- Cancelacion ---

/**
 * Convierte un certificado en base64 DER (sin headers) al formato PEM
 * codificado en base64, tal como lo requiere el WS de cancelacion de Finkok.
 */
function derCertToBase64Pem(cerBase64Der: string): string {
  const der = cerBase64Der.replace(/\s+/g, '')
  const lines = der.match(/.{1,64}/g) ?? [der]
  const pem = `-----BEGIN CERTIFICATE-----\n${lines.join('\n')}\n-----END CERTIFICATE-----\n`
  return Buffer.from(pem, 'utf8').toString('base64')
}

/**
 * Convierte la llave privada (PKCS#8 DER sin cifrar) al formato que exige
 * Finkok para cancelacion: PEM PKCS#1 cifrado con DES3 usando la contrasena
 * de la cuenta Finkok, codificado en base64.
 */
function privateKeyToBase64Pem(privateKeyDER: Buffer, finkokPassword: string): string {
  const keyObject = crypto.createPrivateKey({
    key: privateKeyDER,
    format: 'der',
    type: 'pkcs8',
  })
  const pem = keyObject.export({
    format: 'pem',
    type: 'pkcs1',
    cipher: 'des-ede3-cbc',
    passphrase: finkokPassword,
  }) as string
  return Buffer.from(pem, 'utf8').toString('base64')
}

/**
 * Cancelar un CFDI ya timbrado.
 */
export async function cancelCFDI(
  rfcEmisor: string,
  uuid: string,
  motivo: '01' | '02' | '03' | '04',
  cerBase64: string,
  privateKeyDER: Buffer,
  uuidSustitucion?: string,
  credenciales?: FinkokCredenciales
): Promise<FinkokCancelResponse> {
  const { user, password, baseUrl } = getFinkokConfig(credenciales)
  const wsdlUrl = `${baseUrl}/cancel.wsdl`

  let client: soap.Client
  try {
    client = await soap.createClientAsync(wsdlUrl)
  } catch (err) {
    throw new Error(
      `No se pudo conectar al WSDL de cancelacion de Finkok. ${String(err)}`
    )
  }

  const args = {
    UUIDS: {
      UUID: [
        {
          attributes: {
            UUID: uuid,
            Motivo: motivo,
            ...(uuidSustitucion && { FolioSustitucion: uuidSustitucion }),
          },
        },
      ],
    },
    username: user,
    password,
    taxpayer_id: rfcEmisor,
    cer: derCertToBase64Pem(cerBase64),
    key: privateKeyToBase64Pem(privateKeyDER, password),
  }

  try {
    const [result] = await client.cancelAsync(args)
    const cancelResult = result?.cancelResult ?? result?.CancelaCFDIResult

    if (!cancelResult) {
      return {
        success: false,
        error: {
          code: 'EMPTY_RESPONSE',
          message: 'Respuesta vacia de Finkok.',
        },
      }
    }

    const acuse = cancelResult.Acuse ?? cancelResult.acuse
    const folios = cancelResult.Folios?.Folio
    const folio = Array.isArray(folios) ? folios[0] : folios

    if (folio?.EstatusUUID === '201' || folio?.EstatusUUID === '202') {
      return {
        success: true,
        acuse: acuse ?? '',
        status:
          folio.EstatusUUID === '201'
            ? 'Cancelado'
            : 'En proceso de cancelacion',
      }
    }

    if (!folio) {
      console.error('[finkok cancelCFDI] cancelResult sin Folios.Folio:', JSON.stringify(cancelResult))
    }

    const errorCode = folio?.EstatusUUID ?? 'UNKNOWN'
    return {
      success: false,
      error: {
        code: errorCode,
        message: mapFinkokError(errorCode, `Estatus UUID: ${errorCode}`),
      },
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      success: false,
      error: {
        code: 'SOAP_ERROR',
        message: `Error SOAP Finkok cancel: ${message}`,
      },
    }
  }
}

// --- Consulta de estado ---

/**
 * Consulta el estado de un CFDI ante el SAT a traves de Finkok.
 */
export async function getStatusCFDI(
  rfcEmisor: string,
  rfcReceptor: string,
  total: string,
  uuid: string,
  credenciales?: FinkokCredenciales
): Promise<FinkokStatusResponse> {
  const { user, password, baseUrl } = getFinkokConfig(credenciales)
  const wsdlUrl = `${baseUrl}/cancel.wsdl`

  const client = await soap.createClientAsync(wsdlUrl)

  const args = {
    username: user,
    password,
    RfcEmisor: rfcEmisor,
    RfcReceptor: rfcReceptor,
    Total: total,
    UUID: uuid,
  }

  try {
    const [result] = await client.get_sat_statusAsync(args)
    const statusResult = result?.get_sat_statusResult

    return {
      estado: statusResult?.Estado ?? 'No encontrado',
      esCancelable: statusResult?.EsCancelable ?? '',
      estatusCancelacion: statusResult?.EstatusCancelacion ?? '',
    }
  } catch {
    return {
      estado: 'Error al consultar',
      esCancelable: '',
      estatusCancelacion: '',
    }
  }
}
