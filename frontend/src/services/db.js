import Dexie from 'dexie';

/**
 * Base de datos local de Vectra POS.
 *
 * Los datos viven en el navegador/dispositivo donde se instala la PWA.
 * No se sincronizan automáticamente con otros dispositivos.
 *
 * Los importes monetarios se guardan en centavos enteros.
 * Cada venta conserva su propia tasa_bcv_usada para no recalcular
 * operaciones históricas cuando cambie la tasa vigente.
 */
export const db = new Dexie('VectraPOS');

db.version(1).stores({
    products: '++id, &codigo_barras, nombre, activo',
    exchangeRates: '++id, &fecha, fuente',
    sales: '++id, &numero_factura, fecha_venta, estado, tasa_bcv_usada',
    saleItems: '++id, venta_id, producto_id, nombre_producto',
    payments: '++id, venta_id, tipo_pago, moneda',
    settings: '&clave'
});

// v2: Permite productos sin código de barras (null/vacío) sin ConstraintError en IndexedDB;
// la unicidad de códigos no vacíos se valida en productRepository.
db.version(2).stores({
    products: '++id, codigo_barras, nombre, activo',
    exchangeRates: '++id, &fecha, fuente',
    sales: '++id, &numero_factura, fecha_venta, estado, tasa_bcv_usada',
    saleItems: '++id, venta_id, producto_id, nombre_producto',
    payments: '++id, venta_id, tipo_pago, moneda',
    settings: '&clave'
});

// v3: Tabla local de movimientos de inventario (Kardex)
db.version(3).stores({
    products: '++id, codigo_barras, nombre, activo',
    exchangeRates: '++id, &fecha, fuente',
    sales: '++id, &numero_factura, fecha_venta, estado, tasa_bcv_usada',
    saleItems: '++id, venta_id, producto_id, nombre_producto',
    payments: '++id, venta_id, tipo_pago, moneda',
    settings: '&clave',
    inventoryMovements: '++id, producto_id, tipo_movimiento, fecha_movimiento'
});

// v4: Almacén local de handles de carpetas del dispositivo (File System Access API).
// Se mantiene separado de `settings` para no perder la ruta al restaurar un backup JSON.
db.version(4).stores({
    products: '++id, codigo_barras, nombre, activo',
    exchangeRates: '++id, &fecha, fuente',
    sales: '++id, &numero_factura, fecha_venta, estado, tasa_bcv_usada',
    saleItems: '++id, venta_id, producto_id, nombre_producto',
    payments: '++id, venta_id, tipo_pago, moneda',
    settings: '&clave',
    inventoryMovements: '++id, producto_id, tipo_movimiento, fecha_movimiento',
    localHandles: '&key'
});

// v5: Tabla de movimientos de flujo de caja (ingresos y egresos/gastos del negocio)
db.version(5).stores({
    products: '++id, codigo_barras, nombre, activo',
    exchangeRates: '++id, &fecha, fuente',
    sales: '++id, &numero_factura, fecha_venta, estado, tasa_bcv_usada',
    saleItems: '++id, venta_id, producto_id, nombre_producto',
    payments: '++id, venta_id, tipo_pago, moneda',
    settings: '&clave',
    inventoryMovements: '++id, producto_id, tipo_movimiento, fecha_movimiento',
    localHandles: '&key',
    cashMovements: '++id, tipo, categoria, moneda, metodo_pago, fecha'
});

// v6: Registro de auditoría para ediciones controladas de ventas.
db.version(6).stores({
    products: '++id, codigo_barras, nombre, activo',
    exchangeRates: '++id, &fecha, fuente',
    sales: '++id, &numero_factura, fecha_venta, estado, tasa_bcv_usada',
    saleItems: '++id, venta_id, producto_id, nombre_producto',
    payments: '++id, venta_id, tipo_pago, moneda',
    settings: '&clave',
    inventoryMovements: '++id, producto_id, tipo_movimiento, fecha_movimiento',
    localHandles: '&key',
    cashMovements: '++id, tipo, categoria, moneda, metodo_pago, fecha',
    saleEdits: '++id, venta_id, edited_at'
});

export default db;
