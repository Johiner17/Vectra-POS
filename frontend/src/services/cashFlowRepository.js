import { db } from './db.js';
import { currencyRepository } from './currencyRepository.js';

export const EXPENSE_CATEGORIES = [
    { id: 'ingredientes', label: 'Ingredientes / Insumos', color: '#ea580c' },
    { id: 'mercancia', label: 'Mercancía / Proveedores', color: '#2563eb' },
    { id: 'servicios', label: 'Servicios (Luz, Agua, Net)', color: '#7c3aed' },
    { id: 'personal', label: 'Personal / Nómina', color: '#db2777' },
    { id: 'transporte', label: 'Transporte / Delivery', color: '#0891b2' },
    { id: 'mantenimiento', label: 'Mantenimiento / Equipos', color: '#ca8a04' },
    { id: 'retiro', label: 'Retiro de Caja / Socio', color: '#be123c' },
    { id: 'otros_egresos', label: 'Otros Gastos', color: '#64748b' },
];

export const INCOME_CATEGORIES = [
    { id: 'aporte_caja', label: 'Aporte / Fondo Inicial', color: '#059669' },
    { id: 'cobro_deuda', label: 'Cobro de Deuda / Abono', color: '#2563eb' },
    { id: 'ingreso_extra', label: 'Ingreso Adicional', color: '#16a34a' },
    { id: 'ajuste_positivo', label: 'Ajuste Positivo de Caja', color: '#0d9488' },
    { id: 'otros_ingresos', label: 'Otros Ingresos', color: '#64748b' },
];

export const ALL_CASH_CATEGORIES = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];

export const CASH_PAYMENT_METHODS = [
    { id: 'punto_venta', label: 'Punto de Venta', moneda: 'BS', color: '#2563eb' },
    { id: 'transferencia_bs', label: 'Pago Móvil', moneda: 'BS', color: '#db2777' },
    { id: 'efectivo_usd', label: 'Efectivo USD', moneda: 'USD', color: '#16a34a' },
    { id: 'efectivo_bs', label: 'Efectivo Bs.', moneda: 'BS', color: '#ca8a04' },
    { id: 'transferencia_usd', label: 'Binance USDT', moneda: 'USD', color: '#7c3aed' },
];

export function getCategoryMeta(categoriaId, tipo = 'egreso') {
    const found = ALL_CASH_CATEGORIES.find((c) => c.id === categoriaId);
    if (found) return found;
    return tipo === 'ingreso'
        ? { id: categoriaId || 'otros_ingresos', label: 'Ingreso', color: '#16a34a' }
        : { id: categoriaId || 'otros_egresos', label: 'Gasto', color: '#dc2626' };
}

export function getPaymentMethodMeta(methodId) {
    return (
        CASH_PAYMENT_METHODS.find((m) => m.id === methodId) || {
            id: methodId || 'efectivo_usd',
            label: methodId || 'Efectivo',
            moneda: 'USD',
            color: '#64748b',
        }
    );
}

/**
 * Devuelve YYYY-MM-DD en hora local para evitar desfases de zona horaria.
 */
export function toLocalDateKey(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function toLocalHourKey(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return '00:00';
    return `${String(d.getHours()).padStart(2, '0')}:00`;
}

export function toLocalMonthKey(dateInput) {
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getPeriodStartKey(period) {
    const today = new Date();
    const todayStr = toLocalDateKey(today);
    if (period === 'dia') return { todayStr, startDateStr: todayStr };
    if (period === 'semana') {
        const weekAgo = new Date(today);
        weekAgo.setDate(today.getDate() - 6);
        return { todayStr, startDateStr: toLocalDateKey(weekAgo) };
    }
    if (period === 'mes') {
        return {
            todayStr,
            startDateStr: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`,
        };
    }
    if (period === 'anio') {
        return { todayStr, startDateStr: `${today.getFullYear()}-01-01` };
    }
    return { todayStr, startDateStr: null };
}

function isInPeriod(dateInput, period, todayStr, startDateStr) {
    if (period === 'todo' || !startDateStr) return true;
    const dk = toLocalDateKey(dateInput);
    if (!dk) return false;
    return period === 'dia' ? dk === todayStr : dk >= startDateStr;
}

function computeAmountsInCentavos({ moneda, monto, tasaBcv }) {
    const cleanAmount = Number(monto || 0);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        throw new Error('El monto debe ser mayor a cero.');
    }

    const rate = Number(tasaBcv || 0);
    const originalCentavos = Math.round(cleanAmount * 100);

    if (moneda === 'BS') {
        if (rate <= 0) {
            throw new Error('Configura una tasa BCV válida para registrar montos en Bolívares.');
        }
        const usdCentavos = Math.round(originalCentavos / rate);
        return {
            monto_original_centavos: originalCentavos,
            monto_usd_centavos: usdCentavos,
            monto_bs_centavos: originalCentavos,
            tasa_bcv_usada: rate,
        };
    }

    const bsCentavos = rate > 0 ? Math.round(originalCentavos * rate) : 0;
    return {
        monto_original_centavos: originalCentavos,
        monto_usd_centavos: originalCentavos,
        monto_bs_centavos: bsCentavos,
        tasa_bcv_usada: rate,
    };
}

export const cashFlowRepository = {
    async getAll() {
        const all = await db.cashMovements.toArray();
        return all.sort((a, b) => new Date(b.fecha || b.created_at) - new Date(a.fecha || a.created_at));
    },

    async create({
        tipo,
        categoria,
        concepto,
        notas = '',
        moneda = 'BS',
        monto,
        tasa_bcv_usada,
        metodo_pago = 'punto_venta',
        fecha,
    }) {
        if (tipo !== 'ingreso' && tipo !== 'egreso') {
            throw new Error('Tipo de movimiento inválido.');
        }
        const catId = categoria || (tipo === 'ingreso' ? 'ingreso_extra' : 'otros_egresos');
        const cleanConcept = String(concepto || '').trim() || getCategoryMeta(catId, tipo).label;

        let rate = Number(tasa_bcv_usada || 0);
        if (rate <= 0) {
            const latest = await currencyRepository.ensureUpToDateRate();
            rate = Number(latest?.tasa || 0);
        }

        const amounts = computeAmountsInCentavos({ moneda, monto, tasaBcv: rate });
        const now = new Date().toISOString();
        const record = {
            tipo,
            categoria: categoria || (tipo === 'ingreso' ? 'ingreso_extra' : 'otros_egresos'),
            concepto: cleanConcept,
            notas: String(notas || '').trim() || null,
            moneda: moneda === 'BS' ? 'BS' : 'USD',
            ...amounts,
            metodo_pago,
            fecha: fecha || now,
            created_at: now,
            updated_at: now,
        };

        const id = await db.cashMovements.add(record);
        return { id, ...record };
    },

    async update(id, data) {
        const existing = await db.cashMovements.get(Number(id));
        if (!existing) {
            throw new Error('Movimiento no encontrado.');
        }

        const tipo = data.tipo ?? existing.tipo;
        const nextCategoria = data.categoria ?? existing.categoria;
        const rawConcept = data.concepto !== undefined ? String(data.concepto || '').trim() : String(existing.concepto || '').trim();
        const cleanConcept = rawConcept || getCategoryMeta(nextCategoria, tipo).label;

        const moneda = (data.moneda ?? existing.moneda) === 'BS' ? 'BS' : 'USD';
        const monto =
            data.monto !== undefined
                ? data.monto
                : Number(existing.monto_original_centavos || 0) / 100;

        let rate = Number(data.tasa_bcv_usada ?? existing.tasa_bcv_usada ?? 0);
        if (rate <= 0) {
            const latest = await currencyRepository.ensureUpToDateRate();
            rate = Number(latest?.tasa || 0);
        }

        const amounts = computeAmountsInCentavos({ moneda, monto, tasaBcv: rate });
        const now = new Date().toISOString();
        const updated = {
            ...existing,
            tipo,
            categoria: data.categoria ?? existing.categoria,
            concepto: cleanConcept,
            notas: data.notas !== undefined ? (String(data.notas || '').trim() || null) : existing.notas,
            moneda,
            ...amounts,
            metodo_pago: data.metodo_pago ?? existing.metodo_pago,
            fecha: data.fecha ?? existing.fecha,
            updated_at: now,
        };

        await db.cashMovements.put(updated);
        return updated;
    },

    async delete(id) {
        await db.cashMovements.delete(Number(id));
        return true;
    },

    /**
     * Calcula el resumen financiero real (Ventas + Entradas manuales - Salidas/Gastos)
     * para un período dado ('dia', 'semana', 'mes', 'anio', 'todo').
     */
    async getOverview(period = 'dia') {
        const { todayStr, startDateStr } = getPeriodStartKey(period);
        const [allSales, allPayments, allMovements, latestRate] = await Promise.all([
            db.sales.toArray(),
            db.payments.toArray(),
            db.cashMovements.toArray(),
            currencyRepository.ensureUpToDateRate(),
        ]);

        const currentRate = Number(latestRate?.tasa || 0);

        const periodSales = allSales.filter(
            (s) => s.estado === 'completada' && isInPeriod(s.fecha_venta, period, todayStr, startDateStr)
        );
        const saleById = new Map(periodSales.map((s) => [Number(s.id), s]));

        const periodMovements = allMovements
            .filter((m) => isInPeriod(m.fecha || m.created_at, period, todayStr, startDateStr))
            .sort((a, b) => new Date(b.fecha || b.created_at) - new Date(a.fecha || a.created_at));

        const ventasUsdCentavos = periodSales.reduce((acc, s) => acc + Number(s.total_usd_centavos || 0), 0);
        const ventasBsCentavos = periodSales.reduce((acc, s) => acc + Number(s.total_bs_centavos || 0), 0);

        let ingresosExtraUsdCentavos = 0;
        let ingresosExtraBsCentavos = 0;
        let ingresosCount = 0;

        let egresosUsdCentavos = 0;
        let egresosBsCentavos = 0;
        let egresosCount = 0;

        const categoryMap = new Map();
        const channelMap = new Map(
            CASH_PAYMENT_METHODS.map((m) => [
                m.id,
                {
                    id: m.id,
                    label: m.label,
                    moneda: m.moneda,
                    color: m.color,
                    entradas_usd_centavos: 0,
                    salidas_usd_centavos: 0,
                    entradas_orig_centavos: 0,
                    salidas_orig_centavos: 0,
                },
            ])
        );

        // Sumar pagos de ventas POS por canal
        for (const pay of allPayments) {
            const sale = saleById.get(Number(pay.venta_id));
            if (!sale) continue;
            const channel = channelMap.get(pay.tipo_pago);
            if (!channel) continue;

            const tasaRef = Number(pay.tasa_cambio || sale.tasa_bcv_usada || currentRate || 0);
            const origCentavos = Number(pay.monto_centavos || 0);
            const usdCentavos =
                pay.moneda === 'BS'
                    ? tasaRef > 0
                        ? Math.round(origCentavos / tasaRef)
                        : 0
                    : origCentavos;

            channel.entradas_usd_centavos += usdCentavos;
            channel.entradas_orig_centavos += origCentavos;
        }

        // Sumar movimientos manuales de caja
        for (const mov of periodMovements) {
            const usdC = Number(mov.monto_usd_centavos || 0);
            const bsC = Number(mov.monto_bs_centavos || 0);
            const channel = channelMap.get(mov.metodo_pago);
            const channelOrigC = channel ? (channel.moneda === 'BS' ? bsC : usdC) : 0;

            if (mov.tipo === 'ingreso') {
                ingresosExtraUsdCentavos += usdC;
                ingresosExtraBsCentavos += bsC;
                ingresosCount += 1;
                if (channel) {
                    channel.entradas_usd_centavos += usdC;
                    channel.entradas_orig_centavos += channelOrigC;
                }
            } else {
                egresosUsdCentavos += usdC;
                egresosBsCentavos += bsC;
                egresosCount += 1;
                if (channel) {
                    channel.salidas_usd_centavos += usdC;
                    channel.salidas_orig_centavos += channelOrigC;
                }

                const meta = getCategoryMeta(mov.categoria, 'egreso');
                const prevCat = categoryMap.get(meta.id) || {
                    id: meta.id,
                    label: meta.label,
                    color: meta.color,
                    total_usd_centavos: 0,
                    total_bs_centavos: 0,
                    count: 0,
                };
                prevCat.total_usd_centavos += usdC;
                prevCat.total_bs_centavos += bsC;
                prevCat.count += 1;
                categoryMap.set(meta.id, prevCat);
            }
        }

        const totalIngresosUsdCentavos = ventasUsdCentavos + ingresosExtraUsdCentavos;
        const totalIngresosBsCentavos = ventasBsCentavos + ingresosExtraBsCentavos;

        const netoUsdCentavos = totalIngresosUsdCentavos - egresosUsdCentavos;
        const netoBsCentavos = totalIngresosBsCentavos - egresosBsCentavos;

        const margenNetoPct =
            totalIngresosUsdCentavos > 0
                ? parseFloat(((netoUsdCentavos / totalIngresosUsdCentavos) * 100).toFixed(1))
                : 0;

        // Tendencia diaria/horaria/mensual comparando Ingresos vs Egresos vs Neto
        const trendMap = new Map();
        const getPunto = (dateInput) => {
            if (period === 'dia') return toLocalHourKey(dateInput);
            if (period === 'anio' || period === 'todo') return toLocalMonthKey(dateInput);
            return toLocalDateKey(dateInput);
        };

        for (const s of periodSales) {
            const punto = getPunto(s.fecha_venta);
            const prev = trendMap.get(punto) || { punto, ingresos_c: 0, egresos_c: 0 };
            prev.ingresos_c += Number(s.total_usd_centavos || 0);
            trendMap.set(punto, prev);
        }

        for (const m of periodMovements) {
            const punto = getPunto(m.fecha || m.created_at);
            const prev = trendMap.get(punto) || { punto, ingresos_c: 0, egresos_c: 0 };
            if (m.tipo === 'ingreso') {
                prev.ingresos_c += Number(m.monto_usd_centavos || 0);
            } else {
                prev.egresos_c += Number(m.monto_usd_centavos || 0);
            }
            trendMap.set(punto, prev);
        }

        const trend = Array.from(trendMap.values())
            .sort((a, b) => a.punto.localeCompare(b.punto))
            .map((t) => ({
                punto: t.punto,
                ingresos: parseFloat((t.ingresos_c / 100).toFixed(2)),
                egresos: parseFloat((t.egresos_c / 100).toFixed(2)),
                neto: parseFloat(((t.ingresos_c - t.egresos_c) / 100).toFixed(2)),
            }));

        const expensesByCategory = Array.from(categoryMap.values())
            .sort((a, b) => b.total_usd_centavos - a.total_usd_centavos)
            .map((c) => ({
                ...c,
                total_usd: parseFloat((c.total_usd_centavos / 100).toFixed(2)),
                total_bs: parseFloat((c.total_bs_centavos / 100).toFixed(2)),
                pct:
                    egresosUsdCentavos > 0
                        ? Math.round((c.total_usd_centavos / egresosUsdCentavos) * 100)
                        : 0,
            }));

        const channelBalances = Array.from(channelMap.values()).map((ch) => ({
            ...ch,
            entradas_usd: parseFloat((ch.entradas_usd_centavos / 100).toFixed(2)),
            salidas_usd: parseFloat((ch.salidas_usd_centavos / 100).toFixed(2)),
            neto_usd: parseFloat(((ch.entradas_usd_centavos - ch.salidas_usd_centavos) / 100).toFixed(2)),
            neto_orig: parseFloat(((ch.entradas_orig_centavos - ch.salidas_orig_centavos) / 100).toFixed(2)),
        }));

        return {
            period,
            rate: currentRate,
            rate_date: latestRate?.fecha || null,
            summary: {
                ventas_count: periodSales.length,
                ventas_usd: parseFloat((ventasUsdCentavos / 100).toFixed(2)),
                ventas_bs: parseFloat((ventasBsCentavos / 100).toFixed(2)),
                ingresos_count: ingresosCount,
                ingresos_extra_usd: parseFloat((ingresosExtraUsdCentavos / 100).toFixed(2)),
                ingresos_extra_bs: parseFloat((ingresosExtraBsCentavos / 100).toFixed(2)),
                total_ingresos_usd: parseFloat((totalIngresosUsdCentavos / 100).toFixed(2)),
                total_ingresos_bs: parseFloat((totalIngresosBsCentavos / 100).toFixed(2)),
                egresos_count: egresosCount,
                egresos_usd: parseFloat((egresosUsdCentavos / 100).toFixed(2)),
                egresos_bs: parseFloat((egresosBsCentavos / 100).toFixed(2)),
                neto_usd: parseFloat((netoUsdCentavos / 100).toFixed(2)),
                neto_bs: parseFloat((netoBsCentavos / 100).toFixed(2)),
                margen_neto_pct: margenNetoPct,
            },
            expensesByCategory,
            channelBalances,
            trend,
            movements: periodMovements,
        };
    },

    /**
     * Exporta los movimientos de caja a CSV (en carpeta mensual configurada si existe).
     */
    async exportCsv(movementsList = null) {
        const rowsData = movementsList || (await this.getAll());
        if (!rowsData.length) {
            throw new Error('No hay movimientos registrados para exportar.');
        }

        const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const headers = ['Fecha', 'Tipo', 'Categoria', 'Concepto', 'Metodo', 'Moneda', 'Monto Original', 'Tasa BCV', 'Equivalente USD', 'Equivalente Bs', 'Notas'];
        const rows = rowsData.map((m) => [
            new Date(m.fecha || m.created_at).toLocaleString('es-VE'),
            m.tipo === 'ingreso' ? 'Entrada' : 'Salida / Gasto',
            getCategoryMeta(m.categoria, m.tipo).label,
            m.concepto,
            getPaymentMethodMeta(m.metodo_pago).label,
            m.moneda,
            (Number(m.monto_original_centavos || 0) / 100).toFixed(2),
            Number(m.tasa_bcv_usada || 0).toFixed(4),
            (Number(m.monto_usd_centavos || 0) / 100).toFixed(2),
            (Number(m.monto_bs_centavos || 0) / 100).toFixed(2),
            m.notas || '',
        ]);

        const csvContent = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
        const today = toLocalDateKey(new Date());
        const fileName = `vectra-pos-flujo-caja-${today}.csv`;

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        return rowsData.length;
    },
};

export default cashFlowRepository;
