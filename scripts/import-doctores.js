/**
 * Importación masiva de doctores desde DOCTORES.xlsx
 * Asigna: especialidad "Dentistas generales" + zona "Centro"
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
//   TENANT_ID=<uuid> node scripts/import-doctores.js
const TENANT_ID = requireEnv('TENANT_ID')

const pool = new Pool({
  host:     requireEnv('DB_HOST'),
  port:     Number(process.env.DB_PORT ?? 5432),
  database: requireEnv('DB_NAME'),
  user:     requireEnv('DB_USER'),
  password: requireEnv('DB_PASSWORD'),
  ssl:      process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
})

function uuid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
        (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16))
}

async function main() {
  const client = await pool.connect()
  try {
    // 1. Leer Excel
    const wb   = XLSX.readFile(path.join(__dirname, '..', 'DOCTORES.xlsx'))
    const ws   = wb.Sheets[wb.SheetNames[0]]
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1 }).slice(1) // quitar encabezado
    const doctores = rows.filter(r => r[0] || r[1]) // ignorar filas vacías
    console.log(`📄 Excel leído: ${doctores.length} doctores encontrados`)

    await client.query('BEGIN')

    // 2. Crear o recuperar especialidad "Dentistas generales"
    const espRes = await client.query(`
      INSERT INTO especialidades (tenant_id, nombre)
      VALUES ($1, 'Dentistas generales')
      ON CONFLICT DO NOTHING
      RETURNING id
    `, [TENANT_ID])

    let especialidadId
    if (espRes.rows.length > 0) {
      especialidadId = espRes.rows[0].id
      console.log(`✅ Especialidad creada: Dentistas generales (${especialidadId})`)
    } else {
      const r = await client.query(
        `SELECT id FROM especialidades WHERE tenant_id=$1 AND nombre='Dentistas generales'`,
        [TENANT_ID]
      )
      especialidadId = r.rows[0].id
      console.log(`ℹ️  Especialidad ya existía: Dentistas generales (${especialidadId})`)
    }

    // 3. Crear o recuperar zona "Centro"
    const zonaRes = await client.query(`
      INSERT INTO zonas_geograficas (tenant_id, nombre)
      VALUES ($1, 'Centro')
      ON CONFLICT DO NOTHING
      RETURNING id
    `, [TENANT_ID])

    let zonaId
    if (zonaRes.rows.length > 0) {
      zonaId = zonaRes.rows[0].id
      console.log(`✅ Zona creada: Centro (${zonaId})`)
    } else {
      const r = await client.query(
        `SELECT id FROM zonas_geograficas WHERE tenant_id=$1 AND nombre='Centro'`,
        [TENANT_ID]
      )
      zonaId = r.rows[0].id
      console.log(`ℹ️  Zona ya existía: Centro (${zonaId})`)
    }

    // 4. Insertar doctores en lotes de 100
    const BATCH = 100
    let insertados = 0
    let omitidos   = 0

    for (let i = 0; i < doctores.length; i += BATCH) {
      const lote = doctores.slice(i, i + BATCH)

      const values = []
      const params = []
      let   idx    = 1

      for (const row of lote) {
        const nombres   = (row[0] ?? '').toString().trim()
        const apPat     = (row[1] ?? '').toString().trim()
        const apMat     = (row[2] ?? '').toString().trim()

        if (!nombres) { omitidos++; continue }

        values.push(`($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++})`)
        params.push(
          crypto.randomUUID(),   // id
          TENANT_ID,             // tenant_id
          nombres,               // nombres
          apPat  || null,        // apellido_paterno
          apMat  || null,        // apellido_materno
          especialidadId,        // especialidad_id
        )
      }

      if (values.length === 0) continue

      // Insertar con zona vía UPDATE separado (zona_id no está en el INSERT base)
      await client.query(`
        INSERT INTO doctores (id, tenant_id, nombres, apellido_paterno, apellido_materno, especialidad_id)
        VALUES ${values.join(',')}
        ON CONFLICT DO NOTHING
      `, params)

      insertados += values.length

      if ((i / BATCH) % 5 === 0) {
        process.stdout.write(`  → ${insertados} insertados...\r`)
      }
    }

    // 5. Asignar zona a todos los doctores recién insertados (excepto SIN REFERENCIA)
    const zonaUpd = await client.query(`
      UPDATE doctores
        SET zona_id = $1
      WHERE tenant_id = $2
        AND id != '00000000-0000-0000-0000-000000000000'
        AND zona_id IS NULL
    `, [zonaId, TENANT_ID])

    await client.query('COMMIT')

    console.log(`\n\n✅ IMPORTACIÓN COMPLETA`)
    console.log(`   Doctores insertados : ${insertados}`)
    console.log(`   Filas omitidas      : ${omitidos}`)
    console.log(`   Zona asignada       : ${zonaUpd.rowCount} doctores → Centro`)
    console.log(`   Especialidad        : Dentistas generales`)

    // 6. Verificar
    const total = await client.query(
      `SELECT COUNT(*) FROM doctores WHERE tenant_id=$1 AND id!='00000000-0000-0000-0000-000000000000'`,
      [TENANT_ID]
    )
    console.log(`   Total en BD         : ${total.rows[0].count} doctores`)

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
