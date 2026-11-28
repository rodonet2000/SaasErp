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
  const sql = `
    CREATE TABLE IF NOT EXISTS tenant_email_config (
      id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id     UUID NOT NULL UNIQUE,
      smtp_host     TEXT NOT NULL DEFAULT 'smtp.gmail.com',
      smtp_port     INTEGER NOT NULL DEFAULT 465,
      smtp_secure   TEXT NOT NULL DEFAULT 'ssl',
      smtp_user     TEXT NOT NULL DEFAULT '',
      smtp_password TEXT NOT NULL DEFAULT '',
      from_email    TEXT NOT NULL DEFAULT '',
      from_name     TEXT NOT NULL DEFAULT '',
      is_active     BOOLEAN NOT NULL DEFAULT false,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `
  await pool.query(sql)
  console.log('OK: tabla tenant_email_config creada (o ya existia)')
  await pool.end()
}

run().catch(e => { console.error('ERROR:', e.message); process.exit(1) })
