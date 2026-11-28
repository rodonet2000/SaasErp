-- Add multi-study JSONB column to citas; estudio_id kept for backward compat
ALTER TABLE citas ADD COLUMN IF NOT EXISTS estudios_json JSONB;
