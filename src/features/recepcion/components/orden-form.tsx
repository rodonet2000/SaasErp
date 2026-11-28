'use client'

import { useState, useEffect, useTransition } from 'react'
import { Plus, Trash2, Loader2, ClipboardList, Tag, Hash } from 'lucide-react'
// client-side data fetching via API routes
import { createOrden } from '@/actions/ordenes'
import { DoctorSearch } from '@/features/recepcion/components/doctor-search'
import { METODOS_PAGO, PRIORIDADES } from '@/shared/lib/constants'
import { formatCurrency, cn } from '@/shared/lib/utils'
import type { Estudio, MetodoPago, Prioridad } from '@/shared/types/database'

interface OrdenItemRow {
  estudio_id: string
  nombre: string
  cantidad: number
  precio_unitario: number
  descuento_pct: number        // porcentaje 0-100 (UI only)
  descuento_unitario: number   // monto calculado (enviado al backend)
  importe: number
}

interface OrdenFormProps {
  // Sucursal efectiva de la orden. null = sin restricción (dirección viendo todas las sucursales).
  sucursalId: string | null
}

export function OrdenForm({ sucursalId }: OrdenFormProps) {
  // Paciente
  const [pacienteNombre, setPacienteNombre] = useState('')
  const [pacienteEdad, setPacienteEdad] = useState('')
  const [pacienteFechaNacimiento, setPacienteFechaNacimiento] = useState('')
  const [pacienteTelefono, setPacienteTelefono] = useState('')

  // Doctor
  const [doctorId, setDoctorId] = useState('')
  const [doctorNombre, setDoctorNombre] = useState('')
  const [doctorError, setDoctorError] = useState(false)

  // Estudios
  const [estudios, setEstudios] = useState<Estudio[]>([])
  const [selectedEstudioId, setSelectedEstudioId] = useState('')
  const [items, setItems] = useState<OrdenItemRow[]>([])

  // Pago
  const [convenioId, setConvenioId] = useState<string>('')
  const [convenios, setConvenios] = useState<{ id: string; nombre: string; descuento_porcentaje: number }[]>([])
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo')
  const [pagoRecibido, setPagoRecibido] = useState(0)

  // Extras
  const [prioridad, setPrioridad] = useState<Prioridad>('normal')
  const [fechaEntrega, setFechaEntrega] = useState('')
  const [notas, setNotas] = useState('')

  // Serie de ticket
  const [series, setSeries] = useState<{ serie: string; is_default: boolean; ultimo_folio: number }[]>([])
  const [selectedSerie, setSelectedSerie] = useState('')

  // State
  const [isPending, startTransition] = useTransition()
  const [formError, setFormError] = useState('')
  const [attemptedSubmit, setAttemptedSubmit] = useState(false)

  // Fetch catálogos
  useEffect(() => {
    async function fetchEstudios() {
      const res = await fetch('/api/estudios')
      if (res.ok) setEstudios(await res.json() as Estudio[])
    }
    async function fetchConvenios() {
      const res = await fetch('/api/convenios')
      if (res.ok) setConvenios(await res.json())
    }
    async function fetchSeries() {
      const res = await fetch('/api/series/ticket')
      if (res.ok) {
        const data = await res.json() as { serie: string; is_default: boolean; ultimo_folio: number }[]
        setSeries(data)
        const def = data.find(s => s.is_default) ?? data[0]
        if (def) setSelectedSerie(def.serie)
      }
    }
    fetchEstudios()
    fetchConvenios()
    fetchSeries()
  }, [])

  // Estudios disponibles en la sucursal de la orden.
  // sucursalId null (dirección viendo todas) => sin filtro.
  // sucursal_ids vacío/ausente en el estudio => disponible en todas las sucursales.
  const estudiosDisponibles = sucursalId
    ? estudios.filter(e => !e.sucursal_ids || e.sucursal_ids.length === 0 || e.sucursal_ids.includes(sucursalId))
    : estudios

  // Redondea a centavos para evitar errores de punto flotante en comparaciones
  const r2 = (n: number) => Math.round(n * 100) / 100

  // Calculations — Number() + r2() evitan NaN por strings de pg y epsilon flotante
  // importe ya incluye el descuento por ítem, por lo que subtotal ES el total a cobrar
  const subtotal  = r2(items.reduce((sum, item) => sum + Number(item.importe), 0))
  const descuento = r2(items.reduce((sum, item) => sum + Number(item.descuento_unitario), 0))
  const total     = subtotal   // descuento es solo informativo; ya está reflejado en subtotal
  const cambio    = r2(Number(pagoRecibido) - total)

  function calcularEdadDesde(fechaNac: string): number | null {
    if (!fechaNac) return null
    const hoy = new Date()
    const nac = new Date(fechaNac)
    if (isNaN(nac.getTime())) return null
    let edad = hoy.getFullYear() - nac.getFullYear()
    const diffMes = hoy.getMonth() - nac.getMonth()
    if (diffMes < 0 || (diffMes === 0 && hoy.getDate() < nac.getDate())) edad--
    return edad >= 0 ? edad : null
  }

  function handleFechaNacimientoChange(fecha: string) {
    setPacienteFechaNacimiento(fecha)
    const edad = calcularEdadDesde(fecha)
    if (edad !== null) setPacienteEdad(String(edad))
  }

  function handleAddEstudio() {
    if (!selectedEstudioId) return
    const estudio = estudios.find((e) => e.id === selectedEstudioId)
    if (!estudio) return

    const existing = items.find((item) => item.estudio_id === estudio.id)
    if (existing) {
      setItems(
        items.map((item) => {
          if (item.estudio_id !== estudio.id) return item
          const newCant = item.cantidad + 1
          const desc    = r2(newCant * Number(item.precio_unitario) * item.descuento_pct / 100)
          return { ...item, cantidad: newCant, descuento_unitario: desc, importe: r2(newCant * Number(item.precio_unitario) - desc) }
        })
      )
    } else {
      setItems([
        ...items,
        {
          estudio_id: estudio.id,
          nombre: estudio.nombre,
          cantidad: 1,
          precio_unitario: Number(estudio.precio),
          descuento_pct: 0,
          descuento_unitario: 0,
          importe: r2(Number(estudio.precio)),
        },
      ])
    }
    setSelectedEstudioId('')
  }

  function handleRemoveItem(estudioId: string) {
    setItems(items.filter((item) => item.estudio_id !== estudioId))
  }

  function handleCantidadChange(estudioId: string, cantidad: number) {
    if (cantidad < 1) return
    setItems(items.map(item => {
      if (item.estudio_id !== estudioId) return item
      const desc = r2(cantidad * Number(item.precio_unitario) * item.descuento_pct / 100)
      return { ...item, cantidad, descuento_unitario: desc, importe: r2(cantidad * Number(item.precio_unitario) - desc) }
    }))
  }

  function handlePrecioChange(estudioId: string, precio: number) {
    if (precio < 0) return
    setItems(items.map(item => {
      if (item.estudio_id !== estudioId) return item
      const desc = r2(Number(item.cantidad) * precio * item.descuento_pct / 100)
      return { ...item, precio_unitario: precio, descuento_unitario: desc, importe: r2(Number(item.cantidad) * precio - desc) }
    }))
  }

  function handleDescuentoPctChange(estudioId: string, pct: number) {
    if (pct < 0 || pct > 100) return
    setItems(items.map(item => {
      if (item.estudio_id !== estudioId) return item
      const desc = r2(Number(item.cantidad) * Number(item.precio_unitario) * pct / 100)
      return { ...item, descuento_pct: pct, descuento_unitario: desc, importe: r2(Number(item.cantidad) * Number(item.precio_unitario) - desc) }
    }))
  }

  function handleConvenioChange(id: string) {
    setConvenioId(id)
    if (!id) {
      setItems(prev => prev.map(item => ({
        ...item,
        descuento_pct: 0,
        descuento_unitario: 0,
        importe: r2(item.cantidad * item.precio_unitario),
      })))
      return
    }
    const conv = convenios.find(c => c.id === id)
    if (!conv) return
    const pct = Number(conv.descuento_porcentaje)
    setItems(prev => prev.map(item => {
      const desc = r2(item.cantidad * Number(item.precio_unitario) * pct / 100)
      return { ...item, descuento_pct: pct, descuento_unitario: desc, importe: r2(item.cantidad * Number(item.precio_unitario) - desc) }
    }))
  }

  function handleDoctorSelect(id: string, nombre: string) {
    setDoctorId(id)
    setDoctorNombre(nombre)
    setDoctorError(false)
  }

  function handleSubmit() {
    setAttemptedSubmit(true)
    setFormError('')

    if (!pacienteNombre.trim()) {
      setFormError('El nombre del paciente es requerido')
      return
    }
    if (!doctorId) {
      setDoctorError(true)
      setFormError('Debe seleccionar un doctor que refirió al paciente')
      return
    }
    if (items.length === 0) {
      setFormError('Debe agregar al menos un estudio')
      return
    }
    if (r2(Number(pagoRecibido)) < total) {
      setFormError('El pago recibido no puede ser menor al total')
      return
    }

    startTransition(async () => {
      const result = await createOrden({
        paciente_nombre: pacienteNombre.trim(),
        paciente_edad: pacienteEdad ? Number(pacienteEdad) : null,
        paciente_fecha_nacimiento: pacienteFechaNacimiento || null,
        paciente_telefono: pacienteTelefono || null,
        doctor_id: doctorId,
        items: items.map(({ estudio_id, cantidad, precio_unitario, descuento_unitario, importe }) => ({
          estudio_id,
          cantidad,
          precio_unitario,
          descuento_unitario,
          importe,
        })),
        metodo_pago: metodoPago,
        prioridad,
        descuento,
        pago_recibido: pagoRecibido,
        fecha_entrega: fechaEntrega || null,
        notas: notas || null,
        convenio_id: convenioId || null,
        serie_override: selectedSerie || null,
      })
      if (result?.error) {
        setFormError(result.error)
      }
      // On success, the server action redirects
    })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {formError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {formError}
        </div>
      )}

      {/* Selector de Serie — solo visible cuando hay más de una */}
      {series.length > 1 && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
          <Hash className="h-4 w-4 shrink-0 text-blue-500" />
          <span className="text-sm font-medium text-blue-700 whitespace-nowrap">Serie del ticket:</span>
          <div className="flex flex-wrap gap-2">
            {series.map(s => (
              <button
                key={s.serie}
                type="button"
                onClick={() => setSelectedSerie(s.serie)}
                className={cn(
                  'rounded-md border px-3 py-1 text-sm font-semibold transition-colors',
                  selectedSerie === s.serie
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-blue-300 bg-white text-blue-700 hover:bg-blue-100'
                )}
              >
                {s.serie}
                {s.is_default && (
                  <span className="ml-1 text-xs font-normal opacity-75">(default)</span>
                )}
              </button>
            ))}
          </div>
          {selectedSerie && (
            <span className="ml-auto text-xs text-blue-500 whitespace-nowrap">
              Último folio: {series.find(s => s.serie === selectedSerie)?.ultimo_folio ?? '—'}
            </span>
          )}
        </div>
      )}

      {/* Fecha de la orden — confirmar zona horaria México */}
      <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
        <span className="text-sm font-medium text-amber-800">Fecha de la orden:</span>
        <span className="text-sm font-bold text-amber-900">
          {new Date().toLocaleDateString('es-MX', {
            timeZone: 'America/Monterrey',
            weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
          })}
        </span>
        <span className="ml-auto text-xs text-amber-600">
          {new Date().toLocaleTimeString('es-MX', {
            timeZone: 'America/Monterrey',
            hour: '2-digit', minute: '2-digit',
          })} — Monterrey
        </span>
      </div>

      {/* Paciente Section */}
      <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Paciente</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nombre <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={pacienteNombre}
              onChange={(e) => setPacienteNombre(e.target.value)}
              placeholder="Nombre completo del paciente"
              className={cn(
                'block w-full rounded-lg border px-4 py-3 text-sm',
                'focus:outline-none focus:ring-2 focus:ring-brand-500/20',
                attemptedSubmit && !pacienteNombre.trim()
                  ? 'border-red-500'
                  : 'border-gray-300 focus:border-brand-500'
              )}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fecha de nacimiento
            </label>
            <input
              type="date"
              value={pacienteFechaNacimiento}
              max={new Date().toISOString().split('T')[0]}
              onChange={(e) => handleFechaNacimientoChange(e.target.value)}
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Edad
              {pacienteFechaNacimiento && (
                <span className="ml-1 text-xs font-normal text-gray-400">(calculada)</span>
              )}
            </label>
            <input
              type="number"
              value={pacienteEdad}
              onChange={(e) => { setPacienteEdad(e.target.value); setPacienteFechaNacimiento('') }}
              placeholder="Años"
              min={0}
              max={150}
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Teléfono
            </label>
            <input
              type="tel"
              value={pacienteTelefono}
              onChange={(e) => setPacienteTelefono(e.target.value)}
              placeholder="Teléfono"
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>
      </section>

      {/* Doctor Section */}
      <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Doctor que Refiere</h2>
        <DoctorSearch
          onSelect={handleDoctorSelect}
          selectedDoctor={doctorNombre}
          hasError={doctorError || (attemptedSubmit && !doctorId)}
        />
      </section>

      {/* Estudios Section */}
      <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Estudios</h2>

        <div className="flex gap-2 mb-4">
          <select
            value={selectedEstudioId}
            onChange={(e) => setSelectedEstudioId(e.target.value)}
            className="flex-1 rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          >
            <option value="">Seleccionar estudio...</option>
            {estudiosDisponibles.map((estudio) => (
              <option key={estudio.id} value={estudio.id}>
                {estudio.nombre} - {formatCurrency(estudio.precio)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddEstudio}
            disabled={!selectedEstudioId}
            className="flex items-center gap-1 rounded-lg bg-brand-500 px-4 py-3 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" />
            Agregar
          </button>
        </div>

        {items.length === 0 ? (
          <div className={cn(
            'rounded-lg border-2 border-dashed p-8 text-center',
            attemptedSubmit ? 'border-red-300 bg-red-50' : 'border-gray-200'
          )}>
            <ClipboardList className="mx-auto h-8 w-8 text-gray-400" />
            <p className="mt-2 text-sm text-gray-500">
              No se han agregado estudios
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left font-medium text-gray-600">
                    Estudio
                  </th>
                  <th className="px-3 py-2 text-center font-medium text-gray-600 w-20">
                    Cant.
                  </th>
                  <th className="px-3 py-2 text-right font-medium text-gray-600 w-28">
                    Precio c/IVA
                  </th>
                  <th className="px-3 py-2 text-right font-medium text-gray-600 w-28">
                    Dcto. %
                  </th>
                  <th className="px-3 py-2 text-right font-medium text-gray-600 w-28">
                    Importe
                  </th>
                  <th className="px-3 py-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => (
                  <tr key={item.estudio_id}>
                    <td className="px-3 py-2 text-gray-900 text-sm">{item.nombre}</td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="number"
                        value={item.cantidad}
                        onChange={(e) =>
                          handleCantidadChange(item.estudio_id, Number(e.target.value))
                        }
                        min={1}
                        className="w-14 rounded border border-gray-300 px-2 py-1 text-center text-sm focus:border-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        value={item.precio_unitario}
                        onChange={(e) =>
                          handlePrecioChange(item.estudio_id, Number(e.target.value))
                        }
                        min={0}
                        step={0.01}
                        className="w-24 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-brand-500 focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex flex-col items-end gap-0.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            value={item.descuento_pct}
                            onChange={(e) =>
                              handleDescuentoPctChange(item.estudio_id, Number(e.target.value))
                            }
                            min={0}
                            max={100}
                            step={1}
                            placeholder="0"
                            className="w-16 rounded border border-gray-300 px-2 py-1 text-right text-sm focus:border-brand-500 focus:outline-none"
                          />
                          <span className="text-sm text-gray-500">%</span>
                        </div>
                        {item.descuento_pct > 0 && (
                          <span className="text-xs text-green-600">
                            -{formatCurrency(item.descuento_unitario)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-gray-900 text-sm">
                      {formatCurrency(item.importe)}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.estudio_id)}
                        className="text-red-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-gray-200 bg-gray-50 px-4 py-3 text-right">
              <span className="text-sm text-gray-600">Subtotal: </span>
              <span className="text-base font-semibold text-gray-900">
                {formatCurrency(subtotal)}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Pago Section */}
      <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Pago</h2>

        {/* Convenio */}
        {convenios.length > 0 && (
          <div className="mb-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              <span className="inline-flex items-center gap-1.5">
                <Tag className="h-4 w-4 text-blue-500" />
                Convenio de descuento
              </span>
            </label>
            <select
              value={convenioId}
              onChange={e => handleConvenioChange(e.target.value)}
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">— Sin convenio —</option>
              {convenios.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nombre} ({Number(c.descuento_porcentaje).toFixed(0)}% off)
                </option>
              ))}
            </select>
            {convenioId && (
              <p className="mt-1 text-xs text-green-600">
                Descuento aplicado a todos los conceptos: {formatCurrency(descuento)}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Descuento
              <span className="ml-1.5 text-xs font-normal text-gray-400">(suma de conceptos)</span>
            </label>
            <div className={cn(
              'w-full rounded-lg px-4 py-3 text-sm font-semibold',
              descuento > 0 ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-gray-50 text-gray-500 border border-gray-200'
            )}>
              {descuento > 0 ? `- ${formatCurrency(descuento)}` : formatCurrency(0)}
            </div>
          </div>
          <div className="flex items-end">
            <div className="w-full rounded-lg bg-gray-100 px-4 py-3">
              <span className="text-sm text-gray-600">Total: </span>
              <span className="text-lg font-bold text-gray-900">
                {formatCurrency(total)}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Método de Pago <span className="text-red-500">*</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {METODOS_PAGO.map((metodo) => (
              <button
                key={metodo.value}
                type="button"
                onClick={() => setMetodoPago(metodo.value as MetodoPago)}
                className={cn(
                  'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
                  metodoPago === metodo.value
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                )}
              >
                {metodo.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Pago Recibido <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              value={pagoRecibido}
              onChange={(e) => setPagoRecibido(Number(e.target.value))}
              min={0}
              step={0.01}
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div className="flex items-end">
            <div
              className={cn(
                'w-full rounded-lg px-4 py-3',
                cambio >= 0 ? 'bg-green-50' : 'bg-red-50'
              )}
            >
              <span className="text-sm text-gray-600">Cambio: </span>
              <span
                className={cn(
                  'text-lg font-bold',
                  cambio >= 0 ? 'text-green-700' : 'text-red-700'
                )}
              >
                {formatCurrency(cambio > 0 ? cambio : 0)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Extras Section */}
      <section className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Opciones</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Prioridad
            </label>
            <div className="flex gap-2">
              {PRIORIDADES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setPrioridad(p.value as Prioridad)}
                  className={cn(
                    'flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
                    prioridad === p.value
                      ? p.value === 'urgente'
                        ? 'border-red-500 bg-red-50 text-red-700'
                        : 'border-brand-500 bg-brand-50 text-brand-700'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fecha estimada de entrega
            </label>
            <input
              type="datetime-local"
              value={fechaEntrega}
              onChange={(e) => setFechaEntrega(e.target.value)}
              className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notas
          </label>
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            rows={3}
            placeholder="Notas adicionales..."
            className="block w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 resize-none"
          />
        </div>
      </section>

      {/* Submit */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={isPending}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-500 px-6 py-4 text-base font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isPending ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" />
            Registrando...
          </>
        ) : (
          <>
            <ClipboardList className="h-5 w-5" />
            Registrar Orden
          </>
        )}
      </button>
    </div>
  )
}
