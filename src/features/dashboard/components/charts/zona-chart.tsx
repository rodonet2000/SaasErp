import { HorizontalBarChart } from './horizontal-bar-chart'
import type { DoctorConMetricas } from '@/shared/types/database'
import type { ZonaPacientesMetric } from '../../types/dashboard.types'

// Modo legacy: recibe DoctorConMetricas[] y agrupa por zona
interface ZonaChartDoctoresProps {
  doctores: DoctorConMetricas[]
  pacientesPorZona?: never
}

// Modo nuevo: recibe ZonaPacientesMetric[] directamente
interface ZonaChartPacientesProps {
  pacientesPorZona: ZonaPacientesMetric[]
  doctores?: never
}

type ZonaChartProps = ZonaChartDoctoresProps | ZonaChartPacientesProps

export function ZonaChart({ doctores, pacientesPorZona }: ZonaChartProps) {
  let rows: { label: string; value: number }[]

  if (pacientesPorZona) {
    rows = pacientesPorZona.map(z => ({ label: z.zona, value: z.pacientes }))
  } else if (doctores && doctores.length > 0) {
    const zonaMap = new Map<string, number>()
    for (const d of doctores) {
      const zona = d.zona_nombre ?? 'Sin zona'
      zonaMap.set(zona, (zonaMap.get(zona) ?? 0) + 1)
    }
    rows = Array.from(zonaMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({ label, value }))
  } else {
    rows = []
  }

  return <HorizontalBarChart rows={rows} emptyText="Sin datos de zonas" />
}
