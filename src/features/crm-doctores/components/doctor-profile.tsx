'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft, Pencil, Phone, Mail, MapPin, User, Stethoscope,
  Users, TrendingUp, DollarSign, Calendar, Briefcase, Save, Loader2,
} from 'lucide-react'
import { NivelBadge, TendenciaBadge, EstatusBadge } from './metric-badges'
import { DoctorForm } from './doctor-form'
import { getRecentOrders, getInfoComercial, saveInfoComercial } from '@/actions/doctores'
import { formatCurrency, formatDate } from '@/shared/lib/utils'
import type { DoctorConMetricas } from '@/shared/types/database'

interface RecentOrder {
  id: string
  fecha: string
  total: number
  estado: string
  pacientes: { nombre: string } | null
}

interface DoctorProfileProps {
  doctor: DoctorConMetricas
  userRole: string
}

interface InfoComercialData {
  nombre_consultorio?: string | null
  direccion_consultorio?: string | null
  horario_atencion?: string | null
  whatsapp?: string | null
  facebook?: string | null
  instagram?: string | null
  potencial_mensual?: number | null
  observaciones?: string | null
  fecha_ultimo_contacto?: string | null
  proxima_visita?: string | null
  resultado_visita?: string | null
}

export function DoctorProfile({ doctor, userRole }: DoctorProfileProps) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [orders, setOrders] = useState<RecentOrder[]>([])
  const [infoComercial, setInfoComercial] = useState<InfoComercialData>({})
  const [savingComercial, setSavingComercial] = useState(false)

  useEffect(() => {
    async function loadData() {
      const [ordersData, comercialData] = await Promise.all([
        getRecentOrders(doctor.id),
        canEditComercial ? getInfoComercial(doctor.id) : Promise.resolve(null),
      ])
      setOrders(ordersData as unknown as RecentOrder[])
      if (comercialData) setInfoComercial(comercialData as InfoComercialData)
    }
    loadData()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doctor.id])

  const canEdit = userRole === 'direccion' || userRole === 'asesor' || userRole === 'coordinador'
  const canEditComercial = userRole === 'direccion' || userRole === 'asesor' || userRole === 'coordinador'

  async function handleSaveComercial(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSavingComercial(true)
    try {
      const fd = new FormData(e.currentTarget)
      const data: Record<string, unknown> = {}
      fd.forEach((v, k) => { data[k] = v || null })
      await saveInfoComercial(doctor.id, data)
    } finally {
      setSavingComercial(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{doctor.nombre}</h1>
            <p className="text-sm text-gray-500">
              {doctor.especialidad_nombre ?? 'Sin especialidad'}
            </p>
          </div>
        </div>
        {canEdit && (
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Pencil className="h-4 w-4" />
            Editar
          </button>
        )}
      </div>

      {/* Metric badges */}
      <div className="flex items-center gap-4">
        <NivelBadge nivel={doctor.nivel_fidelizacion} />
        <TendenciaBadge tendencia={doctor.tendencia} />
        <EstatusBadge estatus={doctor.estatus} />
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          icon={Users}
          label="Pacientes este mes"
          value={String(doctor.pacientes_mes_actual)}
        />
        <StatCard
          icon={TrendingUp}
          label="Promedio 3 meses"
          value={String(doctor.pacientes_promedio_3m)}
        />
        <StatCard
          icon={DollarSign}
          label="Ingresos este mes"
          value={formatCurrency(doctor.ingresos_mes_actual)}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Contact & Location */}
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-lg font-semibold text-gray-900">
            Informacion de contacto
          </h3>
          <div className="space-y-3">
            <InfoRow icon={Phone} label="Telefono" value={doctor.telefono} />
            <InfoRow icon={Mail} label="Email" value={doctor.email} />
            <InfoRow icon={MapPin} label="Zona" value={doctor.zona_nombre} />
            <InfoRow icon={MapPin} label="Colonia" value={doctor.colonia} />
            <InfoRow icon={MapPin} label="Ciudad" value={doctor.ciudad} />
            <InfoRow
              icon={MapPin}
              label="Direccion"
              value={doctor.direccion}
            />
            <InfoRow
              icon={Stethoscope}
              label="Especialidad"
              value={doctor.especialidad_nombre}
            />
            <InfoRow
              icon={User}
              label="Asesor asignado"
              value={doctor.asesor_nombre ?? 'Sin asignar'}
            />
            <InfoRow
              icon={Calendar}
              label="Ultima visita"
              value={doctor.ultima_visita ? formatDate(doctor.ultima_visita) : 'Sin visitas'}
            />
          </div>
        </div>

        {/* Recent referrals */}
        <div className="rounded-xl border border-gray-200 bg-white p-6">
          <h3 className="mb-4 text-lg font-semibold text-gray-900">
            Ultimas referencias
          </h3>
          {orders.length === 0 ? (
            <p className="text-sm text-gray-500">Sin ordenes registradas</p>
          ) : (
            <div className="space-y-2">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between rounded-lg border border-gray-100 px-3 py-2"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {order.pacientes?.nombre ?? 'Paciente'}
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatDate(order.fecha)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">
                      {formatCurrency(order.total)}
                    </p>
                    <p className="text-xs capitalize text-gray-500">
                      {order.estado}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Información Comercial (solo dirección y asesores) ── */}
      {canEditComercial && (
        <div className="rounded-xl border border-brand-200 bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-brand-500" />
            <h3 className="text-lg font-semibold text-gray-900">Información Comercial</h3>
          </div>
          <form onSubmit={handleSaveComercial} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field name="nombre_consultorio" label="Nombre del consultorio" defaultValue={infoComercial.nombre_consultorio} />
              <Field name="horario_atencion" label="Horario de atención" defaultValue={infoComercial.horario_atencion} />
              <Field name="whatsapp" label="WhatsApp" defaultValue={infoComercial.whatsapp} />
              <Field name="facebook" label="Facebook" defaultValue={infoComercial.facebook} />
              <Field name="instagram" label="Instagram" defaultValue={infoComercial.instagram} />
              <Field name="potencial_mensual" label="Potencial mensual (pac/mes)" type="number" defaultValue={infoComercial.potencial_mensual} />
              <Field name="fecha_ultimo_contacto" label="Último contacto" type="date" defaultValue={infoComercial.fecha_ultimo_contacto} />
              <Field name="proxima_visita" label="Próxima visita" type="date" defaultValue={infoComercial.proxima_visita} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Resultado de visita</label>
              <textarea name="resultado_visita" rows={2} defaultValue={infoComercial.resultado_visita ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Observaciones</label>
              <textarea name="observaciones" rows={3} defaultValue={infoComercial.observaciones ?? ''}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={savingComercial}
                className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
                {savingComercial ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit modal */}
      {showForm && (
        <DoctorForm
          doctor={doctor}
          userRole={userRole}
          onSuccess={() => {
            setShowForm(false)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function Field({ name, label, type = 'text', defaultValue }: {
  name: string; label: string; type?: string; defaultValue?: string | number | null
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      <input name={name} type={type} defaultValue={defaultValue ?? ''}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users
  label: string
  value: string
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center gap-3">
        <div className="rounded-lg bg-brand-50 p-2">
          <Icon className="h-5 w-5 text-brand-600" />
        </div>
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-xl font-bold text-gray-900">{value}</p>
        </div>
      </div>
    </div>
  )
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Phone
  label: string
  value: string | null | undefined
}) {
  return (
    <div className="flex items-center gap-3">
      <Icon className="h-4 w-4 shrink-0 text-gray-400" />
      <span className="text-sm text-gray-500">{label}:</span>
      <span className="text-sm font-medium text-gray-900">
        {value ?? '---'}
      </span>
    </div>
  )
}
