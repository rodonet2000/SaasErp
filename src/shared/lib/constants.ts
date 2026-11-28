// Branding. Single source of truth for every user-visible product name so a
// new deployment only has to set two environment variables instead of hunting
// hardcoded strings across the UI, tickets, PDFs and e-mail templates.
//
// NEXT_PUBLIC_* is required: these values are rendered by client components.
export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME ?? 'ERP'

/** Uppercase trade name used on printed documents (tickets, reports, PDFs). */
export const APP_LEGAL_NAME = process.env.NEXT_PUBLIC_APP_LEGAL_NAME ?? APP_NAME.toUpperCase()

/** Short descriptive line shown under the product name on printed documents. */
export const APP_TAGLINE = process.env.NEXT_PUBLIC_APP_TAGLINE ?? ''

/** Logo served from /public. Replace the file or point this at another asset. */
export const APP_LOGO = process.env.NEXT_PUBLIC_APP_LOGO ?? '/logo.png'

export const ROLES = {
  DIRECCION:    'direccion',
  ASESOR:       'asesor',
  COORDINADOR:  'coordinador',
  RECEPCION:    'recepcion',
} as const

export const ROLE_LABELS: Record<string, string> = {
  direccion:    'Dirección',
  asesor:       'Asesor Comercial',
  coordinador:  'Coordinador Comercial',
  recepcion:    'Recepción',
  administracion: 'Administración',
}

export const METODOS_PAGO = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta_debito', label: 'Tarjeta Débito' },
  { value: 'tarjeta_credito', label: 'Tarjeta Crédito' },
] as const

export const CATEGORIAS_GASTO = [
  { value: 'renta', label: 'Renta' },
  { value: 'internet', label: 'Internet' },
  { value: 'proveedores', label: 'Proveedores' },
  { value: 'limpieza', label: 'Limpieza' },
  { value: 'papeleria', label: 'Papelería' },
  { value: 'otros', label: 'Otros' },
] as const

export const UNIDADES_MEDIDA = [
  { value: 'pieza',   label: 'Pieza(s)' },
  { value: 'caja',    label: 'Caja(s)' },
  { value: 'paquete', label: 'Paquete(s)' },
  { value: 'rollo',   label: 'Rollo(s)' },
  { value: 'litro',   label: 'Litro(s)' },
  { value: 'mililitro', label: 'Mililitro(s)' },
  { value: 'gramo',   label: 'Gramo(s)' },
  { value: 'kilogramo', label: 'Kilogramo(s)' },
  { value: 'metro',   label: 'Metro(s)' },
  { value: 'cm',      label: 'Centímetro(s)' },
  { value: 'par',     label: 'Par(es)' },
  { value: 'servicio', label: 'Servicio(s)' },
] as const

export const CONCEPTOS_ENTRADA = [
  { value: 'Compra',         label: 'Compra' },
  { value: 'Ajuste_entrada', label: 'Ajuste de inventario (entrada)' },
  { value: 'Transferencia_entrada', label: 'Transferencia recibida' },
] as const

export const CONCEPTOS_SALIDA = [
  { value: 'Consumo',        label: 'Consumo en estudio' },
  { value: 'Merma',          label: 'Merma / Desperdicio' },
  { value: 'Ajuste_salida',  label: 'Ajuste de inventario (salida)' },
  { value: 'Transferencia_salida', label: 'Transferencia enviada' },
] as const

export const ESTADOS_ORDEN_COMPRA = [
  { value: 'borrador',         label: 'Borrador',          color: 'bg-gray-100 text-gray-600' },
  { value: 'aprobada',         label: 'Aprobada',          color: 'bg-blue-100 text-blue-700' },
  { value: 'recibida_parcial', label: 'Recibida Parcial',  color: 'bg-amber-100 text-amber-700' },
  { value: 'recibida',         label: 'Recibida',          color: 'bg-green-100 text-green-700' },
  { value: 'cancelada',        label: 'Cancelada',         color: 'bg-red-100 text-red-700' },
] as const

export const NIVELES_FIDELIZACION = [
  { value: 'platino', label: 'Platino', color: 'bg-blue-500', textColor: 'text-blue-700', min: 12 },
  { value: 'oro', label: 'Oro', color: 'bg-amber-500', textColor: 'text-amber-700', min: 6 },
  { value: 'plata', label: 'Plata', color: 'bg-gray-400', textColor: 'text-gray-600', min: 3 },
  { value: 'bronce', label: 'Bronce', color: 'bg-orange-600', textColor: 'text-orange-700', min: 1 },
  { value: 'inactivo', label: 'Inactivo', color: 'bg-gray-700', textColor: 'text-gray-500', min: 0 },
] as const

export const ZONAS = [
  { value: 'centro', label: 'Centro' },
  { value: 'norte', label: 'Norte' },
  { value: 'sur', label: 'Sur' },
  { value: 'foraneo', label: 'Foráneo' },
] as const

export const ESTADOS_ORDEN = [
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'en_proceso', label: 'En Proceso' },
  { value: 'entregado', label: 'Entregado' },
  { value: 'cancelado', label: 'Cancelado' },
] as const

export const PRIORIDADES = [
  { value: 'normal', label: 'Normal' },
  { value: 'urgente', label: 'Urgente' },
] as const

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const

export const SIN_REFERENCIA_ID = 'e68657db-0d3b-44cc-b630-0f1cc2ebb1a3'
export const SIN_REFERENCIA_LABEL = 'A QUIEN CORRESPONDA'

// Factura Global — receptor Público en General (regla 2.7.3.3 RCFF)
export const RFC_PUBLICO_GENERAL = 'XAXX010101000'
export const NOMBRE_PUBLICO_GENERAL = 'PUBLICO EN GENERAL'
export const REGIMEN_SIN_OBLIGACIONES = '616'
export const USO_CFDI_SIN_EFECTOS = 'S01'

export const PERIODICIDAD_OPTIONS = [
  { value: '01', label: 'Diario' },
  { value: '02', label: 'Semanal' },
  { value: '03', label: 'Quincenal' },
  { value: '04', label: 'Mensual' },
  { value: '05', label: 'Bimestral' },
] as const

// Mapa de método de pago interno → código CFDI
export const METODO_PAGO_CFDI: Record<string, string> = {
  efectivo:        '01',
  transferencia:   '03',
  tarjeta_debito:  '28',
  tarjeta_credito: '04',
}

// ── Catálogos SAT para visualización ──────────────────────────────────────────

// Forma de Pago SAT (código → descripción completa)
export const FORMAS_PAGO_SAT: Record<string, string> = {
  '01': 'Efectivo',
  '02': 'Cheque nominativo',
  '03': 'Transferencia electrónica de fondos',
  '04': 'Tarjeta de crédito',
  '05': 'Monedero electrónico',
  '06': 'Dinero electrónico',
  '08': 'Vales de despensa',
  '12': 'Dación en pago',
  '13': 'Pago por subrogación',
  '14': 'Pago por consignación',
  '15': 'Condonación',
  '17': 'Compensación',
  '23': 'Novación',
  '24': 'Confusión',
  '25': 'Remisión de deuda',
  '26': 'Prescripción o caducidad',
  '27': 'A satisfacción del acreedor',
  '28': 'Tarjeta de débito',
  '29': 'Tarjeta de servicios',
  '30': 'Aplicación de anticipos',
  '31': 'Intermediario pagos',
  '99': 'Por definir',
}

// Método de Pago CFDI (PUE / PPD)
export const METODOS_PAGO_SAT: Record<string, string> = {
  PUE: 'PUE — Pago en una sola exhibición',
  PPD: 'PPD — Pago en parcialidades o diferido',
}

// Uso de CFDI SAT (código → descripción)
export const USOS_CFDI_SAT: Record<string, string> = {
  G01: 'G01 — Adquisición de mercancías',
  G02: 'G02 — Devoluciones, descuentos o bonificaciones',
  G03: 'G03 — Gastos en general',
  I01: 'I01 — Construcciones',
  I02: 'I02 — Mobiliario y equipo de oficina por inversiones',
  I03: 'I03 — Equipo de transporte',
  I04: 'I04 — Equipo de cómputo y accesorios',
  I05: 'I05 — Dados, troqueles, moldes, matrices y herramental',
  I06: 'I06 — Comunicaciones telefónicas',
  I07: 'I07 — Comunicaciones satelitales',
  I08: 'I08 — Otra maquinaria y equipo',
  D01: 'D01 — Honorarios médicos, dentales y gastos hospitalarios',
  D02: 'D02 — Gastos médicos por incapacidad o discapacidad',
  D03: 'D03 — Gastos funerales',
  D04: 'D04 — Donativos',
  D05: 'D05 — Intereses reales efectivamente pagados por créditos hipotecarios (casa habitación)',
  D06: 'D06 — Aportaciones voluntarias al SAR',
  D07: 'D07 — Primas por seguros de gastos médicos',
  D08: 'D08 — Gastos de transportación escolar obligatoria',
  D09: 'D09 — Depósitos en cuentas para el ahorro, primas que tengan como base planes de pensiones',
  D10: 'D10 — Pagos por servicios educativos (colegiaturas)',
  P01: 'P01 — Por definir',
  S01: 'S01 — Sin efectos fiscales',
  CP01: 'CP01 — Pagos',
  CN01: 'CN01 — Nómina',
}

// Régimen Fiscal SAT (código → descripción)
export const REGIMENES_SAT: Record<string, string> = {
  '601': '601 — General de Ley Personas Morales',
  '603': '603 — Personas Morales con Fines no Lucrativos',
  '605': '605 — Sueldos y Salarios e Ingresos Asimilados a Salarios',
  '606': '606 — Arrendamiento',
  '607': '607 — Régimen de Enajenación o Adquisición de Bienes',
  '608': '608 — Demás ingresos',
  '610': '610 — Residentes en el Extranjero sin Establecimiento Permanente en México',
  '611': '611 — Ingresos por Dividendos (socios y accionistas)',
  '612': '612 — Personas Físicas con Actividades Empresariales y Profesionales',
  '614': '614 — Ingresos por intereses',
  '615': '615 — Régimen de los ingresos por obtención de premios',
  '616': '616 — Sin obligaciones fiscales',
  '620': '620 — Sociedades Cooperativas de Producción que optan por diferir sus ingresos',
  '621': '621 — Incorporación Fiscal',
  '622': '622 — Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras',
  '623': '623 — Opcional para Grupos de Sociedades',
  '624': '624 — Coordinados',
  '625': '625 — Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas',
  '626': '626 — Régimen Simplificado de Confianza (RESICO)',
}
