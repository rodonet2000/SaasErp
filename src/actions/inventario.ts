'use server'

import { redirect } from 'next/navigation'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import type {
  Insumo, Proveedor, OrdenCompra, OrdenCompraItem,
  InventarioExistencia, InventarioMovimiento,
} from '@/shared/types/database'

// ── Auth helper ────────────────────────────────────────────────────────────

async function requireInventario() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (!['direccion', 'administracion'].includes(session.role)) {
    return { error: 'Sin permisos para el módulo de inventario' }
  }
  return { session }
}

// ── Siguiente número de orden de compra ───────────────────────────────────

async function nextFolioOC(tenantId: string): Promise<string> {
  const { rows } = await pool.query(
    `SELECT COUNT(*) AS total FROM ordenes_compra WHERE tenant_id = $1`,
    [tenantId]
  )
  const n = parseInt(rows[0].total) + 1
  return `OC-${String(n).padStart(4, '0')}`
}

// ════════════════════════════════════════════════════════════════════════════
// INSUMOS
// ════════════════════════════════════════════════════════════════════════════

export async function getInsumos() {
  const auth = await requireInventario()
  if ('error' in auth) return []
  const { rows } = await pool.query<Insumo>(
    `SELECT * FROM insumos WHERE tenant_id = $1 ORDER BY nombre`,
    [auth.session.tenantId]
  )
  return rows
}

export async function createInsumo(data: {
  nombre: string; descripcion?: string; unidad_medida: string
  cantidad_minima: number; costo_promedio: number; categoria?: string; codigo?: string
}) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  if (!data.nombre?.trim()) return { error: 'El nombre es requerido' }
  if (!data.unidad_medida) return { error: 'La unidad de medida es requerida' }

  await pool.query(
    `INSERT INTO insumos (tenant_id, nombre, descripcion, unidad_medida, cantidad_minima, costo_promedio, categoria, codigo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [auth.session.tenantId, data.nombre.trim(), data.descripcion || null,
     data.unidad_medida, data.cantidad_minima || 0, data.costo_promedio || 0,
     data.categoria || null, data.codigo || null]
  )
  return { success: true }
}

export async function updateInsumo(id: string, data: {
  nombre: string; descripcion?: string; unidad_medida: string
  cantidad_minima: number; costo_promedio: number; categoria?: string; codigo?: string
}) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  if (!data.nombre?.trim()) return { error: 'El nombre es requerido' }

  await pool.query(
    `UPDATE insumos SET nombre=$1, descripcion=$2, unidad_medida=$3,
     cantidad_minima=$4, costo_promedio=$5, categoria=$6, codigo=$7, updated_at=NOW()
     WHERE id=$8 AND tenant_id=$9`,
    [data.nombre.trim(), data.descripcion || null, data.unidad_medida,
     data.cantidad_minima || 0, data.costo_promedio || 0,
     data.categoria || null, data.codigo || null, id, auth.session.tenantId]
  )
  return { success: true }
}

export async function toggleInsumo(id: string) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  await pool.query(
    `UPDATE insumos SET is_active = NOT is_active WHERE id=$1 AND tenant_id=$2`,
    [id, auth.session.tenantId]
  )
  return { success: true }
}

// ════════════════════════════════════════════════════════════════════════════
// PROVEEDORES
// ════════════════════════════════════════════════════════════════════════════

export async function getProveedores() {
  const auth = await requireInventario()
  if ('error' in auth) return []
  const { rows } = await pool.query<Proveedor>(
    `SELECT * FROM proveedores WHERE tenant_id = $1 AND is_active = true ORDER BY nombre`,
    [auth.session.tenantId]
  )
  return rows
}

export async function getProveedoresAll() {
  const auth = await requireInventario()
  if ('error' in auth) return []
  const { rows } = await pool.query<Proveedor>(
    `SELECT * FROM proveedores WHERE tenant_id = $1 ORDER BY nombre`,
    [auth.session.tenantId]
  )
  return rows
}

export async function createProveedor(data: {
  nombre: string; contacto?: string; telefono?: string
  email?: string; rfc?: string; notas?: string
}) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  if (!data.nombre?.trim()) return { error: 'El nombre es requerido' }

  await pool.query(
    `INSERT INTO proveedores (tenant_id, nombre, contacto, telefono, email, rfc, notas)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [auth.session.tenantId, data.nombre.trim(),
     data.contacto || null, data.telefono || null,
     data.email || null, data.rfc || null, data.notas || null]
  )
  return { success: true }
}

export async function updateProveedor(id: string, data: {
  nombre: string; contacto?: string; telefono?: string
  email?: string; rfc?: string; notas?: string
}) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  if (!data.nombre?.trim()) return { error: 'El nombre es requerido' }

  await pool.query(
    `UPDATE proveedores SET nombre=$1, contacto=$2, telefono=$3, email=$4, rfc=$5, notas=$6, updated_at=NOW()
     WHERE id=$7 AND tenant_id=$8`,
    [data.nombre.trim(), data.contacto || null, data.telefono || null,
     data.email || null, data.rfc || null, data.notas || null, id, auth.session.tenantId]
  )
  return { success: true }
}

export async function toggleProveedor(id: string) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  await pool.query(
    `UPDATE proveedores SET is_active = NOT is_active WHERE id=$1 AND tenant_id=$2`,
    [id, auth.session.tenantId]
  )
  return { success: true }
}

// ════════════════════════════════════════════════════════════════════════════
// EXISTENCIAS Y MOVIMIENTOS
// ════════════════════════════════════════════════════════════════════════════

export async function getExistencias(sucursalId?: string) {
  const auth = await requireInventario()
  if ('error' in auth) return []

  const params: unknown[] = [auth.session.tenantId]
  let filtroSucursal = ''
  if (sucursalId) {
    params.push(sucursalId)
    filtroSucursal = `AND ie.sucursal_id = $${params.length}`
  }

  const { rows } = await pool.query<InventarioExistencia>(
    `SELECT ie.*, i.nombre AS insumo_nombre, i.unidad_medida AS insumo_unidad,
            i.cantidad_minima AS insumo_minimo, s.nombre AS sucursal_nombre
     FROM inventario_existencias ie
     JOIN insumos i ON i.id = ie.insumo_id
     JOIN sucursales s ON s.id = ie.sucursal_id
     WHERE ie.tenant_id = $1 ${filtroSucursal}
     ORDER BY s.nombre, i.nombre`,
    params
  )
  return rows
}

export async function getMovimientoById(id: string) {
  const auth = await requireInventario()
  if ('error' in auth) return null
  const { rows } = await pool.query(
    `SELECT im.*,
            i.nombre   AS insumo_nombre, i.unidad_medida AS insumo_unidad,
            s.nombre   AS sucursal_nombre,
            sd.nombre  AS sucursal_destino_nombre,
            p.full_name AS registrado_por_nombre
     FROM inventario_movimientos im
     JOIN insumos i       ON i.id = im.insumo_id
     JOIN sucursales s    ON s.id = im.sucursal_id
     LEFT JOIN sucursales sd ON sd.id = (
       SELECT im2.sucursal_id FROM inventario_movimientos im2
       WHERE im2.referencia_id = im.id AND im2.concepto = 'Transferencia_entrada' LIMIT 1
     )
     LEFT JOIN profiles p ON p.id = im.registrado_por
     WHERE im.id = $1 AND im.tenant_id = $2`,
    [id, auth.session.tenantId]
  )
  return rows[0] ?? null
}

export async function registrarMovimiento(data: {
  items: Array<{ insumo_id: string; cantidad: number; costo_unitario?: number }>
  sucursal_id: string
  tipo: 'entrada' | 'salida'
  concepto: string
  notas?: string
  fecha?: string
  entrega_nombre?: string
  recibe_nombre?: string
  // Para transferencias:
  sucursal_destino_id?: string
}) {
  const auth = await requireInventario()
  if ('error' in auth) return auth

  if (!data.sucursal_id) return { error: 'El almacén es requerido' }
  if (!data.items || data.items.length === 0) return { error: 'Debe agregar al menos un insumo' }
  for (const item of data.items) {
    if (!item.insumo_id) return { error: 'Insumo y almacén son requeridos' }
    if (!item.cantidad || item.cantidad <= 0) return { error: 'La cantidad debe ser mayor a 0' }
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    const fecha = data.fecha || new Date().toISOString().slice(0, 10)
    const esTransferencia = data.concepto.startsWith('Transferencia')
    const movimientoIds: string[] = []

    for (const item of data.items) {
      // Verificar stock disponible en salidas
      if (data.tipo === 'salida') {
        const { rows } = await client.query(
          `SELECT COALESCE(cantidad, 0) AS cantidad FROM inventario_existencias
           WHERE insumo_id = $1 AND sucursal_id = $2`,
          [item.insumo_id, data.sucursal_id]
        )
        const stockActual = parseFloat(rows[0]?.cantidad ?? '0')
        if (stockActual < item.cantidad) {
          await client.query('ROLLBACK')
          return { error: `Stock insuficiente para uno de los insumos. Existencia actual: ${stockActual}` }
        }
      }

      const costoTotal = item.costo_unitario ? item.costo_unitario * item.cantidad : null

      // Registrar movimiento principal
      const { rows: mov } = await client.query(
        `INSERT INTO inventario_movimientos
           (tenant_id, insumo_id, sucursal_id, tipo, concepto, cantidad,
            costo_unitario, costo_total, notas, registrado_por, fecha,
            entrega_nombre, recibe_nombre)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id`,
        [auth.session.tenantId, item.insumo_id, data.sucursal_id, data.tipo,
         data.concepto, item.cantidad, item.costo_unitario || null,
         costoTotal, data.notas || null, auth.session.userId, fecha,
         data.entrega_nombre || null, data.recibe_nombre || null]
      )
      movimientoIds.push(mov[0].id)

      // Actualizar existencias (UPSERT)
      const delta = data.tipo === 'entrada' ? item.cantidad : -item.cantidad
      await client.query(
        `INSERT INTO inventario_existencias (tenant_id, insumo_id, sucursal_id, cantidad)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (insumo_id, sucursal_id)
         DO UPDATE SET cantidad = inventario_existencias.cantidad + $4, updated_at = NOW()`,
        [auth.session.tenantId, item.insumo_id, data.sucursal_id, delta]
      )

      // Si es transferencia → movimiento espejo en destino
      if (esTransferencia && data.tipo === 'salida' && data.sucursal_destino_id) {
        const refId = mov[0].id
        await client.query(
          `INSERT INTO inventario_movimientos
             (tenant_id, insumo_id, sucursal_id, tipo, concepto, cantidad,
              costo_unitario, costo_total, referencia_id, referencia_tipo, notas, registrado_por, fecha)
           VALUES ($1,$2,$3,'entrada','Transferencia_entrada',$4,$5,$6,$7,'transferencia',$8,$9,$10)`,
          [auth.session.tenantId, item.insumo_id, data.sucursal_destino_id,
           item.cantidad, item.costo_unitario || null, costoTotal,
           refId, data.notas || null, auth.session.userId, fecha]
        )
        await client.query(
          `INSERT INTO inventario_existencias (tenant_id, insumo_id, sucursal_id, cantidad)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (insumo_id, sucursal_id)
           DO UPDATE SET cantidad = inventario_existencias.cantidad + $4, updated_at = NOW()`,
          [auth.session.tenantId, item.insumo_id, data.sucursal_destino_id, item.cantidad]
        )
      }

      // Recalcular costo promedio en entradas con costo
      if (data.tipo === 'entrada' && item.costo_unitario && item.costo_unitario > 0) {
        await client.query(
          `UPDATE insumos
           SET costo_promedio = CASE
             WHEN (SELECT COALESCE(SUM(cantidad), 0) FROM inventario_existencias WHERE insumo_id = $1) <= 0
             THEN $2
             ELSE ROUND(
               ((SELECT COALESCE(SUM(cantidad), 0) - $3 FROM inventario_existencias WHERE insumo_id = $1) * costo_promedio
                + $3 * $2)
               / NULLIF((SELECT COALESCE(SUM(cantidad), 0) FROM inventario_existencias WHERE insumo_id = $1), 0)
             , 2)
           END,
           updated_at = NOW()
           WHERE id = $1 AND tenant_id = $4`,
          [item.insumo_id, item.costo_unitario, item.cantidad, auth.session.tenantId]
        )
      }
    }

    await client.query('COMMIT')
    return { success: true, movimientoIds }
  } catch (err) {
    await client.query('ROLLBACK')
    return { error: err instanceof Error ? err.message : 'Error al registrar movimiento' }
  } finally {
    client.release()
  }
}

export async function getMovimientos(filtros: {
  sucursalId?: string; insumoId?: string; desde?: string; hasta?: string; limit?: number
}) {
  const auth = await requireInventario()
  if ('error' in auth) return []

  const params: unknown[] = [auth.session.tenantId]
  const conds: string[] = ['im.tenant_id = $1']

  if (filtros.sucursalId) { params.push(filtros.sucursalId); conds.push(`im.sucursal_id = $${params.length}`) }
  if (filtros.insumoId)   { params.push(filtros.insumoId);   conds.push(`im.insumo_id = $${params.length}`) }
  if (filtros.desde)      { params.push(filtros.desde);       conds.push(`im.fecha >= $${params.length}`) }
  if (filtros.hasta)      { params.push(filtros.hasta);       conds.push(`im.fecha <= $${params.length}`) }

  const limit = filtros.limit ?? 100
  const { rows } = await pool.query<InventarioMovimiento>(
    `SELECT im.*, i.nombre AS insumo_nombre, i.unidad_medida AS insumo_unidad,
            s.nombre AS sucursal_nombre, p.full_name AS registrado_por_nombre
     FROM inventario_movimientos im
     JOIN insumos i    ON i.id  = im.insumo_id
     JOIN sucursales s ON s.id  = im.sucursal_id
     LEFT JOIN profiles p ON p.id = im.registrado_por
     WHERE ${conds.join(' AND ')}
     ORDER BY im.fecha DESC, im.created_at DESC
     LIMIT ${limit}`,
    params
  )
  return rows
}

// ════════════════════════════════════════════════════════════════════════════
// KARDEX
// ════════════════════════════════════════════════════════════════════════════

export async function getKardex(insumoId: string, sucursalId: string, desde?: string, hasta?: string) {
  const auth = await requireInventario()
  if ('error' in auth) return []

  const params: unknown[] = [auth.session.tenantId, insumoId, sucursalId]
  const conds = ['im.tenant_id=$1', 'im.insumo_id=$2', 'im.sucursal_id=$3']

  if (desde) { params.push(desde); conds.push(`im.fecha >= $${params.length}`) }
  if (hasta) { params.push(hasta); conds.push(`im.fecha <= $${params.length}`) }

  const { rows } = await pool.query(
    `SELECT im.fecha, im.concepto, im.tipo,
            im.cantidad, im.costo_unitario, im.costo_total, im.notas,
            p.full_name AS registrado_por_nombre,
            SUM(CASE WHEN im.tipo='entrada' THEN im.cantidad ELSE -im.cantidad END)
              OVER (ORDER BY im.fecha, im.created_at) AS saldo_acumulado
     FROM inventario_movimientos im
     LEFT JOIN profiles p ON p.id = im.registrado_por
     WHERE ${conds.join(' AND ')}
     ORDER BY im.fecha, im.created_at`,
    params
  )
  return rows
}

// ════════════════════════════════════════════════════════════════════════════
// ÓRDENES DE COMPRA
// ════════════════════════════════════════════════════════════════════════════

export async function getOrdenesCompra() {
  const auth = await requireInventario()
  if ('error' in auth) return []
  const { rows } = await pool.query<OrdenCompra>(
    `SELECT oc.*, pr.nombre AS proveedor_nombre, s.nombre AS sucursal_nombre
     FROM ordenes_compra oc
     JOIN proveedores pr ON pr.id = oc.proveedor_id
     JOIN sucursales  s  ON s.id  = oc.sucursal_id
     WHERE oc.tenant_id = $1
     ORDER BY oc.created_at DESC`,
    [auth.session.tenantId]
  )
  return rows
}

export async function getOrdenCompra(id: string) {
  const auth = await requireInventario()
  if ('error' in auth) return null

  const [{ rows: ocRows }, { rows: items }] = await Promise.all([
    pool.query<OrdenCompra>(
      `SELECT oc.*, pr.nombre AS proveedor_nombre, s.nombre AS sucursal_nombre
       FROM ordenes_compra oc
       JOIN proveedores pr ON pr.id = oc.proveedor_id
       JOIN sucursales  s  ON s.id  = oc.sucursal_id
       WHERE oc.id = $1 AND oc.tenant_id = $2`,
      [id, auth.session.tenantId]
    ),
    pool.query<OrdenCompraItem>(
      `SELECT oci.*, i.nombre AS insumo_nombre, i.unidad_medida AS insumo_unidad
       FROM ordenes_compra_items oci
       JOIN insumos i ON i.id = oci.insumo_id
       WHERE oci.orden_compra_id = $1`,
      [id]
    ),
  ])
  if (!ocRows[0]) return null
  return { orden: ocRows[0], items }
}

export async function createOrdenCompra(data: {
  proveedor_id: string
  sucursal_id: string
  fecha_emision?: string
  fecha_esperada?: string
  notas?: string
  items: { insumo_id: string; cantidad_pedida: number; precio_unitario: number }[]
}) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  if (!data.proveedor_id) return { error: 'Selecciona un proveedor' }
  if (!data.sucursal_id)  return { error: 'Selecciona un almacén destino' }
  if (!data.items?.length) return { error: 'Agrega al menos un insumo' }

  const folio = await nextFolioOC(auth.session.tenantId)
  const total = data.items.reduce((s, i) => s + i.cantidad_pedida * i.precio_unitario, 0)

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)
    const { rows } = await client.query(
      `INSERT INTO ordenes_compra
         (tenant_id, proveedor_id, sucursal_id, folio, fecha_emision, fecha_esperada, notas, total, creado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [auth.session.tenantId, data.proveedor_id, data.sucursal_id, folio,
       data.fecha_emision || new Date().toISOString().slice(0, 10),
       data.fecha_esperada || null, data.notas || null, total, auth.session.userId]
    )
    const ordenId = rows[0].id
    for (const item of data.items) {
      const importe = item.cantidad_pedida * item.precio_unitario
      await client.query(
        `INSERT INTO ordenes_compra_items
           (orden_compra_id, tenant_id, insumo_id, cantidad_pedida, precio_unitario, importe)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [ordenId, auth.session.tenantId, item.insumo_id, item.cantidad_pedida, item.precio_unitario, importe]
      )
    }
    await client.query('COMMIT')
    return { success: true, folio }
  } catch (err) {
    await client.query('ROLLBACK')
    return { error: err instanceof Error ? err.message : 'Error al crear la orden' }
  } finally {
    client.release()
  }
}

export async function aprobarOrdenCompra(id: string) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  await pool.query(
    `UPDATE ordenes_compra SET estado='aprobada', updated_at=NOW()
     WHERE id=$1 AND tenant_id=$2 AND estado='borrador'`,
    [id, auth.session.tenantId]
  )
  return { success: true }
}

export async function recibirOrdenCompra(id: string, recepciones: { item_id: string; cantidad_recibida: number }[]) {
  const auth = await requireInventario()
  if ('error' in auth) return auth

  const { rows: ocRows } = await pool.query(
    `SELECT oc.*, s.id AS almacen_id
     FROM ordenes_compra oc JOIN sucursales s ON s.id = oc.sucursal_id
     WHERE oc.id = $1 AND oc.tenant_id = $2 AND oc.estado IN ('aprobada','recibida_parcial')`,
    [id, auth.session.tenantId]
  )
  if (!ocRows[0]) return { error: 'Orden no encontrada o no aprobada' }
  const oc = ocRows[0]

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)
    const fecha = new Date().toISOString().slice(0, 10)

    for (const rec of recepciones) {
      if (!rec.cantidad_recibida || rec.cantidad_recibida <= 0) continue

      // Obtener info del item
      const { rows: itemRows } = await client.query(
        `SELECT oci.*, i.nombre AS insumo_nombre
         FROM ordenes_compra_items oci JOIN insumos i ON i.id = oci.insumo_id
         WHERE oci.id = $1`,
        [rec.item_id]
      )
      const item = itemRows[0]
      if (!item) continue

      // Actualizar cantidad recibida del item
      await client.query(
        `UPDATE ordenes_compra_items
         SET cantidad_recibida = cantidad_recibida + $1
         WHERE id = $2`,
        [rec.cantidad_recibida, rec.item_id]
      )

      // Registrar entrada en inventario
      const costoTotal = item.precio_unitario * rec.cantidad_recibida
      await client.query(
        `INSERT INTO inventario_movimientos
           (tenant_id, insumo_id, sucursal_id, tipo, concepto, cantidad,
            costo_unitario, costo_total, referencia_id, referencia_tipo, registrado_por, fecha)
         VALUES ($1,$2,$3,'entrada','Compra',$4,$5,$6,$7,'orden_compra',$8,$9)`,
        [auth.session.tenantId, item.insumo_id, oc.sucursal_id,
         rec.cantidad_recibida, item.precio_unitario, costoTotal,
         id, auth.session.userId, fecha]
      )

      // Actualizar existencias (UPSERT)
      await client.query(
        `INSERT INTO inventario_existencias (tenant_id, insumo_id, sucursal_id, cantidad)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (insumo_id, sucursal_id)
         DO UPDATE SET cantidad = inventario_existencias.cantidad + $4, updated_at=NOW()`,
        [auth.session.tenantId, item.insumo_id, oc.sucursal_id, rec.cantidad_recibida]
      )
    }

    // Determinar nuevo estado de la orden
    const { rows: resumen } = await client.query(
      `SELECT SUM(cantidad_pedida) AS pedida, SUM(cantidad_recibida) AS recibida
       FROM ordenes_compra_items WHERE orden_compra_id = $1`,
      [id]
    )
    const pedida   = parseFloat(resumen[0].pedida)
    const recibida = parseFloat(resumen[0].recibida)
    const nuevoEstado = recibida >= pedida ? 'recibida' : 'recibida_parcial'

    await client.query(
      `UPDATE ordenes_compra SET estado=$1, updated_at=NOW() WHERE id=$2`,
      [nuevoEstado, id]
    )

    await client.query('COMMIT')
    return { success: true, estado: nuevoEstado }
  } catch (err) {
    await client.query('ROLLBACK')
    return { error: err instanceof Error ? err.message : 'Error al recibir la orden' }
  } finally {
    client.release()
  }
}

export async function cancelarOrdenCompra(id: string) {
  const auth = await requireInventario()
  if ('error' in auth) return auth
  await pool.query(
    `UPDATE ordenes_compra SET estado='cancelada', updated_at=NOW()
     WHERE id=$1 AND tenant_id=$2 AND estado IN ('borrador','aprobada')`,
    [id, auth.session.tenantId]
  )
  return { success: true }
}
