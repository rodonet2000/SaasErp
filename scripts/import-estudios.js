/**
 * Importación de estudios desde MAEART.xlsx
 * nombre + descripcion = NOMART
 * clave_sat            = CODIGO SAT
 * clave_unidad_sat     = UNIDAD
 * iva_tasa             = 0.16  (IVA 16%)
 * objeto_imp           = '02'  (Sí objeto de impuesto)
 */
require('dotenv').config({ path: '.env.local' })

const { Pool } = require('pg')
const XLSX     = require('xlsx')
const path     = require('path')
const crypto   = require('crypto')

// Connection comes from .env.local only. Never hardcode host/password here:
// a committed credential would point this tool at somebody else's database.
function requireEnv(name) {
  const value = process.env[name]
  if (!value) {
    console.error(`Missing ${name}. Fill it in .env.local (see env.example).`)
    process.exit(1)
  }
  return value
}

// UUID of the tenant to load data into. Read it from the database after
// running `node scripts/setup-db.js --bootstrap`, then export it:
//   TENANT_ID=<uuid> node scripts/import-estudios.js
const TENANT_ID = requireEnv('TENANT_ID')

const pool = new Pool({
  host:     requireEnv('DB_HOST'),
  port:     Number(process.env.DB_PORT ?? 5432),
  database: requireEnv('DB_NAME'),
  user:     requireEnv('DB_USER'),
  password: requireEnv('DB_PASSWORD'),
  ssl:      process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
})

async function main() {
  // 1. Leer Excel
  const wb   = XLSX.readFile(path.join(__dirname, '..', 'MAEART.xlsx'))
  const ws   = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 }).slice(1) // sin encabezado
  const filas = rows.filter(r => r[1]) // requiere NOMART
  console.log(`📄 Excel leído: ${filas.length} estudios encontrados`)

  // Preview de primeros 3
  filas.slice(0, 3).forEach((r, i) =>
    console.log(`   [${i+1}] NOMART="${r[1]}" | SAT=${r[2]} | UNIDAD=${r[3]}`)
  )

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    // 2. Insertar en lotes de 50
    const BATCH    = 50
    let insertados = 0
    let omitidos   = 0

    for (let i = 0; i < filas.length; i += BATCH) {
      const lote   = filas.slice(i, i + BATCH)
      const values = []
      const params = []
      let   idx    = 1

      for (const row of lote) {
        const nomart  = (row[1] ?? '').toString().trim()
        const codSat  = (row[2] ?? '').toString().trim()
        const unidad  = (row[3] ?? '').toString().trim()

        if (!nomart) { omitidos++; continue }

        values.push(
          `($${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++},$${idx++})`
        )
        params.push(
          crypto.randomUUID(), // id
          TENANT_ID,           // tenant_id
          nomart,              // nombre
          nomart,              // descripcion (mismo valor)
          codSat || null,      // clave_sat
          unidad || null,      // clave_unidad_sat
          0.16,                // iva_tasa  (IVA 16%)
        )
      }

      if (values.length === 0) continue

      await client.query(`
        INSERT INTO estudios
          (id, tenant_id, nombre, descripcion, clave_sat, clave_unidad_sat, iva_tasa)
        VALUES ${values.join(',')}
        ON CONFLICT DO NOTHING
      `, params)

      insertados += values.length
      process.stdout.write(`  → ${insertados} insertados...\r`)
    }

    // objeto_imp ya tiene DEFAULT '02' en la BD,
    // pero lo confirmamos con UPDATE para los recién insertados
    await client.query(`
      UPDATE estudios SET objeto_imp = '02'
      WHERE tenant_id = $1 AND objeto_imp IS NULL
    `, [TENANT_ID])

    await client.query('COMMIT')

    console.log(`\n\n✅ IMPORTACIÓN COMPLETA`)
    console.log(`   Estudios insertados : ${insertados}`)
    console.log(`   Filas omitidas      : ${omitidos}`)
    console.log(`   IVA                 : 16% (0.16)`)
    console.log(`   Objeto de impuesto  : 02 (Sí objeto de impuesto)`)

    // Verificar
    const res = await client.query(
      `SELECT COUNT(*) FROM estudios WHERE tenant_id = $1`,
      [TENANT_ID]
    )
    console.log(`   Total en BD         : ${res.rows[0].count} estudios`)

  } catch (err) {
    await client.query('ROLLBACK')
    console.error('\n❌ Error — ROLLBACK ejecutado:', err.message)
    process.exit(1)
  } finally {
    client.release()
    await pool.end()
  }
}

main()
