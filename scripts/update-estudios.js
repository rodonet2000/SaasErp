/**
 * Actualiza el catálogo de estudios desde CAT_MAEART_SAT_M.xlsx
 * - Estudios CON precio: actualiza precio, clave SAT y clave unidad
 * - Estudios SIN precio: los elimina de la DB
 * Matching por nombre (UPPER TRIM)
 */
const XLSX = require('xlsx')
const { Pool } = require('pg')
require('dotenv').config({ path: '.env.local' })

const pool = new Pool({
  host:     process.env.POSTGRES_HOST     || 'localhost',
  port:     parseInt(process.env.POSTGRES_PORT || '5433'),
  database: process.env.POSTGRES_DATABASE || 'postgres',
  user:     process.env.POSTGRES_USER     || 'supabase_admin',
  password: process.env.POSTGRES_PASSWORD,
  ssl:      false,
})

async function main() {
  // 1. Leer Excel
  const wb   = XLSX.readFile('CAT_MAEART_SAT_M.xlsx')
  const ws   = wb.Sheets[wb.SheetNames[0]]
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1 }).slice(1) // skip header

  const conPrecio  = []
  const sinPrecio  = []

  for (const r of rows) {
    const nombre    = (r[1] || '').toString().trim()
    const claveSat  = (r[2] || '').toString().trim()
    const unidad    = (r[3] || '').toString().trim()
    const precio    = r[4]
    if (!nombre) continue

    if (precio != null && precio !== '' && Number(precio) > 0) {
      conPrecio.push({ nombre, claveSat, unidad, precio: Number(precio) })
    } else {
      sinPrecio.push({ nombre })
    }
  }

  console.log(`Excel: ${rows.length} filas | Con precio: ${conPrecio.length} | Sin precio: ${sinPrecio.length}`)

  const client = await pool.connect()
  try {
    // 2. Cargar todos los estudios actuales
    const { rows: dbRows } = await client.query(
      `SELECT id, nombre FROM estudios ORDER BY nombre`
    )
    console.log(`DB: ${dbRows.length} estudios actuales`)

    // Índice por nombre normalizado
    const dbMap = new Map()
    for (const row of dbRows) {
      dbMap.set(row.nombre.trim().toUpperCase(), row.id)
    }

    // 3. Actualizar estudios con precio
    let actualizados = 0
    let noEncontrados = 0
    for (const e of conPrecio) {
      const key = e.nombre.toUpperCase()
      const id  = dbMap.get(key)
      if (!id) {
        console.log(`  [NO ENCONTRADO] ${e.nombre}`)
        noEncontrados++
        continue
      }
      await client.query(
        `UPDATE estudios
         SET precio = $1, clave_sat = $2, clave_unidad_sat = $3, updated_at = NOW()
         WHERE id = $4`,
        [e.precio, e.claveSat || null, e.unidad || null, id]
      )
      actualizados++
    }

    // 4. Eliminar estudios sin precio que existen en DB
    let eliminados = 0
    let noExistenEnDB = 0
    for (const e of sinPrecio) {
      const key = e.nombre.toUpperCase()
      const id  = dbMap.get(key)
      if (!id) {
        noExistenEnDB++
        continue
      }
      // Verificar si tiene órdenes activas antes de eliminar
      const { rows: refs } = await client.query(
        `SELECT COUNT(*) AS cnt FROM orden_items WHERE estudio_id = $1`,
        [id]
      )
      if (parseInt(refs[0].cnt) > 0) {
        console.log(`  [TIENE ORDENES - OMITIDO] ${e.nombre}`)
        continue
      }
      await client.query(`DELETE FROM estudios WHERE id = $1`, [id])
      console.log(`  [ELIMINADO] ${e.nombre}`)
      eliminados++
    }

    console.log('\n=== RESULTADO ===')
    console.log(`Actualizados:     ${actualizados}`)
    console.log(`No encontrados:   ${noEncontrados}`)
    console.log(`Eliminados:       ${eliminados}`)
    console.log(`No en DB:         ${noExistenEnDB}`)
    console.log('Completado.')
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch(err => {
  console.error('Error:', err.message)
  process.exit(1)
})
