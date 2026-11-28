-- Migration 021: Clasificacion de estudios por categoria para reportes diarios
ALTER TABLE estudios
  ADD COLUMN IF NOT EXISTS categoria text
  CONSTRAINT estudios_categoria_check CHECK (categoria IN ('tomo', 'escaneo', 'guia', 'modelo_3d'));

UPDATE estudios SET categoria = 'tomo' WHERE nombre ILIKE '10 X 10%'
  OR nombre ILIKE 'MAND%FOV 5X5%' OR nombre ILIKE 'MAND%FOV 8X8%'
  OR nombre ILIKE 'SENOS MAXILARES%' OR nombre ILIKE 'TOMOGRAFIA ATM%'
  OR nombre ILIKE 'TOMOGRAFIA COMPLETA%';

UPDATE estudios SET categoria = 'escaneo' WHERE nombre ILIKE 'ESCANEO INTRAORAL%'
  OR nombre ILIKE 'PAQUETE 2%' OR nombre ILIKE 'PAQUETE 3%' OR nombre ILIKE 'PAQUETE 4%';

UPDATE estudios SET categoria = 'guia' WHERE nombre ILIKE 'GUIA QUIRURGICA%';

UPDATE estudios SET categoria = 'modelo_3d' WHERE nombre ILIKE 'IMPRESI%N DE MODELOS 3D%'
  OR nombre ILIKE 'MODELOS IMPRESOS 3D%';
