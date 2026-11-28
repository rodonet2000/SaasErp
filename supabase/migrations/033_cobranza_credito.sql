-- ============================================================================
-- PRP-012 (Fase 1): Cobranza de crédito — modelo de datos
--
-- Crea el modelo "documento + libro de movimientos" para llevar cobranza de
-- facturas y notas de venta a crédito a empresas/convenios:
--
--   cobranza_documentos    → lo cobrable (factura CFDI o nota de venta)
--   cobranza_abonos        → el dinero que entra (un pago del cliente)
--   cobranza_aplicaciones  → qué abono pagó qué documento (N:M)
--
-- PRINCIPIO RECTOR: el saldo NO se edita, se DERIVA del libro. La columna
-- `cobranza_documentos.saldo` es una caché mantenida exclusivamente por el
-- trigger `cobranza_recalcular_saldo()`, protegida por
-- `CHECK (saldo >= 0 AND saldo <= total)`. Si el trigger tuviera un bug, la
-- base aborta la transacción en vez de guardar dinero mal contado.
--
-- FUERA DE ALCANCE (decisión explícita, 2026-09-03): NO se timbra el
-- Complemento de Pago (CFDI tipo 'P' / REP). Aun así, `parcialidad`,
-- `saldo_anterior` y `saldo_insoluto` se guardan por aplicación — son los
-- campos que exige `Pagos 2.0` del SAT — para que una fase futura pueda
-- timbrar sin re-modelar ni migrar datos.
--
-- Esta migración es IDEMPOTENTE: puede correrse dos veces sin efecto adicional.
--
-- NO SE APLICÓ contra ninguna base de datos real como parte de este trabajo.
-- ============================================================================


-- ============================================================================
-- 1. CONVENIOS → cliente de crédito
-- ============================================================================
-- `convenios` ya existe (id, tenant_id, nombre, descuento_porcentaje,
-- is_active, created_at) y `ordenes.convenio_id` ya la referencia. Se EXTIENDE
-- en vez de crear una entidad `clientes_credito` paralela: tener dos conceptos
-- de "empresa" en la misma base es deuda técnica garantizada.

ALTER TABLE convenios
  ADD COLUMN IF NOT EXISTS rfc               varchar(13),
  ADD COLUMN IF NOT EXISTS razon_social      text,
  ADD COLUMN IF NOT EXISTS es_credito        boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS dias_credito      integer NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS limite_credito    numeric(12,2),
  ADD COLUMN IF NOT EXISTS contacto_nombre   text,
  ADD COLUMN IF NOT EXISTS contacto_email    text,
  ADD COLUMN IF NOT EXISTS contacto_telefono text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'convenios_dias_credito_check'
  ) THEN
    ALTER TABLE convenios
      ADD CONSTRAINT convenios_dias_credito_check CHECK (dias_credito >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'convenios_limite_credito_check'
  ) THEN
    ALTER TABLE convenios
      ADD CONSTRAINT convenios_limite_credito_check
      CHECK (limite_credito IS NULL OR limite_credito >= 0);
  END IF;
END $$;


-- ============================================================================
-- 2. ORDENES → habilitar método de pago 'credito'
-- ============================================================================
-- El CHECK actual (`ordenes_metodo_pago_check`) solo admite
-- efectivo/transferencia/tarjeta_debito/tarjeta_credito.

ALTER TABLE ordenes DROP CONSTRAINT IF EXISTS ordenes_metodo_pago_check;
ALTER TABLE ordenes
  ADD CONSTRAINT ordenes_metodo_pago_check
  CHECK (metodo_pago IS NULL OR metodo_pago IN (
    'efectivo', 'transferencia', 'tarjeta_debito', 'tarjeta_credito', 'credito'
  ));


-- ============================================================================
-- 3. TABLAS DEL MÓDULO DE COBRANZA
-- ============================================================================

-- --------------------------------------------------------------------------
-- 3.1 cobranza_documentos — lo cobrable
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cobranza_documentos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id       uuid REFERENCES sucursales(id),
  convenio_id       uuid NOT NULL REFERENCES convenios(id),
  tipo              text NOT NULL CHECK (tipo IN ('factura', 'nota_venta')),
  invoice_id        uuid REFERENCES invoices(id),
  orden_id          uuid REFERENCES ordenes(id),
  folio             text NOT NULL,
  fecha_emision     date NOT NULL,
  fecha_vencimiento date NOT NULL,
  total             numeric(12,2) NOT NULL CHECK (total > 0),
  saldo             numeric(12,2) NOT NULL,
  estado            text NOT NULL DEFAULT 'pendiente'
                    CHECK (estado IN ('pendiente', 'parcial', 'pagado', 'cancelado')),
  notas             text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),

  -- Un documento nace de una factura CFDI O de una orden, nunca de ambas
  CONSTRAINT cobranza_doc_origen_check CHECK (
    (tipo = 'factura'    AND invoice_id IS NOT NULL AND orden_id   IS NULL) OR
    (tipo = 'nota_venta' AND orden_id   IS NOT NULL AND invoice_id IS NULL)
  ),
  -- Guarda de última línea: si el trigger dejara el saldo fuera de rango,
  -- la transacción entera aborta antes de persistir dinero mal contado
  CONSTRAINT cobranza_doc_saldo_check CHECK (saldo >= 0 AND saldo <= total),
  CONSTRAINT cobranza_doc_vencimiento_check CHECK (fecha_vencimiento >= fecha_emision)
);

-- Índices únicos parciales: impiden el DOBLE COBRO a nivel de base de datos.
-- Una misma factura u orden no puede generar dos documentos de cobranza.
CREATE UNIQUE INDEX IF NOT EXISTS uq_cobranza_doc_invoice
  ON cobranza_documentos(invoice_id) WHERE invoice_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_cobranza_doc_orden
  ON cobranza_documentos(orden_id) WHERE orden_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cobranza_doc_convenio_estado
  ON cobranza_documentos(tenant_id, convenio_id, estado);
CREATE INDEX IF NOT EXISTS idx_cobranza_doc_vencimiento
  ON cobranza_documentos(tenant_id, fecha_vencimiento)
  WHERE estado IN ('pendiente', 'parcial');
CREATE INDEX IF NOT EXISTS idx_cobranza_doc_sucursal
  ON cobranza_documentos(tenant_id, sucursal_id, estado);


-- --------------------------------------------------------------------------
-- 3.2 cobranza_abonos — el dinero que entra
-- --------------------------------------------------------------------------
-- Los abonos NO se borran, se CANCELAN. Un DELETE en cobranza es evidencia
-- destruida (ver sección 6: no se otorga privilegio DELETE sobre esta tabla).

CREATE SEQUENCE IF NOT EXISTS cobranza_abono_folio_seq;

CREATE TABLE IF NOT EXISTS cobranza_abonos (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id         uuid REFERENCES sucursales(id),
  convenio_id         uuid NOT NULL REFERENCES convenios(id),
  folio_abono         text NOT NULL DEFAULT
                        ('ABO-' || LPAD(nextval('cobranza_abono_folio_seq')::text, 6, '0')),
  fecha               date NOT NULL DEFAULT CURRENT_DATE,
  monto               numeric(12,2) NOT NULL CHECK (monto > 0),
  metodo_pago         text NOT NULL CHECK (metodo_pago IN (
                        'efectivo', 'transferencia', 'cheque',
                        'tarjeta_debito', 'tarjeta_credito')),
  referencia          text,
  notas               text,
  registrado_por      uuid REFERENCES profiles(id),
  cancelado_at        timestamptz,
  cancelado_por       uuid REFERENCES profiles(id),
  motivo_cancelacion  text,
  created_at          timestamptz NOT NULL DEFAULT now(),

  -- Cancelar exige las tres cosas o ninguna: fecha, quién y por qué
  CONSTRAINT cobranza_abono_cancel_check CHECK (
    (cancelado_at IS NULL     AND cancelado_por IS NULL     AND motivo_cancelacion IS NULL) OR
    (cancelado_at IS NOT NULL AND cancelado_por IS NOT NULL AND motivo_cancelacion IS NOT NULL)
  ),
  CONSTRAINT cobranza_abono_folio_unico UNIQUE (tenant_id, folio_abono)
);

CREATE INDEX IF NOT EXISTS idx_cobranza_abono_convenio
  ON cobranza_abonos(tenant_id, convenio_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_cobranza_abono_vigentes
  ON cobranza_abonos(tenant_id, fecha DESC) WHERE cancelado_at IS NULL;


-- --------------------------------------------------------------------------
-- 3.3 cobranza_aplicaciones — qué abono pagó qué documento
-- --------------------------------------------------------------------------
-- Esta tabla es la que permite "seleccionar qué facturas pagar": un abono de
-- $50,000 puede aplicarse a tres facturas distintas en una sola operación.

CREATE TABLE IF NOT EXISTS cobranza_aplicaciones (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  abono_id       uuid NOT NULL REFERENCES cobranza_abonos(id) ON DELETE CASCADE,
  documento_id   uuid NOT NULL REFERENCES cobranza_documentos(id),
  monto_aplicado numeric(12,2) NOT NULL CHECK (monto_aplicado > 0),
  -- parcialidad / saldo_anterior / saldo_insoluto: campos que exige el
  -- complemento Pagos 2.0 del SAT. Se guardan aunque hoy no se timbre porque
  -- el estado de cuenta auditable los necesita igual.
  parcialidad    integer NOT NULL CHECK (parcialidad >= 1),
  saldo_anterior numeric(12,2) NOT NULL CHECK (saldo_anterior >= 0),
  saldo_insoluto numeric(12,2) NOT NULL CHECK (saldo_insoluto >= 0),
  created_at     timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT cobranza_aplic_unica UNIQUE (abono_id, documento_id),
  CONSTRAINT cobranza_aplic_coherencia_check
    CHECK (saldo_insoluto = saldo_anterior - monto_aplicado)
);

CREATE INDEX IF NOT EXISTS idx_cobranza_aplic_documento
  ON cobranza_aplicaciones(documento_id);
CREATE INDEX IF NOT EXISTS idx_cobranza_aplic_abono
  ON cobranza_aplicaciones(abono_id);


-- ============================================================================
-- 4. INVARIANTES (triggers)
-- ============================================================================

-- --------------------------------------------------------------------------
-- 4.1 Recálculo del saldo — ÚNICO escritor de cobranza_documentos.saldo
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION cobranza_recalcular_saldo(p_documento_id uuid)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_total  numeric(12,2);
  v_estado text;
  v_pagado numeric(12,2);
  v_saldo  numeric(12,2);
BEGIN
  -- FOR UPDATE serializa dos abonos concurrentes sobre el mismo documento:
  -- sin esto, ambos leerían el mismo saldo previo y el segundo sobrescribiría
  -- al primero, "perdiendo" un pago.
  SELECT total, estado INTO v_total, v_estado
    FROM cobranza_documentos
   WHERE id = p_documento_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Un documento cancelado ya no se recalcula: su saldo queda congelado.
  IF v_estado = 'cancelado' THEN
    RETURN;
  END IF;

  SELECT COALESCE(SUM(ap.monto_aplicado), 0)
    INTO v_pagado
    FROM cobranza_aplicaciones ap
    JOIN cobranza_abonos ab ON ab.id = ap.abono_id
   WHERE ap.documento_id = p_documento_id
     AND ab.cancelado_at IS NULL;   -- los abonos cancelados no cuentan

  v_saldo := v_total - v_pagado;

  UPDATE cobranza_documentos
     SET saldo = v_saldo,
         estado = CASE
                    WHEN v_saldo = 0       THEN 'pagado'
                    WHEN v_saldo < v_total THEN 'parcial'
                    ELSE 'pendiente'
                  END,
         updated_at = now()
   WHERE id = p_documento_id;
  -- Si v_saldo < 0, `cobranza_doc_saldo_check` aborta aquí la transacción.
END $$;


CREATE OR REPLACE FUNCTION trg_cobranza_aplicacion_saldo()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM cobranza_recalcular_saldo(OLD.documento_id);
    RETURN OLD;
  END IF;

  -- Si la aplicación se movió de documento, hay que recalcular ambos
  IF TG_OP = 'UPDATE' AND OLD.documento_id IS DISTINCT FROM NEW.documento_id THEN
    PERFORM cobranza_recalcular_saldo(OLD.documento_id);
  END IF;

  PERFORM cobranza_recalcular_saldo(NEW.documento_id);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_cobranza_aplicacion_saldo ON cobranza_aplicaciones;
CREATE TRIGGER trg_cobranza_aplicacion_saldo
  AFTER INSERT OR UPDATE OR DELETE ON cobranza_aplicaciones
  FOR EACH ROW EXECUTE FUNCTION trg_cobranza_aplicacion_saldo();


-- --------------------------------------------------------------------------
-- 4.2 Cancelar un abono restaura el saldo de todos los documentos que tocó
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trg_cobranza_abono_cancelado()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
BEGIN
  IF OLD.cancelado_at IS DISTINCT FROM NEW.cancelado_at THEN
    FOR r IN
      SELECT documento_id FROM cobranza_aplicaciones WHERE abono_id = NEW.id
    LOOP
      PERFORM cobranza_recalcular_saldo(r.documento_id);
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_cobranza_abono_cancelado ON cobranza_abonos;
CREATE TRIGGER trg_cobranza_abono_cancelado
  AFTER UPDATE OF cancelado_at ON cobranza_abonos
  FOR EACH ROW EXECUTE FUNCTION trg_cobranza_abono_cancelado();


-- --------------------------------------------------------------------------
-- 4.3 Las aplicaciones de un abono no pueden exceder su monto
-- --------------------------------------------------------------------------
-- CONSTRAINT TRIGGER DEFERRABLE INITIALLY DEFERRED: se valida al COMMIT, no
-- fila por fila. Así una operación que reparte un abono entre varias facturas
-- puede pasar por estados intermedios sin falsos positivos, pero es imposible
-- confirmar una transacción donde lo aplicado supere lo recibido.

CREATE OR REPLACE FUNCTION trg_cobranza_validar_monto_abono()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_monto    numeric(12,2);
  v_aplicado numeric(12,2);
BEGIN
  SELECT monto INTO v_monto FROM cobranza_abonos WHERE id = NEW.abono_id;
  IF NOT FOUND THEN
    RETURN NEW;   -- el abono se borró en cascada; nada que validar
  END IF;

  SELECT COALESCE(SUM(monto_aplicado), 0)
    INTO v_aplicado
    FROM cobranza_aplicaciones
   WHERE abono_id = NEW.abono_id;

  IF v_aplicado > v_monto THEN
    RAISE EXCEPTION
      'Las aplicaciones del abono (%) exceden su monto (%)', v_aplicado, v_monto
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_cobranza_validar_monto_abono ON cobranza_aplicaciones;
CREATE CONSTRAINT TRIGGER trg_cobranza_validar_monto_abono
  AFTER INSERT OR UPDATE ON cobranza_aplicaciones
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION trg_cobranza_validar_monto_abono();


-- ============================================================================
-- 5. MIGRACIÓN DE DATOS DESDE cuentas_por_cobrar
-- ============================================================================
-- `cuentas_por_cobrar` es una tabla efectivamente muerta: ninguna línea de la
-- aplicación hace INSERT sobre ella (solo SELECT en metas.ts/gastos.ts y un
-- UPDATE en marcarCobrada). Se migra de todos modos por si existieran filas
-- cargadas a mano.
--
-- Las filas sin `ordenes.convenio_id` NO se migran: `cobranza_documentos`
-- exige convenio y no se va a inventar uno para cuadrar el número. Se reportan
-- con RAISE NOTICE para que quede constancia.

DO $$
DECLARE
  v_migradas  integer := 0;
  v_pagadas   integer := 0;
  v_omitidas  integer := 0;
  r           record;
  v_doc_id    uuid;
  v_abono_id  uuid;
BEGIN
  IF to_regclass('public.cuentas_por_cobrar') IS NULL THEN
    RAISE NOTICE '[PRP-012] cuentas_por_cobrar no existe; nada que migrar.';
    RETURN;
  END IF;

  SELECT COUNT(*) INTO v_omitidas
    FROM cuentas_por_cobrar cpc
    LEFT JOIN ordenes o ON o.id = cpc.orden_id
   WHERE cpc.monto > 0
     AND (o.id IS NULL OR o.convenio_id IS NULL);

  -- DISTINCT ON (orden_id): dos filas legacy pueden apuntar a la MISMA orden.
  -- Sin esto, la segunda iteración chocaría contra `uq_cobranza_doc_orden`
  -- (el índice que impide el doble cobro) y abortaría la migración entera.
  -- Se conserva la más antigua, que es la que originó el adeudo.
  FOR r IN
    SELECT DISTINCT ON (cpc.orden_id)
           cpc.id, cpc.tenant_id, cpc.sucursal_id, cpc.orden_id, cpc.monto,
           cpc.estado, cpc.notas, cpc.created_at,
           o.convenio_id, o.folio_ticket, o.fecha AS orden_fecha,
           COALESCE(cv.dias_credito, 30) AS dias_credito
      FROM cuentas_por_cobrar cpc
      JOIN ordenes   o  ON o.id  = cpc.orden_id
      JOIN convenios cv ON cv.id = o.convenio_id
     WHERE cpc.monto > 0
       AND o.convenio_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM cobranza_documentos d WHERE d.orden_id = cpc.orden_id
       )
     ORDER BY cpc.orden_id, cpc.created_at ASC
  LOOP
    INSERT INTO cobranza_documentos (
      tenant_id, sucursal_id, convenio_id, tipo, orden_id, folio,
      fecha_emision, fecha_vencimiento, total, saldo, estado, notas, created_at
    ) VALUES (
      r.tenant_id,
      r.sucursal_id,
      r.convenio_id,
      'nota_venta',
      r.orden_id,
      COALESCE(NULLIF(r.folio_ticket, ''), 'CPC-' || LEFT(r.id::text, 8)),
      COALESCE(r.orden_fecha::date, r.created_at::date),
      COALESCE(r.orden_fecha::date, r.created_at::date) + r.dias_credito,
      r.monto,
      r.monto,                       -- saldo inicial = total; los abonos lo bajan
      'pendiente',
      r.notas,
      r.created_at
    )
    RETURNING id INTO v_doc_id;

    v_migradas := v_migradas + 1;

    -- Una fila legacy marcada 'cobrado' necesita un abono que RESPALDE su
    -- saldo cero. Poner saldo = 0 sin movimiento en el libro haría que el
    -- trigger la "des-pagara" la próxima vez que algo la tocara.
    IF r.estado = 'cobrado' THEN
      INSERT INTO cobranza_abonos (
        tenant_id, sucursal_id, convenio_id, fecha, monto, metodo_pago, notas
      ) VALUES (
        r.tenant_id, r.sucursal_id, r.convenio_id,
        COALESCE(r.created_at::date, CURRENT_DATE),
        r.monto, 'efectivo',
        'Migración PRP-012: cobro registrado en cuentas_por_cobrar (legacy)'
      )
      RETURNING id INTO v_abono_id;

      INSERT INTO cobranza_aplicaciones (
        tenant_id, abono_id, documento_id, monto_aplicado,
        parcialidad, saldo_anterior, saldo_insoluto
      ) VALUES (
        r.tenant_id, v_abono_id, v_doc_id, r.monto, 1, r.monto, 0
      );
      -- El trigger deja el documento en estado 'pagado' con saldo 0.

      v_pagadas := v_pagadas + 1;

    ELSIF r.estado = 'cancelado' THEN
      UPDATE cobranza_documentos SET estado = 'cancelado' WHERE id = v_doc_id;
    END IF;
  END LOOP;

  RAISE NOTICE '[PRP-012] Documentos migrados: % (de ellos ya pagados: %). Omitidos por falta de convenio: %.',
    v_migradas, v_pagadas, v_omitidas;
END $$;

-- NOTA: `cuentas_por_cobrar` se deja INTACTA y sin uso. Su baja definitiva va
-- en una migración posterior, una vez validado el módulo en producción. Esto
-- hace el rollback trivial: revertir el código y la tabla vieja sigue ahí.


-- ============================================================================
-- 6. RLS — mismo patrón que 030_rls_policies_core_tables.sql
-- ============================================================================
-- Las funciones helper current_tenant_id() / current_app_role() / current_user_id()
-- ya existen (creadas en 030). Aquí solo se usan.

-- ENABLE RLS y CREATE POLICY van juntos, dentro del mismo guard. Habilitar RLS
-- sin policies deja la tabla en el estado "RLS enabled, 0 policies" que
-- una auditoría de seguridad marca como riesgo Alto: inofensivo mientras la app
-- conecte como superusuario (que hace bypass), pero convierte el cutover a
-- `app_user` en una bomba de tiempo — las tablas quedarían inaccesibles.
-- O RLS con policies, o sin RLS: nunca a medias.
--
-- Cuando se aplique 029 (crea app_user) y 030 (crea las funciones helper),
-- volver a correr ESTA migración: es idempotente y activará RLS aquí.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    RAISE NOTICE '[PRP-012] El rol app_user no existe (ver 029); se omiten RLS, policies y grants. Re-ejecutar esta migración después de aplicar 029 y 030.';
    RETURN;
  END IF;

  IF to_regprocedure('public.current_tenant_id()') IS NULL THEN
    RAISE NOTICE '[PRP-012] Falta current_tenant_id() (ver 030); se omiten RLS, policies y grants. Re-ejecutar esta migración después de aplicar 030.';
    RETURN;
  END IF;

  ALTER TABLE cobranza_documentos   ENABLE ROW LEVEL SECURITY;
  ALTER TABLE cobranza_abonos       ENABLE ROW LEVEL SECURITY;
  ALTER TABLE cobranza_aplicaciones ENABLE ROW LEVEL SECURITY;

  -- ---- cobranza_documentos: aislamiento simple por tenant ----
  DROP POLICY IF EXISTS "cobranza_documentos_tenant_isolation" ON cobranza_documentos;
  CREATE POLICY "cobranza_documentos_tenant_isolation" ON cobranza_documentos
    FOR ALL TO app_user
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

  -- ---- cobranza_aplicaciones: aislamiento simple por tenant ----
  DROP POLICY IF EXISTS "cobranza_aplicaciones_tenant_isolation" ON cobranza_aplicaciones;
  CREATE POLICY "cobranza_aplicaciones_tenant_isolation" ON cobranza_aplicaciones
    FOR ALL TO app_user
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

  -- ---- cobranza_abonos: SELECT / INSERT / UPDATE, pero NUNCA DELETE ----
  -- Se declaran tres policies en vez de una FOR ALL: al no existir policy
  -- para DELETE, ninguna regla permisiva lo habilita y Postgres lo rechaza.
  -- Un abono se cancela (cancelado_at + motivo), no se borra.
  DROP POLICY IF EXISTS "cobranza_abonos_tenant_isolation" ON cobranza_abonos;
  DROP POLICY IF EXISTS "cobranza_abonos_select" ON cobranza_abonos;
  DROP POLICY IF EXISTS "cobranza_abonos_insert" ON cobranza_abonos;
  DROP POLICY IF EXISTS "cobranza_abonos_update" ON cobranza_abonos;

  CREATE POLICY "cobranza_abonos_select" ON cobranza_abonos
    FOR SELECT TO app_user
    USING (tenant_id = current_tenant_id());

  CREATE POLICY "cobranza_abonos_insert" ON cobranza_abonos
    FOR INSERT TO app_user
    WITH CHECK (tenant_id = current_tenant_id());

  CREATE POLICY "cobranza_abonos_update" ON cobranza_abonos
    FOR UPDATE TO app_user
    USING (tenant_id = current_tenant_id())
    WITH CHECK (tenant_id = current_tenant_id());

  -- Grants: 029 concede DELETE por ALTER DEFAULT PRIVILEGES sobre toda tabla
  -- nueva. Se revoca explícitamente aquí (defensa en profundidad junto a RLS).
  GRANT SELECT, INSERT, UPDATE, DELETE ON cobranza_documentos   TO app_user;
  GRANT SELECT, INSERT, UPDATE, DELETE ON cobranza_aplicaciones TO app_user;
  GRANT SELECT, INSERT, UPDATE         ON cobranza_abonos       TO app_user;
  REVOKE DELETE                        ON cobranza_abonos     FROM app_user;
  GRANT USAGE, SELECT ON SEQUENCE cobranza_abono_folio_seq TO app_user;
END $$;
