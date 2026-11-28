-- Migration 022: Nuevos tipos de archivo de estudios y soporte de storage R2
ALTER TABLE estudio_archivos DROP CONSTRAINT IF EXISTS estudio_archivos_tipo_check;
ALTER TABLE estudio_archivos ADD CONSTRAINT estudio_archivos_tipo_check
  CHECK (tipo IN ('pdf_reporte','dicom','imagen','modelo_3d','otro',
                  'url_wetransfer','jpg','pdf','zip_romexis','ondemand','fotos'));

ALTER TABLE estudio_archivos ADD COLUMN IF NOT EXISTS storage_key text;
ALTER TABLE estudio_archivos ADD COLUMN IF NOT EXISTS mime_type text;
