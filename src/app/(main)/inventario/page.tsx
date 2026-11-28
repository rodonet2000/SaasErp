import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { InventarioTabs } from '@/features/inventario/components/inventario-tabs'
import type { Insumo, Proveedor, OrdenCompra, InventarioExistencia, Sucursal } from '@/shared/types/database'

export default async function InventarioPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  if (!['direccion', 'administracion'].includes(session.role)) {
    redirect('/dashboard')
  }

  // Auto-create tables on first access (idempotent)
  await pool.query(`
    ALTER TABLE sucursales ADD COLUMN IF NOT EXISTS es_almacen_central BOOLEAN NOT NULL DEFAULT FALSE;

    CREATE TABLE IF NOT EXISTS insumos (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL, descripcion TEXT,
      unidad_medida TEXT NOT NULL DEFAULT 'pieza',
      cantidad_minima NUMERIC(10,3) NOT NULL DEFAULT 0,
      costo_promedio NUMERIC(10,2) NOT NULL DEFAULT 0,
      categoria TEXT, codigo TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS inventario_existencias (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      insumo_id UUID NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
      sucursal_id UUID NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
      cantidad NUMERIC(10,3) NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE (insumo_id, sucursal_id)
    );
    CREATE TABLE IF NOT EXISTS inventario_movimientos (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      insumo_id UUID NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
      sucursal_id UUID NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('entrada','salida')),
      concepto TEXT NOT NULL,
      cantidad NUMERIC(10,3) NOT NULL CHECK (cantidad > 0),
      costo_unitario NUMERIC(10,2), costo_total NUMERIC(10,2),
      referencia_id UUID, referencia_tipo TEXT, notas TEXT,
      registrado_por UUID REFERENCES profiles(id),
      fecha DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS proveedores (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL, contacto TEXT, telefono TEXT,
      email TEXT, rfc TEXT, notas TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ordenes_compra (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      proveedor_id UUID NOT NULL REFERENCES proveedores(id),
      sucursal_id UUID NOT NULL REFERENCES sucursales(id),
      folio TEXT NOT NULL,
      fecha_emision DATE NOT NULL DEFAULT CURRENT_DATE,
      fecha_esperada DATE,
      estado TEXT NOT NULL DEFAULT 'borrador'
        CHECK (estado IN ('borrador','aprobada','recibida_parcial','recibida','cancelada')),
      total NUMERIC(10,2) NOT NULL DEFAULT 0, notas TEXT,
      creado_por UUID REFERENCES profiles(id),
      created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS ordenes_compra_items (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      orden_compra_id UUID NOT NULL REFERENCES ordenes_compra(id) ON DELETE CASCADE,
      tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      insumo_id UUID NOT NULL REFERENCES insumos(id),
      cantidad_pedida NUMERIC(10,3) NOT NULL,
      cantidad_recibida NUMERIC(10,3) NOT NULL DEFAULT 0,
      precio_unitario NUMERIC(10,2) NOT NULL DEFAULT 0,
      importe NUMERIC(10,2) NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_insumos_tenant ON insumos(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_existencias_tenant ON inventario_existencias(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_movimientos_tenant ON inventario_movimientos(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON inventario_movimientos(fecha DESC);
    CREATE INDEX IF NOT EXISTS idx_proveedores_tenant ON proveedores(tenant_id);
    CREATE INDEX IF NOT EXISTS idx_ordenes_compra_tenant ON ordenes_compra(tenant_id);
  `)

  const [insumosR, proveedoresR, ordenesR, existenciasR, sucursalesR] = await Promise.all([
    pool.query<Insumo>(
      'SELECT * FROM insumos WHERE tenant_id = $1 ORDER BY nombre',
      [session.tenantId]
    ),
    pool.query<Proveedor>(
      'SELECT * FROM proveedores WHERE tenant_id = $1 ORDER BY nombre',
      [session.tenantId]
    ),
    pool.query<OrdenCompra>(
      `SELECT oc.*, pr.nombre AS proveedor_nombre, s.nombre AS sucursal_nombre
       FROM ordenes_compra oc
       JOIN proveedores pr ON pr.id = oc.proveedor_id
       JOIN sucursales  s  ON s.id  = oc.sucursal_id
       WHERE oc.tenant_id = $1 ORDER BY oc.created_at DESC`,
      [session.tenantId]
    ),
    pool.query<InventarioExistencia>(
      `SELECT ie.*, i.nombre AS insumo_nombre, i.unidad_medida AS insumo_unidad,
              i.cantidad_minima AS insumo_minimo, s.nombre AS sucursal_nombre
       FROM inventario_existencias ie
       JOIN insumos i    ON i.id = ie.insumo_id
       JOIN sucursales s ON s.id = ie.sucursal_id
       WHERE ie.tenant_id = $1
       ORDER BY s.nombre, i.nombre`,
      [session.tenantId]
    ),
    pool.query<Sucursal>(
      'SELECT * FROM sucursales WHERE tenant_id = $1 AND is_active = true ORDER BY nombre',
      [session.tenantId]
    ),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Inventario de Insumos</h1>
        <p className="mt-1 text-sm text-gray-500">
          Control de existencias, movimientos, compras y kardex por almacén
        </p>
      </div>

      <InventarioTabs
        insumos={insumosR.rows}
        proveedores={proveedoresR.rows}
        ordenes={ordenesR.rows}
        existencias={existenciasR.rows}
        sucursales={sucursalesR.rows}
      />
    </div>
  )
}
