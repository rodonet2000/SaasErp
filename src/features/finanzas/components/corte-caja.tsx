'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Calendar,
  Banknote,
  CreditCard,
  ArrowUpCircle,
  TrendingUp,
  Building2,
  Printer,
  Lock,
  Unlock,
  Receipt,
  ClipboardList,
} from 'lucide-react'
import {
  getCorteDetallado,
  abrirSesionCaja,
  cerrarSesionCaja,
} from '@/actions/gastos'
import { formatCurrency, formatDateTime } from '@/shared/lib/utils'
import { METODOS_PAGO, APP_NAME, APP_LOGO } from '@/shared/lib/constants'
import type { Sucursal } from '@/shared/types/database'

interface CorteDeCajaProps {
  sucursales: Sucursal[]
  defaultSucursalId?: string
  userFullName?: string
}

type CorteData = Awaited<ReturnType<typeof getCorteDetallado>>

const METODO_ICONS: Record<string, typeof Banknote> = {
  efectivo: Banknote,
  transferencia: ArrowUpCircle,
  tarjeta_debito: CreditCard,
  tarjeta_credito: CreditCard,
}

function getMetodoLabel(value: string): string {
  return METODOS_PAGO.find((m) => m.value === value)?.label ?? value
}

function fmt(n: number) {
  return formatCurrency(n)
}

function fmtPct(n: number) {
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}`
}

// ─── Printable Report ────────────────────────────────────────────────────────

function PrintReport({ corte, userFullName }: { corte: CorteData; userFullName?: string }) {
  const sesion = corte.sesion
  const now = new Date()

  const efectivoRow = corte.entradas.find(e => e.metodo_pago === 'efectivo')
  const terminalTotal = corte.entradas
    .filter(e => e.metodo_pago !== 'efectivo')
    .reduce((s, e) => s + e.total, 0)

  return (
    <div id="print-report" className="font-mono text-xs text-black bg-white" style={{ width: '80mm', padding: '4mm' }}>
      {/* Header */}
      <div className="text-center mb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={APP_LOGO} alt={APP_NAME} style={{ height: '32px', width: 'auto', display: 'block', margin: '0 auto 4px' }} />
        <div className="font-bold text-sm">INFORME DE SESIÓN</div>
        <div>{APP_NAME}</div>
        <div>{corte.sucursal_nombre}</div>
        <div className="border-t border-dashed border-black my-1" />
        <div>Fecha: {now.toLocaleDateString('es-MX')} {now.toLocaleTimeString('es-MX')}</div>
        {sesion && <div>ID Sesión: {sesion.id.slice(0, 8).toUpperCase()}</div>}
        {userFullName && <div>Responsable: {userFullName}</div>}
      </div>

      <div className="border-t border-dashed border-black my-1" />

      {/* Apertura */}
      {sesion && (
        <div className="mb-1">
          <div>Saldo apertura: {fmt(Number(sesion.fondo_inicial))}</div>
          <div>Hora apertura: {formatDateTime(sesion.hora_apertura)}</div>
        </div>
      )}

      <div className="border-t border-dashed border-black my-1" />

      {/* Ventas */}
      <div className="mb-1">
        <div className="font-bold">RESUMEN DE VENTAS</div>
        <div className="flex justify-between"><span>Tickets:</span><span>#{corte.num_ordenes}</span></div>
        <div className="flex justify-between"><span>Venta total:</span><span>{fmt(corte.total_entradas)}</span></div>
        <div className="flex justify-between"><span>Ticket promedio:</span><span>{fmt(corte.ticket_promedio)}</span></div>
      </div>

      <div className="border-t border-dashed border-black my-1" />

      {/* Control efectivo */}
      {sesion && (
        <div className="mb-1">
          <div className="font-bold">RESUMEN INTENTO DE CIERRE</div>
          <div className="flex justify-between"><span>Saldo apertura:</span><span>{fmt(Number(sesion.fondo_inicial))}</span></div>
          <div className="flex justify-between"><span>Ventas efectivo:</span><span>{fmt(corte.efectivo_entradas)}</span></div>
          <div className="flex justify-between"><span>Gastos:</span><span>-{fmt(corte.total_gastos)}</span></div>
          <div className="flex justify-between font-bold"><span>Efectivo esperado:</span><span>{fmt(corte.efectivo_esperado)}</span></div>
          {corte.efectivo_declarado != null && (
            <>
              <div className="flex justify-between"><span>Efectivo declarado:</span><span>{fmt(corte.efectivo_declarado)}</span></div>
              <div className="flex justify-between font-bold">
                <span>Diferencia:</span>
                <span>{corte.diferencia != null ? fmtPct(corte.diferencia) : '-'}</span>
              </div>
            </>
          )}
        </div>
      )}

      <div className="border-t border-dashed border-black my-1" />

      {/* Por método de pago */}
      <div className="mb-1">
        <div className="font-bold">RESUMEN POR MÉTODO DE PAGO</div>
        {corte.entradas.map(e => (
          <div key={e.metodo_pago} className="flex justify-between">
            <span>{getMetodoLabel(e.metodo_pago)}:</span>
            <span>{fmt(e.total)}</span>
          </div>
        ))}
        <div className="flex justify-between font-bold border-t border-black mt-0.5 pt-0.5">
          <span>Total:</span><span>{fmt(corte.total_entradas)}</span>
        </div>
      </div>

      <div className="border-t border-dashed border-black my-1" />

      {/* Por estudio */}
      {corte.estudios.length > 0 && (
        <div className="mb-1">
          <div className="font-bold">RESUMEN POR CATEGORÍA</div>
          {corte.estudios.map(e => (
            <div key={e.estudio} className="flex justify-between">
              <span>{e.estudio} ×{e.cantidad}</span>
              <span>{fmt(e.total)}</span>
            </div>
          ))}
          <div className="flex justify-between font-bold border-t border-black mt-0.5 pt-0.5">
            <span>Total:</span><span>{fmt(corte.total_entradas)}</span>
          </div>
        </div>
      )}

      {/* Gastos */}
      {corte.gastos.length > 0 && (
        <>
          <div className="border-t border-dashed border-black my-1" />
          <div className="mb-1">
            <div className="font-bold">GASTOS DE CAJA</div>
            {corte.gastos.map((g, i) => (
              <div key={i} className="flex justify-between">
                <span>{g.concepto}:</span>
                <span>{fmt(Number(g.monto))}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold border-t border-black mt-0.5 pt-0.5">
              <span>Total gastos:</span><span>{fmt(corte.total_gastos)}</span>
            </div>
          </div>
        </>
      )}

      <div className="border-t border-dashed border-black my-1" />
      <div className="text-center text-xs">
        {sesion?.hora_cierre
          ? `Sesión cerrada: ${formatDateTime(sesion.hora_cierre)}`
          : 'Sesión abierta'
        }
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function CorteDeCaja({ sucursales, defaultSucursalId, userFullName }: CorteDeCajaProps) {
  const [fecha, setFecha] = useState(() => new Date().toISOString().split('T')[0])
  const [sucursalId, setSucursalId] = useState(defaultSucursalId ?? sucursales[0]?.id ?? '')
  const [corte, setCorte] = useState<CorteData | null>(null)
  const [loading, setLoading] = useState(true)
  const [fondoInput, setFondoInput] = useState('')
  const [efectivoDeclarado, setEfectivoDeclarado] = useState('')
  const [saving, setSaving] = useState(false)

  const fetchCorte = useCallback(async () => {
    if (!sucursalId) return
    setLoading(true)
    try {
      const data = await getCorteDetallado(sucursalId, fecha)
      setCorte(data as CorteData)
      if (data.sesion) {
        setFondoInput(String(data.sesion.fondo_inicial))
        if (data.sesion.efectivo_declarado != null) {
          setEfectivoDeclarado(String(data.sesion.efectivo_declarado))
        }
      }
    } finally {
      setLoading(false)
    }
  }, [sucursalId, fecha])

  useEffect(() => { fetchCorte() }, [fetchCorte])

  async function handleAbrirCaja() {
    const fondo = parseFloat(fondoInput) || 0
    setSaving(true)
    await abrirSesionCaja(sucursalId, fondo)
    setSaving(false)
    fetchCorte()
  }

  async function handleCerrarCaja() {
    if (!corte?.sesion) return
    const declarado = parseFloat(efectivoDeclarado) || 0
    setSaving(true)
    await cerrarSesionCaja(corte.sesion.id, declarado)
    setSaving(false)
    fetchCorte()
  }

  function handlePrint() {
    window.print()
  }

  const isHoy = fecha === new Date().toISOString().split('T')[0]
  const sesionAbierta = corte?.sesion && !corte.sesion.hora_cierre
  const sesionCerrada = corte?.sesion && corte.sesion.hora_cierre

  return (
    <div className="space-y-6">
      {/* Print styles: hide everything else when printing */}
      <style>{`
        #print-report { display: none; }

        @media print {
          @page { size: 80mm auto; margin: 0mm 2mm; }
          body { margin: 0 !important; padding: 0 !important; background: white !important; }
          body * { visibility: hidden !important; }
          #print-report, #print-report * { visibility: visible !important; }
          #print-report {
            display: block !important;
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 76mm !important;
            padding: 3mm 0 3mm 2mm !important;
            background: white !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-gray-500" />
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        {sucursales.length > 1 && (
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-gray-500" />
            <select
              value={sucursalId}
              onChange={(e) => setSucursalId(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            >
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}
        {corte && (
          <button
            onClick={handlePrint}
            className="ml-auto flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Printer className="h-4 w-4" />
            Imprimir
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 border-t-brand-500" />
        </div>
      ) : corte ? (
        <div className="space-y-4">

          {/* ── Sesión card ── */}
          <div className={`rounded-xl border p-5 shadow-sm ${
            sesionCerrada
              ? 'border-gray-200 bg-gray-50'
              : sesionAbierta
                ? 'border-green-200 bg-green-50'
                : 'border-amber-200 bg-amber-50'
          }`}>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                {sesionAbierta ? (
                  <Unlock className="h-5 w-5 text-green-600" />
                ) : (
                  <Lock className="h-5 w-5 text-gray-400" />
                )}
                <span className="font-semibold text-gray-900">
                  {sesionAbierta ? 'Caja Abierta' : sesionCerrada ? 'Caja Cerrada' : 'Sin Sesión'}
                </span>
              </div>

              {corte.sesion && (
                <div className="flex flex-wrap gap-4 text-sm text-gray-600">
                  <span>Apertura: {formatDateTime(corte.sesion.hora_apertura)}</span>
                  <span>Fondo inicial: <strong>{fmt(Number(corte.sesion.fondo_inicial))}</strong></span>
                  {corte.sesion.usuario_apertura_nombre && (
                    <span>Responsable: {corte.sesion.usuario_apertura_nombre}</span>
                  )}
                  {sesionCerrada && (
                    <span>Cierre: {formatDateTime(corte.sesion.hora_cierre)}</span>
                  )}
                </div>
              )}

              {/* Abrir caja (si no hay sesión hoy o si se quiere reabrir) */}
              {isHoy && !sesionAbierta && (
                <div className="flex items-center gap-2 ml-auto">
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-gray-700">Fondo inicial:</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={fondoInput}
                      onChange={e => setFondoInput(e.target.value)}
                      placeholder="0.00"
                      className="w-32 rounded-lg border border-gray-300 px-2 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
                    />
                  </div>
                  <button
                    onClick={handleAbrirCaja}
                    disabled={saving}
                    className="flex items-center gap-2 rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    <Unlock className="h-4 w-4" />
                    {sesionCerrada ? 'Reabrir Caja' : 'Abrir Caja'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ── Estadísticas rápidas ── */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <ClipboardList className="h-4 w-4 text-brand-500" />
                <p className="text-xs text-gray-500">Órdenes</p>
              </div>
              <p className="text-2xl font-bold text-gray-900">{corte.num_ordenes}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="h-4 w-4 text-green-500" />
                <p className="text-xs text-gray-500">Venta Total</p>
              </div>
              <p className="text-2xl font-bold text-green-700">{fmt(corte.total_entradas)}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <Receipt className="h-4 w-4 text-blue-500" />
                <p className="text-xs text-gray-500">Ticket Promedio</p>
              </div>
              <p className="text-2xl font-bold text-blue-700">{fmt(corte.ticket_promedio)}</p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-1">
                <ArrowUpCircle className="h-4 w-4 text-red-500" />
                <p className="text-xs text-gray-500">Total Gastos</p>
              </div>
              <p className="text-2xl font-bold text-red-600">{fmt(corte.total_gastos)}</p>
            </div>
          </div>

          {/* ── Grid de 2 columnas ── */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

            {/* Por método de pago */}
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Resumen por Método de Pago</h3>
              {corte.entradas.length === 0 ? (
                <p className="text-sm text-gray-400">Sin ingresos registrados</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                      <th className="pb-2 font-medium">Método</th>
                      <th className="pb-2 text-center font-medium">Órdenes</th>
                      <th className="pb-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {corte.entradas.map((e) => {
                      const Icon = METODO_ICONS[e.metodo_pago] ?? Banknote
                      return (
                        <tr key={e.metodo_pago} className="border-b border-gray-50">
                          <td className="py-2">
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-gray-400" />
                              <span>{getMetodoLabel(e.metodo_pago)}</span>
                            </div>
                          </td>
                          <td className="py-2 text-center text-gray-600">{e.num_ordenes}</td>
                          <td className="py-2 text-right font-medium text-green-700">{fmt(e.total)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200">
                      <td colSpan={2} className="pt-2 font-bold text-gray-900">Total</td>
                      <td className="pt-2 text-right font-bold text-green-700">{fmt(corte.total_entradas)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            {/* Control de efectivo */}
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Control de Efectivo</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Fondo inicial:</span>
                  <span className="font-medium">{fmt(Number(corte.sesion?.fondo_inicial ?? 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">+ Ventas efectivo:</span>
                  <span className="font-medium text-green-700">+{fmt(corte.efectivo_entradas)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">- Gastos de caja:</span>
                  <span className="font-medium text-red-600">-{fmt(corte.total_gastos)}</span>
                </div>
                <div className="flex justify-between border-t border-dashed border-gray-200 pt-2 font-semibold">
                  <span>Efectivo esperado:</span>
                  <span className="text-blue-700">{fmt(corte.efectivo_esperado)}</span>
                </div>

                {corte.efectivo_declarado != null ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-gray-600">Efectivo declarado:</span>
                      <span className="font-medium">{fmt(corte.efectivo_declarado)}</span>
                    </div>
                    <div className={`flex justify-between rounded-lg px-3 py-2 font-bold ${
                      (corte.diferencia ?? 0) >= 0
                        ? 'bg-green-50 text-green-700'
                        : 'bg-red-50 text-red-700'
                    }`}>
                      <span>Diferencia:</span>
                      <span>{corte.diferencia != null ? fmtPct(corte.diferencia) : '-'}</span>
                    </div>
                  </>
                ) : sesionAbierta && isHoy ? (
                  <div className="pt-2 space-y-2">
                    <label className="block text-xs text-gray-500">Efectivo declarado (conteo físico):</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={efectivoDeclarado}
                        onChange={e => setEfectivoDeclarado(e.target.value)}
                        placeholder="0.00"
                        className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none"
                      />
                      <button
                        onClick={handleCerrarCaja}
                        disabled={saving || !efectivoDeclarado}
                        className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        <Lock className="h-4 w-4" />
                        Cerrar
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="pt-2 text-xs text-gray-400">Abre la sesión para registrar el cierre</p>
                )}
              </div>
            </div>
          </div>

          {/* ── Por estudio ── */}
          {corte.estudios.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Resumen por Estudio</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                    <th className="pb-2 font-medium">Estudio</th>
                    <th className="pb-2 text-center font-medium">Cant.</th>
                    <th className="pb-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {corte.estudios.map((e) => (
                    <tr key={e.estudio} className="border-b border-gray-50">
                      <td className="py-2 text-gray-800">{e.estudio}</td>
                      <td className="py-2 text-center text-gray-600">{e.cantidad}</td>
                      <td className="py-2 text-right font-medium text-gray-900">{fmt(e.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200">
                    <td colSpan={2} className="pt-2 font-bold text-gray-900">Total</td>
                    <td className="pt-2 text-right font-bold text-gray-900">{fmt(corte.total_entradas)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* ── Gastos de caja ── */}
          {corte.gastos.length > 0 && (
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-semibold text-gray-900">Gastos de Caja Chica</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                    <th className="pb-2 font-medium">Concepto</th>
                    <th className="pb-2 font-medium">Registrado por</th>
                    <th className="pb-2 text-right font-medium">Monto</th>
                  </tr>
                </thead>
                <tbody>
                  {corte.gastos.map((g, i) => (
                    <tr key={i} className="border-b border-gray-50">
                      <td className="py-2 text-gray-800">{g.concepto}</td>
                      <td className="py-2 text-gray-500">{g.registrado_por_nombre ?? '-'}</td>
                      <td className="py-2 text-right font-medium text-red-600">{fmt(Number(g.monto))}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-gray-200">
                    <td colSpan={2} className="pt-2 font-bold text-gray-900">Total gastos</td>
                    <td className="pt-2 text-right font-bold text-red-600">{fmt(corte.total_gastos)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {/* Print-only view — hidden on screen via CSS, shown when printing */}
      {corte && <PrintReport corte={corte} userFullName={userFullName} />}
    </div>
  )
}
