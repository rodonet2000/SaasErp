const { Pool } = require('pg')
require('dotenv').config({ path: '.env.local' })

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
})

async function run() {
  // 1) Check sucursales
  const { rows: sucs } = await pool.query(
    `SELECT id, nombre, hora_apertura::text, hora_cierre::text, hora_apertura_sab::text, hora_cierre_sab::text
     FROM sucursales WHERE is_active=true AND nombre NOT ILIKE '%almac%' ORDER BY nombre`
  )
  console.log('\n=== SUCURSALES ===')
  sucs.forEach(s => console.log(s.id, s.nombre, s.hora_apertura, '-', s.hora_cierre))

  // 2) For first branch, check citas today
  const suc = sucs[0]
  if (!suc) { console.log('No sucursales!'); return }
  const today = new Date().toISOString().slice(0, 10)
  const { rows: citas } = await pool.query(
    `SELECT c.id, c.fecha::text, c.hora_inicio::text, c.hora_fin::text, c.status
     FROM citas c
     WHERE c.sucursal_id=$1 AND c.fecha=$2 AND c.status!='cancelada'`,
    [suc.id, today]
  )
  console.log(`\n=== CITAS ${suc.nombre} / ${today} ===`)
  console.log(JSON.stringify(citas))

  // 3) Simulate slot generation
  function timeToMin(t) { const [h,m]=t.substring(0,5).split(':').map(Number); return h*60+m }
  function minToTime(m) { return `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}` }

  const apertura = suc.hora_apertura
  const cierre   = suc.hora_cierre
  const duracion = 15
  const start = timeToMin(apertura)
  const end   = timeToMin(cierre)
  const occupied = citas.map(c => ({
    inicio: c.hora_inicio ? timeToMin(c.hora_inicio) : null,
    fin:    c.hora_fin    ? timeToMin(c.hora_fin)    : null,
  })).filter(o => o.inicio !== null && o.fin !== null)

  console.log('\n=== OCCUPIED RANGES ===', JSON.stringify(occupied))

  const slots = []
  for (let t = start; t + duracion <= end; t += 15) {
    const fin = t + duracion
    const blocked = occupied.some(o => t < o.fin && fin > o.inicio)
    if (!blocked) slots.push(minToTime(t))
  }
  console.log(`\n=== SLOTS GENERATED (${slots.length}) ===`, slots.slice(0,10), '...')

  // 4) Check estudios count for the tenant
  const { rows: tenantRows } = await pool.query(
    `SELECT d.tenant_id FROM doctores d JOIN profiles p ON p.doctor_id=d.id WHERE p.role='doctor' LIMIT 1`
  )
  if (tenantRows[0]) {
    const { rows: estCount } = await pool.query(
      `SELECT count(*) FROM estudios WHERE tenant_id=$1 AND is_active=true`,
      [tenantRows[0].tenant_id]
    )
    console.log('\n=== ESTUDIOS COUNT FOR DOCTOR TENANT ===', estCount[0].count)
  }
}

run().catch(e => console.error('ERROR:', e.message)).finally(() => pool.end())
