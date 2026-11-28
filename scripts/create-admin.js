/**
 * Bootstrap the first tenant, branch and administrator on a blank database.
 *
 * WHY THIS EXISTS
 *
 * Public sign-up is disabled on purpose (src/actions/auth.ts): users are
 * created from Administración > Usuarios. But that screen requires being
 * logged in. On a freshly created database that is a dead end — nobody can
 * ever get in. This script breaks the cycle by creating the minimum needed
 * for the first login, and nothing else.
 *
 * It is NOT a migration. Run it once, on a new installation.
 * It is idempotent: an existing tenant, branch or e-mail is reused, not
 * duplicated.
 *
 * The password is never stored in the repository: it is read from the
 * ADMIN_PASSWORD environment variable and hashed with bcrypt (cost 12, the
 * same as hashPassword() in src/shared/lib/db/auth.ts).
 *
 * Usage (PowerShell):
 *   $env:ADMIN_EMAIL="admin@example.com"; $env:ADMIN_PASSWORD="<strong password>"; node scripts/create-admin.js
 *
 * Usage (bash):
 *   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<strong password>' node scripts/create-admin.js
 *
 * Optional:
 *   TENANT_NAME    company name for the first tenant (default: NEXT_PUBLIC_APP_NAME)
 *   SUCURSAL_NAME  first branch name (default: "Matriz")
 *   ADMIN_NAME     display name (default: "Administrador")
 */
require('dotenv').config({ path: '.env.local' })

const { Pool } = require('pg')
const bcrypt = require('bcryptjs')

function requireEnv(name, hint) {
  const value = process.env[name]
  if (!value) {
    console.error(`Missing ${name}.${hint ? ' ' + hint : ''}`)
    process.exit(1)
  }
  return value
}

const ADMIN_EMAIL = requireEnv('ADMIN_EMAIL', 'Set it to the first administrator e-mail.')
const ADMIN_PASSWORD = requireEnv('ADMIN_PASSWORD', 'Set it to a strong password; it is never written to disk.')
const ADMIN_NAME = process.env.ADMIN_NAME ?? 'Administrador'
const TENANT_NAME = process.env.TENANT_NAME ?? process.env.NEXT_PUBLIC_APP_NAME ?? 'ERP'
const SUCURSAL_NAME = process.env.SUCURSAL_NAME ?? 'Matriz'

if (ADMIN_PASSWORD.length < 12) {
  console.error('ADMIN_PASSWORD must be at least 12 characters.')
  process.exit(1)
}

const pool = new Pool({
  host: requireEnv('DB_HOST'),
  port: Number(process.env.DB_PORT ?? 5432),
  database: requireEnv('DB_NAME'),
  user: requireEnv('DB_USER'),
  password: requireEnv('DB_PASSWORD'),
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
})

async function main() {
  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12)
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    // ---------------------------------------------------------------- tenant
    let { rows } = await client.query('SELECT id FROM tenants ORDER BY created_at LIMIT 1')
    let tenantId = rows[0]?.id
    if (tenantId) {
      console.log(`Tenant already exists: ${tenantId}`)
    } else {
      ;({ rows } = await client.query(
        'INSERT INTO tenants (nombre, is_active) VALUES ($1, true) RETURNING id',
        [TENANT_NAME]
      ))
      tenantId = rows[0].id
      console.log(`Tenant created: ${TENANT_NAME} (${tenantId})`)
    }

    // -------------------------------------------------------------- sucursal
    // hora_apertura, hora_cierre, es_almacen_central and tipo are NOT NULL.
    ;({ rows } = await client.query(
      'SELECT id FROM sucursales WHERE tenant_id = $1 ORDER BY created_at LIMIT 1',
      [tenantId]
    ))
    let sucursalId = rows[0]?.id
    if (sucursalId) {
      console.log(`Branch already exists: ${sucursalId}`)
    } else {
      ;({ rows } = await client.query(
        `INSERT INTO sucursales
           (tenant_id, nombre, is_active, hora_apertura, hora_cierre, es_almacen_central, tipo)
         VALUES ($1, $2, true, '08:00', '20:00', true, 'sucursal')
         RETURNING id`,
        [tenantId, SUCURSAL_NAME]
      ))
      sucursalId = rows[0].id
      console.log(`Branch created: ${SUCURSAL_NAME} (${sucursalId})`)
    }

    // -------------------------------------------------------- user + profile
    // Login joins users with profiles by id: both rows share the primary key.
    ;({ rows } = await client.query('SELECT id FROM users WHERE email = $1', [ADMIN_EMAIL]))
    if (rows[0]) {
      console.log(`User ${ADMIN_EMAIL} already exists; left untouched.`)
    } else {
      ;({ rows } = await client.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id',
        [ADMIN_EMAIL, passwordHash]
      ))
      const userId = rows[0].id
      await client.query(
        `INSERT INTO profiles (id, tenant_id, sucursal_id, full_name, role, is_active)
         VALUES ($1, $2, $3, $4, 'direccion', true)`,
        [userId, tenantId, sucursalId, ADMIN_NAME]
      )
      console.log(`Administrator created: ${ADMIN_EMAIL} (${userId})`)
    }

    await client.query('COMMIT')
    console.log(`\nDone. Sign in at /login as ${ADMIN_EMAIL}.`)
    console.log(`Tenant id (needed by the import scripts): ${tenantId}`)
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
