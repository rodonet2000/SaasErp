import { APP_LEGAL_NAME } from '@/shared/lib/constants'

interface TicketItem {
  id: string
  cantidad: number
  precio_unitario: number
  descuento_unitario: number
  importe: number
  estudios: {
    nombre: string
    clave_sat: string
    clave_unidad_sat: string
  } | null
}

interface TicketData {
  id: string
  folio_ticket: string | null
  fecha: string
  prioridad: string
  metodo_pago: string | null
  subtotal: number
  descuento: number
  total: number
  pago_recibido: number
  cambio: number
  estado: string
  created_at: string
  notas: string | null
  fecha_entrega: string | null
  pacientes: { nombre: string; edad: number | null } | null
  doctores: { nombre: string } | null
  profiles: { full_name: string } | null
  sucursales: { nombre: string; direccion: string | null; telefono: string | null } | null
  tenant: { razon_social: string | null; rfc: string | null; nombre: string } | null
  orden_items: TicketItem[]
}

const SUCURSALES_80MM   = (process.env.NEXT_PUBLIC_SUCURSALES_80MM_AUTOCUT ?? '').split(',').filter(Boolean)
const SERIES_TEXT_ONLY  = (process.env.NEXT_PUBLIC_SERIES_TEXTO_80MM ?? '').split(',').filter(Boolean)   // Impresoras de solo texto 80mm sin corte automático

interface TicketPreviewProps {
  orden: TicketData
}

const METODO_LABELS: Record<string, string> = {
  efectivo:        'EFECTIVO',
  transferencia:   'TRANSFERENCIA',
  tarjeta_debito:  'TARJETA DEBITO',
  tarjeta_credito: 'TARJETA CREDITO',
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseFolio(folio: string | null): { serie: string; numero: string } {
  if (!folio) return { serie: '', numero: '' }
  const m = folio.match(/^([A-Z]+)[-]?(\d+)/)
  return m ? { serie: m[1], numero: m[2] } : { serie: '', numero: folio }
}

function fmtFecha(iso: string) {
  return new Date(iso).toLocaleDateString('es-MX', {
    timeZone: 'America/Monterrey',
    day: '2-digit', month: '2-digit', year: 'numeric',
  })
}

function fmtHora(iso: string) {
  return new Date(iso).toLocaleTimeString('es-MX', {
    timeZone: 'America/Monterrey',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
}

function fmtMoney(n: number) {
  return n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

// Números a letras en español (hasta 999,999)
function numeroALetras(num: number): string {
  const UNI = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE',
               'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE',
               'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE']
  const DEC = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA',
               'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA']
  const CEN = ['', 'CIEN', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS',
               'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS']

  function menorMil(n: number): string {
    if (n === 0) return ''
    if (n < 20) return UNI[n]
    if (n < 100) {
      const d = Math.floor(n / 10), u = n % 10
      if (d === 2 && u > 0) return 'VEINTI' + UNI[u]
      return DEC[d] + (u > 0 ? ' Y ' + UNI[u] : '')
    }
    if (n === 100) return 'CIEN'
    return CEN[Math.floor(n / 100)] + (n % 100 > 0 ? ' ' + menorMil(n % 100) : '')
  }

  const entero = Math.floor(num)
  const centavos = Math.round((num - entero) * 100)
  const cts = String(centavos).padStart(2, '0')

  if (entero === 0) return `CERO PESOS ${cts}/100 M.N.`

  let res = ''
  if (entero >= 1000) {
    const miles = Math.floor(entero / 1000)
    const resto = entero % 1000
    res = (miles === 1 ? 'MIL' : menorMil(miles) + ' MIL')
        + (resto > 0 ? ' ' + menorMil(resto) : '')
  } else {
    res = menorMil(entero)
  }
  return res + ` PESOS ${cts}/100 M.N.`
}

// ─── Línea separadora ─────────────────────────────────────────────────────────
function Sep() {
  return <div style={{ borderTop: '1px dashed #000', margin: '4px 0' }} />
}

// ─── Componente principal ─────────────────────────────────────────────────────
export function TicketPreview({ orden }: TicketPreviewProps) {
  const { serie, numero } = parseFolio(orden.folio_ticket)
  const empresa = orden.tenant?.razon_social ?? orden.tenant?.nombre ?? APP_LEGAL_NAME
  const rfc     = orden.tenant?.rfc ?? ''
  const sucNombre  = orden.sucursales?.nombre ?? ''
  const sucDir     = orden.sucursales?.direccion ?? ''
  const sucTel     = orden.sucursales?.telefono ?? ''
  const metodo     = METODO_LABELS[orden.metodo_pago ?? ''] ?? (orden.metodo_pago ?? '').toUpperCase()
  const totalLetras = numeroALetras(Number(orden.total))

  // Reconciliación de totales: subtotal bruto = subtotal (neto de items) + descuentos por item
  // orden.descuento es la misma suma de descuento_unitario (informativo), no se vuelve a sumar
  const totalDescuentoItems = orden.orden_items.reduce(
    (sum, item) => sum + Number(item.descuento_unitario ?? 0), 0
  )
  const descuentoTotal = totalDescuentoItems
  const subtotalBruto  = Number(orden.subtotal) + totalDescuentoItems
  const isTextOnly  = SERIES_TEXT_ONLY.includes(serie.toUpperCase())
  const is80mm      = isTextOnly || SUCURSALES_80MM.some(s => sucNombre.toLowerCase() === s.toLowerCase())

  const tdL: React.CSSProperties = { textAlign: 'left', verticalAlign: 'top', padding: '0' }
  const tdR: React.CSSProperties = { textAlign: 'right', verticalAlign: 'top', padding: '0', whiteSpace: 'nowrap' }

  return (
    <div
      id="ticket-content"
      style={{
        fontFamily: "'Courier New', Courier, monospace",
        fontSize: '9pt',
        lineHeight: '1.25',
        color: '#000',
        background: '#fff',
        width: is80mm ? '76mm' : '71mm',
        margin: '0 auto',
        padding: '3mm 0 3mm 2mm',
      }}
    >
      {/* ── ENCABEZADO ── */}
      <div style={{ textAlign: 'center', marginBottom: '3px' }}>
        <div style={{ fontSize: '8pt' }}>{process.env.NEXT_PUBLIC_APP_NAME ?? 'ERP'}</div>
        <div style={{ fontWeight: 'bold', fontSize: '10pt' }}>{empresa}</div>
        {rfc && <div>{rfc}</div>}
        {sucNombre && sucNombre !== empresa && <div>{sucNombre}</div>}
        {sucDir && <div style={{ fontSize: '8pt' }}>{sucDir}</div>}
        {sucTel && <div style={{ fontSize: '8pt' }}>Tel {sucTel}</div>}
      </div>

      <Sep />

      {/* ── FECHA / FOLIO ── */}
      <div>
        <div>FECHA :{fmtFecha(orden.created_at)}{serie ? `  Serie: ${serie}` : ''}</div>
        {numero && <div>Folio: {numero}</div>}
        <div>Hora: {fmtHora(orden.created_at)}</div>
        <div>Paciente: {(orden.pacientes?.nombre ?? 'N/A').toUpperCase()}</div>
        {orden.doctores?.nombre && orden.doctores.nombre !== 'SIN REFERENCIA' && (
          <div style={{ fontSize: '8pt' }}>Dr: {orden.doctores.nombre}</div>
        )}
      </div>

      <Sep />

      {/* ── NOTAS / MÉTODO ── */}
      {orden.notas && (
        <div style={{ marginBottom: '3px' }}>
          <div style={{ fontWeight: 'bold' }}>Notas:</div>
          <div style={{ fontSize: '8pt' }}>{orden.notas}</div>
        </div>
      )}
      <div>
        Forma de Pago: &nbsp;<span style={{ fontWeight: 'bold' }}>{metodo}</span>
      </div>

      <Sep />

      {/* ── ITEMS ── */}
      <div>
        {orden.orden_items.map((item, i) => {
          const est = item.estudios
          const codigo = est?.clave_sat ?? ''
          const nombre = est?.nombre ?? 'Estudio'
          const unidad = est?.clave_unidad_sat ?? 'E48'
          const importe = Number(item.importe)
          const descto  = Number(item.descuento_unitario ?? 0)
          const bruto   = importe + descto // precio antes del descuento del item

          return (
            <div key={item.id ?? i} style={{ marginBottom: '4px' }}>
              {/* Código + Nombre */}
              <div style={{ fontSize: '8pt', color: '#333' }}>
                {codigo ? `Codigo: ${codigo}` : ''}
              </div>
              <div style={{ fontWeight: 'bold', fontSize: '8.5pt', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {nombre.toUpperCase()}
              </div>
              {/* Qty | Unidad | Precio */}
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
                <tbody>
                  <tr>
                    <td style={{ ...tdL, width: '20%' }}>{item.cantidad}</td>
                    <td style={{ textAlign: 'center', padding: '0', width: '30%' }}>{unidad}</td>
                    <td style={{ ...tdR, width: '50%' }}>{fmtMoney(bruto)}</td>
                  </tr>
                  {descto > 0 && (
                    <tr>
                      <td colSpan={2} style={{ ...tdL, fontSize: '7.5pt', color: '#555' }}>Descuento</td>
                      <td style={{ ...tdR, fontSize: '7.5pt' }}>-{fmtMoney(descto)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )
        })}
      </div>

      <Sep />

      {/* ── TOTALES ── */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
        <tbody>
          {descuentoTotal > 0 && (
            <>
              <tr>
                <td style={tdL}>Subtotal:</td>
                <td style={tdR}>{fmtMoney(subtotalBruto)}</td>
              </tr>
              <tr>
                <td style={tdL}>Descuento:</td>
                <td style={tdR}>-{fmtMoney(descuentoTotal)}</td>
              </tr>
            </>
          )}
          <tr>
            <td style={{ ...tdL, fontWeight: 'bold' }}>TOTAL:</td>
            <td style={{ ...tdR, fontWeight: 'bold', fontSize: '10pt' }}>{fmtMoney(Number(orden.total))}</td>
          </tr>
        </tbody>
      </table>

      <Sep />

      {/* ── TOTAL EN LETRAS ── */}
      <div style={{ fontSize: '8.5pt', fontWeight: 'bold', marginBottom: '4px', wordBreak: 'break-word' }}>
        {totalLetras}
      </div>

      {/* ── PAGO / CAMBIO ── */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
        <tbody>
          <tr>
            <td style={tdL}>Pago:</td>
            <td style={tdR}>{fmtMoney(Number(orden.pago_recibido))}</td>
          </tr>
          <tr>
            <td style={tdL}>Cambio:</td>
            <td style={tdR}>{fmtMoney(Math.max(0, Number(orden.cambio)))}</td>
          </tr>
        </tbody>
      </table>

      <Sep />

      {/* ── PIE DE PÁGINA LEGAL ── */}
      <div style={{ fontSize: '7.5pt', textAlign: 'center', lineHeight: '1.3' }}>
        <div>POSTERIOR A LA ENTREGA DE</div>
        <div>SUS ESTUDIOS LA INFORMACION</div>
        <div>SE BORRA DEL SISTEMA</div>
        <div>SE CUENTA CON UN MES PARA</div>
        <div>RECOGER LOS ESTUDIOS</div>
        <div>POSTERIOR A ESE PLAZO</div>
        <div style={{ fontWeight: 'bold' }}>NO NOS HACEMOS RESPONSABLES</div>
      </div>

      <Sep />

      {/* ── AUTOFACTURACIÓN ── */}
      <div style={{ fontSize: '7.5pt', textAlign: 'center', lineHeight: '1.3' }}>
        <div>Para factura de ticket dentro de</div>
        <div>las 24 Hrs ingresa a :</div>
        <div style={{ fontWeight: 'bold', wordBreak: 'break-all' }}>
          {`${process.env.NEXT_PUBLIC_SITE_URL ?? 'https://example.com'}/autofactura`}
        </div>
      </div>

      {/* Espacio final: 8mm para corte automático, 2mm para impresora text-only */}
      <div style={{ height: isTextOnly ? '2mm' : '8mm' }} />
    </div>
  )
}
