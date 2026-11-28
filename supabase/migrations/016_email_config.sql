-- Configuración SMTP por tenant
CREATE TABLE IF NOT EXISTS tenant_email_config (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL UNIQUE,
  smtp_host     TEXT NOT NULL DEFAULT 'smtp.gmail.com',
  smtp_port     INTEGER NOT NULL DEFAULT 465,
  smtp_secure   TEXT NOT NULL DEFAULT 'ssl',   -- 'ssl' | 'tls' | 'none'
  smtp_user     TEXT NOT NULL DEFAULT '',
  smtp_password TEXT NOT NULL DEFAULT '',
  from_email    TEXT NOT NULL DEFAULT '',
  from_name     TEXT NOT NULL DEFAULT '',
  is_active     BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS: solo el backend (service role) accede — la app usa pool con la string de conexión directa
ALTER TABLE tenant_email_config ENABLE ROW LEVEL SECURITY;
