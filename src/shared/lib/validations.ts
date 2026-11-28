import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
})

export const signupSchema = z.object({
  full_name: z.string().min(2, 'Nombre requerido'),
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
  role: z.enum(['direccion', 'asesor', 'recepcion'], { message: 'Rol inválido' }),
  sucursal_id: z.string().uuid('Sucursal requerida'),
})

export const doctorSchema = z.object({
  nombres: z.string().min(2, 'Nombres requeridos'),
  apellido_paterno: z.string().min(1, 'Apellido paterno requerido'),
  apellido_materno: z.string().min(1, 'Apellido materno requerido'),
  especialidad_id: z.string().uuid('Especialidad requerida').optional().nullable(),
  telefono: z.string().max(15).optional().nullable(),
  email: z.string().email('Email inválido').optional().nullable().or(z.literal('')),
  direccion: z.string().optional().nullable(),
  colonia: z.string().optional().nullable(),
  codigo_postal: z.string().max(5).optional().nullable(),
  ciudad: z.string().optional().nullable(),
  zona_id: z.string().uuid().optional().nullable(),
  asesor_id: z.string().uuid().optional().nullable(),
  notas: z.string().optional().nullable(),
})

export const zonaSchema = z.object({
  nombre: z.string().min(2, 'Nombre requerido'),
  descripcion: z.string().optional().nullable(),
})

export const especialidadSchema = z.object({
  nombre: z.string().min(2, 'Nombre requerido'),
})

export const pacienteSchema = z.object({
  nombre: z.string().min(2, 'Nombre del paciente requerido'),
  edad: z.coerce.number().int().min(0).max(150).optional().nullable(),
  telefono: z.string().max(15).optional().nullable(),
  email: z.string().email('Email inválido').optional().nullable().or(z.literal('')),
})

export const ordenItemSchema = z.object({
  estudio_id: z.string().uuid('Estudio requerido'),
  cantidad: z.coerce.number().int().min(1, 'Mínimo 1'),
  precio_unitario: z.coerce.number().min(0),
  descuento_unitario: z.coerce.number().min(0).optional().default(0),
  importe: z.coerce.number().min(0),
})

export const ordenSchema = z.object({
  paciente_nombre: z.string().min(2, 'Nombre del paciente requerido'),
  paciente_edad: z.coerce.number().int().min(0).max(150).optional().nullable(),
  paciente_fecha_nacimiento: z.string().optional().nullable(),
  paciente_telefono: z.string().max(15).optional().nullable(),
  paciente_email: z.string().email().optional().nullable().or(z.literal('')),
  doctor_id: z.string().uuid('Debe seleccionar un doctor que refirió al paciente'),
  items: z.array(ordenItemSchema).min(1, 'Debe agregar al menos un estudio'),
  metodo_pago: z.enum(['efectivo', 'transferencia', 'tarjeta_debito', 'tarjeta_credito'], {
    message: 'Método de pago requerido',
  }),
  prioridad: z.enum(['normal', 'urgente']).default('normal'),
  descuento: z.coerce.number().min(0).default(0),
  pago_recibido: z.coerce.number().min(0, 'Pago recibido requerido'),
  fecha_entrega: z.string().optional().nullable(),
  notas: z.string().optional().nullable(),
  convenio_id: z.string().uuid().optional().nullable(),
})

export const estudioSchema = z.object({
  nombre:           z.string().min(2, 'Nombre del estudio requerido'),
  descripcion:      z.string().optional().nullable(),
  precio:           z.coerce.number().min(0, 'Precio debe ser positivo'),
  clave_sat:        z.string().max(8).optional().nullable(),
  clave_unidad_sat: z.string().max(3).optional().nullable(),
  iva_tasa:         z.coerce.number().refine(v => [0, 0.08, 0.16].includes(v), 'Tasa IVA inválida').default(0.16),
  objeto_imp:       z.enum(['01', '02', '03']).default('02'),
})

export const gastoSchema = z.object({
  concepto: z.string().min(2, 'Concepto requerido'),
  monto: z.coerce.number().positive('Monto debe ser positivo'),
  categoria: z.enum(['renta', 'internet', 'proveedores', 'limpieza', 'papeleria', 'otros'], {
    message: 'Categoría requerida',
  }),
})

export const metaSchema = z.object({
  anio: z.coerce.number().int().min(2020).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
  meta_monto: z.coerce.number().positive('Meta debe ser positiva'),
  sucursal_id: z.string().uuid('Sucursal requerida'),
})

export const receptorFiscalSchema = z.object({
  rfc: z.string()
    .min(12, 'RFC debe tener 12 o 13 caracteres')
    .max(13, 'RFC debe tener 12 o 13 caracteres')
    .regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, 'Formato de RFC inválido'),
  razon_social: z.string().min(2, 'Razón social requerida'),
  regimen_fiscal: z.string().length(3, 'Régimen fiscal requerido'),
  codigo_postal: z.string().length(5, 'Código postal debe tener 5 dígitos'),
  uso_cfdi: z.string().min(3).max(4).default('G03'),
  email: z.string().email('Email inválido').optional().nullable().or(z.literal('')),
})

export const sucursalSchema = z.object({
  nombre: z.string().min(2, 'Nombre requerido'),
  direccion: z.string().optional().nullable(),
  telefono: z.string().max(15).optional().nullable(),
})

export const usuarioSchema = z.object({
  full_name: z.string().min(2, 'Nombre requerido'),
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'Mínimo 6 caracteres'),
  role: z.enum(['direccion', 'asesor', 'recepcion'], { message: 'Rol inválido' }),
  sucursal_id: z.string().uuid('Sucursal requerida'),
})

