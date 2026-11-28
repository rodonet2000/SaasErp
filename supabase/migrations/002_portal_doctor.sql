-- ============================================================================
-- PORTAL DEL DOCTOR — Membresía
-- Migración 002: Extiende el esquema base para el portal de doctores externos
-- ============================================================================

-- ============================================================================
-- 1. EXTENDER TABLA PROFILES — Agregar rol doctor + FK a doctores
-- ============================================================================

-- Ampliar el CHECK de roles para incluir 'doctor'
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('direccion', 'asesor', 'recepcion', 'doctor'));

-- Agregar FK a la tabla doctores (solo para perfil con role='doctor')
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS doctor_id uuid REFERENCES doctores(id);

-- ============================================================================
-- 2. TABLA: doctor_membresias — Membresía activa por doctor
-- ============================================================================
CREATE TABLE doctor_membresias (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  doctor_id  uuid NOT NULL REFERENCES doctores(id) ON DELETE CASCADE,
  tier       text NOT NULL DEFAULT 'esencial'
               CHECK (tier IN ('esencial', 'oro', 'platino')),
  status     text NOT NULL DEFAULT 'activa'
               CHECK (status IN ('activa', 'suspendida', 'cancelada', 'vencida')),
  fecha_inicio date NOT NULL DEFAULT CURRENT_DATE,
  fecha_vence  date,
  notas        text,
  created_by   uuid REFERENCES profiles(id),
  created_at   timestamptz DEFAULT now(),
  updated_at   timestamptz DEFAULT now(),
  UNIQUE(doctor_id)   -- Un doctor solo puede tener una membresía activa
);

CREATE INDEX idx_membresias_doctor ON doctor_membresias(doctor_id);
CREATE INDEX idx_membresias_tenant_status ON doctor_membresias(tenant_id, status);

-- ============================================================================
-- 3. TABLA: horarios_disponibles — Slots de tiempo por sucursal
-- Gestionados por el personal de la clínica (admin/recepción)
-- ============================================================================
CREATE TABLE horarios_disponibles (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id  uuid NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  fecha        date NOT NULL,
  hora_inicio  time NOT NULL,
  hora_fin     time NOT NULL,
  capacidad    int  NOT NULL DEFAULT 1,
  ocupados     int  NOT NULL DEFAULT 0,
  is_blocked   boolean DEFAULT false,
  created_at   timestamptz DEFAULT now(),
  CONSTRAINT chk_capacidad CHECK (ocupados <= capacidad)
);

CREATE INDEX idx_horarios_sucursal_fecha ON horarios_disponibles(sucursal_id, fecha);
CREATE INDEX idx_horarios_tenant ON horarios_disponibles(tenant_id);

-- ============================================================================
-- 4. TABLA: citas — Citas agendadas por doctores desde el portal
-- ============================================================================
CREATE TABLE citas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  doctor_id        uuid NOT NULL REFERENCES doctores(id),
  sucursal_id      uuid NOT NULL REFERENCES sucursales(id),
  horario_id       uuid REFERENCES horarios_disponibles(id),
  -- Datos del paciente (se copia al agendar; puede existir en tabla pacientes o ser nuevo)
  paciente_nombre  text NOT NULL,
  paciente_telefono text,
  paciente_fecha_nacimiento date,
  tipo_estudio     text NOT NULL,  -- CBCT, Panorámica, iTero, Modelo 3D
  notas_clinicas   text,
  -- Estado y control
  status           text NOT NULL DEFAULT 'agendada'
                     CHECK (status IN ('agendada', 'confirmada', 'atendida', 'cancelada', 'reagendada')),
  fecha_hora       timestamptz NOT NULL,
  cancelacion_motivo text,
  cancelado_por    text,   -- 'doctor' | 'clinica'
  -- Vinculación con orden (se llena cuando la clínica registra la orden en recepción)
  orden_id         uuid REFERENCES ordenes(id),
  created_at       timestamptz DEFAULT now(),
  updated_at       timestamptz DEFAULT now()
);

CREATE INDEX idx_citas_doctor ON citas(doctor_id);
CREATE INDEX idx_citas_sucursal_fecha ON citas(sucursal_id, fecha_hora);
CREATE INDEX idx_citas_tenant ON citas(tenant_id);

-- ============================================================================
-- 5. TABLA: estudio_archivos — Archivos/links de estudios para descarga
-- Vinculados a ordenes; subidos por la clínica cuando el estudio está listo
-- ============================================================================
CREATE TABLE estudio_archivos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  orden_id     uuid NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  tipo         text NOT NULL CHECK (tipo IN ('pdf_reporte', 'dicom', 'imagen', 'modelo_3d', 'otro')),
  nombre       text NOT NULL,
  url          text NOT NULL,   -- URL firmada de Supabase Storage o CDN
  size_kb      int,
  uploaded_by  uuid REFERENCES profiles(id),
  created_at   timestamptz DEFAULT now()
);

CREATE INDEX idx_archivos_orden ON estudio_archivos(orden_id);

-- ============================================================================
-- 6. TABLA: casos_clinicos — Biblioteca del Dr. Raul (solo Platino)
-- ============================================================================
CREATE TABLE casos_clinicos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  titulo          text NOT NULL,
  descripcion     text,
  tipo_estudio    text,           -- CBCT, Ortodoncia, Guía quirúrgica, etc.
  contenido       text,           -- Markdown/HTML del caso
  imagen_portada  text,           -- URL de imagen
  archivos_urls   text[],         -- Array de URLs de archivos adicionales
  tags            text[],
  is_published    boolean DEFAULT false,
  publicado_en    timestamptz,
  created_by      uuid REFERENCES profiles(id),
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE INDEX idx_casos_clinicos_tenant ON casos_clinicos(tenant_id, is_published);

-- ============================================================================
-- 7. FUNCIÓN AUXILIAR — Obtener doctor_id del usuario autenticado
-- ============================================================================
CREATE OR REPLACE FUNCTION get_doctor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT doctor_id FROM profiles
  WHERE id = auth.uid() AND role = 'doctor' AND is_active = true
  LIMIT 1;
$$;

-- ============================================================================
-- 8. FUNCIÓN AUXILIAR — Obtener tier de membresía del doctor autenticado
-- ============================================================================
CREATE OR REPLACE FUNCTION get_doctor_tier()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT dm.tier
  FROM doctor_membresias dm
  JOIN profiles p ON p.doctor_id = dm.doctor_id
  WHERE p.id = auth.uid()
    AND p.role = 'doctor'
    AND dm.status = 'activa'
    AND (dm.fecha_vence IS NULL OR dm.fecha_vence >= CURRENT_DATE)
  LIMIT 1;
$$;

-- ============================================================================
-- 9. TRIGGER — Incrementar ocupados al crear cita
-- ============================================================================
CREATE OR REPLACE FUNCTION increment_horario_ocupados()
RETURNS trigger AS $$
BEGIN
  IF NEW.horario_id IS NOT NULL AND NEW.status = 'agendada' THEN
    UPDATE horarios_disponibles
    SET ocupados = ocupados + 1
    WHERE id = NEW.horario_id AND ocupados < capacidad;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Horario no disponible o sin capacidad';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION decrement_horario_ocupados()
RETURNS trigger AS $$
BEGIN
  IF OLD.horario_id IS NOT NULL AND OLD.status IN ('agendada', 'confirmada')
     AND NEW.status IN ('cancelada', 'reagendada') THEN
    UPDATE horarios_disponibles
    SET ocupados = GREATEST(0, ocupados - 1)
    WHERE id = OLD.horario_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_cita_insert
  BEFORE INSERT ON citas
  FOR EACH ROW EXECUTE FUNCTION increment_horario_ocupados();

CREATE TRIGGER trg_cita_cancel
  BEFORE UPDATE ON citas
  FOR EACH ROW EXECUTE FUNCTION decrement_horario_ocupados();

-- ============================================================================
-- 10. RLS — Row Level Security para las nuevas tablas
-- ============================================================================

-- Membresías: admin puede todo; doctor solo ve la suya
ALTER TABLE doctor_membresias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Membresias: personal de la clinica puede gestionar"
  ON doctor_membresias FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.tenant_id = doctor_membresias.tenant_id
        AND p.role IN ('direccion', 'recepcion')
        AND p.is_active = true
    )
  );

CREATE POLICY "Membresias: doctor ve la suya"
  ON doctor_membresias FOR SELECT
  USING (doctor_id = get_doctor_id());

-- Horarios: personal de la clinica puede gestionar; doctores pueden leer
ALTER TABLE horarios_disponibles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Horarios: personal de la clinica gestiona"
  ON horarios_disponibles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.tenant_id = horarios_disponibles.tenant_id
        AND p.role IN ('direccion', 'recepcion')
        AND p.is_active = true
    )
  );

CREATE POLICY "Horarios: doctores activos leen"
  ON horarios_disponibles FOR SELECT
  USING (
    get_doctor_id() IS NOT NULL
    AND NOT is_blocked
    AND ocupados < capacidad
  );

-- Citas: doctor solo ve las suyas; personal de la clinica ve todas de su tenant
ALTER TABLE citas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Citas: doctor ve y gestiona las suyas"
  ON citas FOR ALL
  USING (doctor_id = get_doctor_id());

CREATE POLICY "Citas: personal de la clinica gestiona las de su tenant"
  ON citas FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.tenant_id = citas.tenant_id
        AND p.role IN ('direccion', 'recepcion', 'asesor')
        AND p.is_active = true
    )
  );

-- Estudio archivos: doctor ve los de sus órdenes; personal de la clinica sube y gestiona
ALTER TABLE estudio_archivos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Archivos: doctor ve los de sus ordenes"
  ON estudio_archivos FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM ordenes o
      WHERE o.id = estudio_archivos.orden_id
        AND o.doctor_id = get_doctor_id()
    )
  );

CREATE POLICY "Archivos: personal de la clinica gestiona"
  ON estudio_archivos FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.tenant_id = estudio_archivos.tenant_id
        AND p.role IN ('direccion', 'recepcion')
        AND p.is_active = true
    )
  );

-- Casos clínicos: solo Platino puede leer; personal de la clinica crea
ALTER TABLE casos_clinicos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Casos: personal de la clinica gestiona"
  ON casos_clinicos FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid()
        AND p.tenant_id = casos_clinicos.tenant_id
        AND p.role IN ('direccion')
        AND p.is_active = true
    )
  );

CREATE POLICY "Casos: doctores Platino leen publicados"
  ON casos_clinicos FOR SELECT
  USING (
    is_published = true
    AND get_doctor_tier() = 'platino'
  );

-- ============================================================================
-- 11. POLÍTICAS ADICIONALES: ordenes y pacientes para doctores
-- Los doctores pueden leer sus propias órdenes y los pacientes vinculados
-- ============================================================================

-- Política adicional en ordenes para rol doctor
DROP POLICY IF EXISTS "Ordenes: doctor ve las suyas" ON ordenes;
CREATE POLICY "Ordenes: doctor ve las suyas"
  ON ordenes FOR SELECT
  USING (doctor_id = get_doctor_id());

-- Política adicional en pacientes para rol doctor
-- (ya existe RLS en pacientes — agregar para doctores)
DROP POLICY IF EXISTS "Pacientes: doctor ve los suyos" ON pacientes;
CREATE POLICY "Pacientes: doctor ve los suyos"
  ON pacientes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM ordenes o
      WHERE o.paciente_id = pacientes.id
        AND o.doctor_id = get_doctor_id()
    )
  );

-- Política en ordenes para que el doctor pueda ver orden_items de sus ordenes
DROP POLICY IF EXISTS "OrdenItems: doctor ve los suyos" ON orden_items;
CREATE POLICY "OrdenItems: doctor ve los suyos"
  ON orden_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM ordenes o
      WHERE o.id = orden_items.orden_id
        AND o.doctor_id = get_doctor_id()
    )
  );
