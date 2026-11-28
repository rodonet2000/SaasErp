/**
 * Database setup — creates the schema on an EMPTY PostgreSQL database.
 *
 * Applies, in order:
 *   1. supabase/schema.sql        — base tables, functions and indexes
 *   2. supabase/migrations/*.sql  — every migration, sorted by filename
 *
 * Each file runs inside its own transaction and is recorded in the
 * `_schema_migrations` table, so re-running the script is safe: already
 * applied files are skipped instead of failing on `CREATE TABLE`.
 *
 * Some migrations (023-026) also seed catalogue rows for a specific clinic.
 * On a blank database those statements match nothing and are harmless no-ops,
 * which is why they are kept: they carry DDL that later migrations depend on.
 *
 * Usage:
 *   node scripts/setup-db.js            apply schema + migrations
 *   node scripts/setup-db.js --dry-run  list what would be applied
 *
 * Afterwards create the first administrator with:
 *   node scripts/create-admin.js
 */
require('dotenv').config({ path: '.env.local' })

const { Pool } = require('pg')
const fs = require('fs')
const path = require('path')

function requireEnv(name) {
  const value = process.env[name]
  if (!value) {
    console.error(`Missing ${name}. Fill it in .env.local (see env.example).`)
    process.exit(1)
  }
  return value
}

const DRY_RUN = process.argv.includes('--dry-run')

const ROOT = path.join(__dirname, '..')
const SCHEMA_FILE = path.join(ROOT, 'supabase', 'schema.sql')
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations')

const pool = new Pool({
  host: requireEnv('DB_HOST'),
  port: Number(process.env.DB_PORT ?? 5432),
  database: requireEnv('DB_NAME'),
  user: requireEnv('DB_USER'),
  password: requireEnv('DB_PASSWORD'),
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
})

function pendingFiles(applied) {
  const files = [{ key: '000_schema.sql', file: SCHEMA_FILE }]
  for (const name of fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    files.push({ key: name, file: path.join(MIGRATIONS_DIR, name) })
  }
  return files.filter((f) => !applied.has(f.key))
}

async function main() {
  const client = await pool.connect()
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS _schema_migrations (
        filename   text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `)

    const { rows } = await client.query('SELECT filename FROM _schema_migrations')
    const applied = new Set(rows.map((r) => r.filename))
    const pending = pendingFiles(applied)

    if (pending.length === 0) {
      console.log(`Database is up to date (${applied.size} files already applied).`)
      return
    }

    console.log(`${applied.size} applied, ${pending.length} pending:`)
    for (const { key } of pending) console.log(`  - ${key}`)

    if (DRY_RUN) {
      console.log('\n--dry-run: nothing was executed.')
      return
    }

    for (const { key, file } of pending) {
      const sql = fs.readFileSync(file, 'utf8')
      process.stdout.write(`Applying ${key} ... `)
      try {
        await client.query('BEGIN')
        await client.query(sql)
        await client.query('INSERT INTO _schema_migrations (filename) VALUES ($1)', [key])
        await client.query('COMMIT')
        console.log('ok')
      } catch (err) {
        await client.query('ROLLBACK')
        console.log('FAILED')
        console.error(`\n${key}: ${err.message}\n`)
        console.error('Nothing from this file was applied. Fix it and run the script again.')
        process.exitCode = 1
        return
      }
    }

    console.log('\nSchema ready. Next: node scripts/create-admin.js')
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err.message)
  process.exit(1)
})
