'use client'

import { useState, useMemo } from 'react'
import { Plus, Pencil, Trash2, Loader2, X, Mail, Search } from 'lucide-react'
import type { ReceptorFiscal } from '@/shared/types/database'

const REGIMENES = [
  { value: '601', label: '601 – General de Ley Personas Morales' },
  { value: '603', label: '603 – Personas Morales con Fines no Lucrativos' },
  { value: '605', label: '605 – Sueldos y Salarios e Ingresos Asimilados' },
  { value: '606', label: '606 – Arrendamiento' },
  { value: '607', label: '607 – Régimen de Enajenación o Adquisición de Bienes' },
  { value: '608', label: '608 – Demás ingresos' },
  { value: '610', label: '610 – Residentes en el Extranjero' },
  { value: '611', label: '611 – Ingresos por Dividendos' },
  { value: '612', label: '612 – Personas Físicas con Actividades Empresariales y Profesionales' },
  { value: '614', label: '614 – Ingresos por intereses' },
  { value: '615', label: '615 – Régimen de los ingresos por obtención de premios' },
  { value: '616', label: '616 – Sin obligaciones fiscales' },
  { value: '620', label: '620 – Sociedades Cooperativas de Producción' },
  { value: '621', label: '621 – Incorporación Fiscal' },
  { value: '622', label: '622 – Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras' },
  { value: '623', label: '623 – Opcional para Grupos de Sociedades' },
  { value: '624', label: '624 – Coordinados' },
  { value: '625', label: '625 – Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas' },
  { value: '626', label: '626 – Régimen Simplificado de Confianza' },
]

const USOS_CFDI = [
  { value: 'G01', label: 'G01 – Adquisición de mercancias' },
  { value: 'G02', label: 'G02 – Devoluciones, descuentos o bonificaciones' },
  { value: 'G03', label: 'G03 – Gastos en general' },
  { value: 'I01', label: 'I01 – Construcciones' },
  { value: 'I02', label: 'I02 – Mobilario y equipo de oficina' },
  { value: 'I03', label: 'I03 – Equipo de transporte' },
  { value: 'I04', label: 'I04 – Equipo de computo y accesorios' },
  { value: 'I05', label: 'I05 – Dados, troqueles, moldes, matrices y herramental' },
  { value: 'I06', label: 'I06 – Comunicaciones telefónicas' },
  { value: 'I07', label: 'I07 – Comunicaciones satelitales' },
  { value: 'I08', label: 'I08 – Otra maquinaria y equipo' },
  { value: 'D01', label: 'D01 – Honorarios médicos, dentales y gastos hospitalarios' },
  { value: 'D02', label: 'D02 – Gastos médicos por incapacidad o discapacidad' },
  { value: 'D03', label: 'D03 – Gastos funerales' },
  { value: 'D04', label: 'D04 – Donativos' },
  { value: 'D05', label: 'D05 – Intereses reales por créditos hipotecarios (casa habitación)' },
  { value: 'D06', label: 'D06 – Aportaciones voluntarias al SAR' },
  { value: 'D07', label: 'D07 – Primas por seguros de gastos médicos' },
  { value: 'D08', label: 'D08 – Gastos de transportación escolar obligatoria' },
  { value: 'D09', label: 'D09 – Depósitos en cuentas para el ahorro' },
  { value: 'D10', label: 'D10 – Pagos por servicios educativos (colegiaturas)' },
  { value: 'S01', label: 'S01 – Sin efectos fiscales' },
  { value: 'CP01', label: 'CP01 – Pagos' },
  { value: 'CN01', label: 'CN01 – Nómina' },
]

type FormState = {
  id?: string
  rfc: string
  razon_social: string
  regimen_fiscal: string
  codigo_postal: string
  uso_cfdi: string
  email: string
}

const EMPTY_FORM: FormState = {
  rfc: '',
  razon_social: '',
  regimen_fiscal: '616',
  codigo_postal: '',
  uso_cfdi: 'G03',
  email: '',
}

interface Props {
  initial: ReceptorFiscal[]
}

export function ReceptoresAdmin({ initial }: Props) {
  const [receptores, setReceptores] = useState<ReceptorFiscal[]>(initial)
  const [modal, setModal] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  // Filtrado client-side por Razón Social o RFC
  const filtrados = useMemo(() => {
    if (!search.trim()) return receptores
    const q = search.trim().toLowerCase()
    return receptores.filter(r =>
      r.razon_social.toLowerCase().includes(q) ||
      r.rfc.toLowerCase().includes(q)
    )
  }, [receptores, search])

  const openNew = () => { setModal({ ...EMPTY_FORM }); setError(null) }
  const openEdit = (r: ReceptorFiscal) => {
    setModal({
      id: r.id,
      rfc: r.rfc,
      razon_social: r.razon_social,
      regimen_fiscal: r.regimen_fiscal,
      codigo_postal: r.codigo_postal,
      uso_cfdi: r.uso_cfdi,
      email: r.email ?? '',
    })
    setError(null)
  }

  const handleSave = async () => {
    if (!modal) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/receptores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...modal,
          email: modal.email.trim() || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Error al guardar'); return }

      setReceptores(prev =>
        modal.id
          ? prev.map(r => r.id === data.id ? data : r)
          : [data, ...prev]
      )
      setModal(null)
    } catch {
      setError('Error de conexion')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('¿Desactivar este receptor? Ya no aparecerá al facturar.')) return
    setDeletingId(id)
    try {
      await fetch(`/api/receptores?id=${id}`, { method: 'DELETE' })
      setReceptores(prev => prev.filter(r => r.id !== id))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Buscador */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por Razón Social o RFC..."
            className="w-full rounded-lg border border-gray-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
        <p className="text-sm text-gray-400 shrink-0">
          {filtrados.length} de {receptores.length} receptor{receptores.length !== 1 ? 'es' : ''}
        </p>
        <button
          onClick={openNew}
          className="ml-auto inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Nuevo receptor
        </button>
      </div>

      {/* Table */}
      {receptores.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 p-12 text-center text-gray-400">
          No hay receptores registrados. Crea el primero.
        </div>
      ) : filtrados.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-200 p-10 text-center text-gray-400 text-sm">
          Sin resultados para &ldquo;{search}&rdquo;
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Razón Social</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">RFC</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Régimen</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">C.P.</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Uso CFDI</th>
                <th className="px-4 py-3 text-left font-medium text-gray-500">Correo</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtrados.map(r => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{r.razon_social}</td>
                  <td className="px-4 py-3 font-mono text-gray-700">{r.rfc}</td>
                  <td className="px-4 py-3 text-gray-600">{r.regimen_fiscal}</td>
                  <td className="px-4 py-3 text-gray-600">{r.codigo_postal}</td>
                  <td className="px-4 py-3 text-gray-600">{r.uso_cfdi}</td>
                  <td className="px-4 py-3 text-gray-500">
                    {r.email ? (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" />
                        {r.email}
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => openEdit(r)}
                        className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-blue-600"
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(r.id)}
                        disabled={deletingId === r.id}
                        className="rounded p-1.5 text-gray-400 hover:bg-gray-100 hover:text-red-600 disabled:opacity-40"
                        title="Desactivar"
                      >
                        {deletingId === r.id
                          ? <Loader2 className="h-4 w-4 animate-spin" />
                          : <Trash2 className="h-4 w-4" />
                        }
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-base font-semibold text-gray-900">
                {modal.id ? 'Editar receptor' : 'Nuevo receptor'}
              </h2>
              <button onClick={() => setModal(null)} className="rounded p-1 text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 px-6 py-5">
              {/* RFC */}
              <div>
                <label className="block text-sm font-medium text-gray-700">RFC *</label>
                <input
                  type="text"
                  value={modal.rfc}
                  onChange={e => setModal(m => m && ({ ...m, rfc: e.target.value.toUpperCase() }))}
                  disabled={!!modal.id}
                  maxLength={13}
                  placeholder="XAXX010101000"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm uppercase focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-400"
                />
              </div>

              {/* Razón Social */}
              <div>
                <label className="block text-sm font-medium text-gray-700">Razón Social *</label>
                <input
                  type="text"
                  value={modal.razon_social}
                  onChange={e => setModal(m => m && ({ ...m, razon_social: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                {/* Código Postal */}
                <div>
                  <label className="block text-sm font-medium text-gray-700">Código Postal *</label>
                  <input
                    type="text"
                    value={modal.codigo_postal}
                    onChange={e => setModal(m => m && ({ ...m, codigo_postal: e.target.value }))}
                    maxLength={5}
                    placeholder="00000"
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                {/* Uso CFDI */}
                <div>
                  <label className="block text-sm font-medium text-gray-700">Uso CFDI *</label>
                  <select
                    value={modal.uso_cfdi}
                    onChange={e => setModal(m => m && ({ ...m, uso_cfdi: e.target.value }))}
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    {USOS_CFDI.map(u => (
                      <option key={u.value} value={u.value}>{u.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Régimen Fiscal */}
              <div>
                <label className="block text-sm font-medium text-gray-700">Régimen Fiscal *</label>
                <select
                  value={modal.regimen_fiscal}
                  onChange={e => setModal(m => m && ({ ...m, regimen_fiscal: e.target.value }))}
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  {REGIMENES.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              {/* Correo */}
              <div>
                <label className="block text-sm font-medium text-gray-700">Correo electrónico</label>
                <input
                  type="email"
                  value={modal.email}
                  onChange={e => setModal(m => m && ({ ...m, email: e.target.value }))}
                  placeholder="correo@empresa.com"
                  className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
                <p className="mt-1 text-xs text-gray-400">Se usa para enviar la factura por correo.</p>
              </div>

              {error && (
                <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 border-t px-6 py-4">
              <button
                onClick={() => setModal(null)}
                disabled={saving}
                className="rounded-md bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {modal.id ? 'Guardar cambios' : 'Crear receptor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
