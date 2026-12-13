import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import {
    X, ArrowDownRight, ArrowUpRight, Save, DollarSign, Edit3,
    Utensils, Package, Zap, Users, Truck, Wrench, Wallet, MoreHorizontal,
    PiggyBank, Banknote, PlusCircle, SlidersHorizontal
} from 'lucide-react';
import {
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    CASH_PAYMENT_METHODS,
    cashFlowRepository,
    getCategoryMeta,
} from '../services/cashFlowRepository';
import { currencyRepository } from '../services/currencyRepository';
import { useIsMobile } from '../hooks/useIsMobile';
import { formatBs } from '../utils/formatters';

const EXPENSE_COLOR = '#9f1239'; // Mismo tono vinotinto de Ganancia Neta Real
const EXPENSE_BG = 'linear-gradient(135deg, #9f1239 0%, #9f1239dd 100%)';
const EXPENSE_SHADOW = 'rgba(159, 18, 57, 0.28)';

const CATEGORY_ICONS = {
    ingredientes: Utensils,
    mercancia: Package,
    servicios: Zap,
    personal: Users,
    transporte: Truck,
    mantenimiento: Wrench,
    retiro: Wallet,
    otros_egresos: MoreHorizontal,
    aporte_caja: PiggyBank,
    cobro_deuda: Banknote,
    ingreso_extra: PlusCircle,
    ajuste_positivo: SlidersHorizontal,
    otros_ingresos: MoreHorizontal,
};

function toLocalDateTimeInputValue(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Formatea un input numérico con separador de miles "." y decimales "," (ej. 1.250,50).
 */
function formatAmountInput(rawInput, prevFormatted = '') {
    let val = String(rawInput ?? '');
    // Si el usuario presiona "." al final (teclado numérico) y aún no hay coma decimal, convertirlo en ","
    if (val.endsWith('.') && !prevFormatted.includes(',') && val.length > prevFormatted.length) {
        val = val.slice(0, -1) + ',';
    }

    // Limpiar puntos de miles y caracteres no numéricos (conservando la primera coma)
    val = val.replace(/\./g, '').replace(/[^\d,]/g, '');
    const commaIdx = val.indexOf(',');
    const hasComma = commaIdx !== -1;

    let intPart = hasComma ? val.slice(0, commaIdx) : val;
    const decPart = hasComma ? val.slice(commaIdx + 1).replace(/,/g, '').slice(0, 2) : '';

    if (intPart.length > 1) {
        intPart = intPart.replace(/^0+/, '') || '0';
    } else if (intPart === '' && hasComma) {
        intPart = '0';
    }

    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return hasComma ? `${formattedInt},${decPart}` : formattedInt;
}

function parseFormattedAmount(formatted) {
    if (!formatted) return 0;
    const normalized = String(formatted).replace(/\./g, '').replace(',', '.');
    const num = parseFloat(normalized);
    return Number.isFinite(num) ? num : 0;
}

function centavosToFormattedInput(centavos) {
    const num = Number(centavos || 0) / 100;
    if (num <= 0) return '';
    const [intPart, decPart] = num.toFixed(2).split('.');
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${formattedInt},${decPart}`;
}

const QUICK_EXPENSE_CHIPS = ['Compra de ingredientes', 'Mercancía', 'Pago de servicio', 'Transporte / Flete', 'Nómina'];
const QUICK_INCOME_CHIPS = ['Fondo inicial de caja', 'Cobro de deuda', 'Ingreso adicional', 'Aporte de capital'];

const CashMovementModal = ({ isOpen, onClose, initialType = 'egreso', movement = null, currentRate = 0, onSaved }) => {
    const isMobile = useIsMobile();
    const mouseDownInsidePanel = useRef(false);

    const [tipo, setTipo] = useState(initialType);
    const [categoria, setCategoria] = useState(initialType === 'ingreso' ? 'aporte_caja' : 'ingredientes');
    const [concepto, setConcepto] = useState('');
    const [notas, setNotas] = useState('');
    const [moneda, setMoneda] = useState('BS');
    const [monto, setMonto] = useState('');
    const [todayRate, setTodayRate] = useState(currentRate || 0);
    const [tasaBcv, setTasaBcv] = useState('');
    const [showRateEditor, setShowRateEditor] = useState(false);
    const [metodoPago, setMetodoPago] = useState('punto_venta');
    const [fechaLocal, setFechaLocal] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        let cancelled = false;
        const initRate = async () => {
            let resolvedRate = Number(currentRate || 0);
            if (resolvedRate <= 0) {
                try {
                    const latest = await currencyRepository.ensureUpToDateRate();
                    resolvedRate = Number(latest?.tasa || 0);
                } catch {
                    resolvedRate = 0;
                }
            }
            if (cancelled) return;
            setTodayRate(resolvedRate);

            if (movement) {
                const movRate = Number(movement.tasa_bcv_usada || resolvedRate || 0);
                setTasaBcv(movRate > 0 ? String(movRate) : '');
                setShowRateEditor(Boolean(resolvedRate > 0 && movRate > 0 && Math.abs(movRate - resolvedRate) > 0.01));
            } else {
                setTasaBcv(resolvedRate > 0 ? String(resolvedRate) : '');
                setShowRateEditor(false);
            }
        };

        initRate();

        if (movement) {
            setTipo(movement.tipo || 'egreso');
            setCategoria(movement.categoria || (movement.tipo === 'ingreso' ? 'ingreso_extra' : 'otros_egresos'));
            setConcepto(movement.concepto || '');
            setNotas(movement.notas || '');
            setMoneda(movement.moneda || 'BS');
            setMonto(
                movement.monto_original_centavos !== undefined
                    ? centavosToFormattedInput(movement.monto_original_centavos)
                    : ''
            );
            setMetodoPago(movement.metodo_pago || 'punto_venta');
            setFechaLocal(toLocalDateTimeInputValue(movement.fecha || movement.created_at));
        } else {
            const t = initialType === 'ingreso' ? 'ingreso' : 'egreso';
            setTipo(t);
            setCategoria(t === 'ingreso' ? 'aporte_caja' : 'ingredientes');
            setConcepto('');
            setNotas('');
            setMoneda('BS');
            setMonto('');
            setMetodoPago('punto_venta');
            setFechaLocal(toLocalDateTimeInputValue(new Date()));
        }

        return () => {
            cancelled = true;
        };
    }, [isOpen, movement, initialType, currentRate]);

    if (!isOpen) return null;

    const categories = tipo === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const quickChips = tipo === 'ingreso' ? QUICK_INCOME_CHIPS : QUICK_EXPENSE_CHIPS;
    const parsedMonto = parseFormattedAmount(monto);
    const effectiveRate = parseFloat(tasaBcv) || todayRate || 0;
    const isUsingTodayRate = todayRate > 0 && Math.abs(effectiveRate - todayRate) < 0.01;

    const equivalentPreview =
        parsedMonto > 0 && effectiveRate > 0
            ? moneda === 'BS'
                ? `≈ $${(parsedMonto / effectiveRate).toFixed(2)} USD`
                : `≈ Bs. ${formatBs(parsedMonto * effectiveRate)}`
            : null;

    const handleTypeSwitch = (newTipo) => {
        setTipo(newTipo);
        const list = newTipo === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
        if (!list.some((c) => c.id === categoria)) {
            setCategoria(list[0].id);
        }
    };

    const convertMontoBetweenCurrencies = (fromCur, toCur) => {
        if (fromCur === toCur || parsedMonto <= 0) return true;
        if (effectiveRate <= 0) return false;
        const converted = fromCur === 'USD' ? parsedMonto * effectiveRate : parsedMonto / effectiveRate;
        setMonto(centavosToFormattedInput(Math.round(converted * 100)));
        return true;
    };

    const handleCurrencySwitch = (newMoneda) => {
        if (newMoneda === moneda) return;
        const ok = convertMontoBetweenCurrencies(moneda, newMoneda);
        if (!ok) {
            toast.error('Configura una tasa BCV válida para convertir el monto.');
            return;
        }
        setMoneda(newMoneda);
        const currentMethodObj = CASH_PAYMENT_METHODS.find((m) => m.id === metodoPago);
        if (currentMethodObj && currentMethodObj.moneda !== newMoneda) {
            setMetodoPago(newMoneda === 'BS' ? 'punto_venta' : 'efectivo_usd');
        }
    };

    const handleMethodSelect = (method) => {
        setMetodoPago(method.id);
        if (method.moneda && method.moneda !== moneda) {
            const ok = convertMontoBetweenCurrencies(moneda, method.moneda);
            if (ok) {
                setMoneda(method.moneda);
            }
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (parsedMonto <= 0) {
            toast.error('Ingresa un monto mayor a cero.');
            return;
        }
        if (moneda === 'BS' && effectiveRate <= 0) {
            toast.error('No hay tasa BCV registrada. Configúrala en Tasa BCV o ingrésala manualmente.');
            setShowRateEditor(true);
            return;
        }

        setSaving(true);
        try {
            const fechaIso = fechaLocal ? new Date(fechaLocal).toISOString() : new Date().toISOString();
            const finalConcept = concepto.trim() || getCategoryMeta(categoria, tipo).label;
            const payload = {
                tipo,
                categoria,
                concepto: finalConcept,
                notas: notas.trim(),
                moneda,
                monto: parsedMonto,
                tasa_bcv_usada: effectiveRate,
                metodo_pago: metodoPago,
                fecha: fechaIso,
            };

            if (movement?.id) {
                await cashFlowRepository.update(movement.id, payload);
                toast.success('Movimiento actualizado');
            } else {
                await cashFlowRepository.create(payload);
                toast.success(tipo === 'ingreso' ? 'Entrada registrada' : 'Gasto / salida registrada');
            }

            onSaved?.();
            onClose();
        } catch (err) {
            toast.error(err.message || 'No se pudo guardar el movimiento');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            onMouseDown={() => {
                mouseDownInsidePanel.current = false;
            }}
            onMouseUp={() => {
                if (!mouseDownInsidePanel.current) onClose();
            }}
            style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.55)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: isMobile ? 'flex-end' : 'center',
                justifyContent: 'center',
                zIndex: 9999,
            }}
        >
            <div
                onMouseDown={(e) => {
                    mouseDownInsidePanel.current = true;
                    e.stopPropagation();
                }}
                onClick={(e) => e.stopPropagation()}
                style={{
                    backgroundColor: 'white',
                    borderRadius: isMobile ? '1.5rem 1.5rem 0 0' : '1.25rem',
                    width: isMobile ? '100%' : 'min(540px, calc(100vw - 2rem))',
                    maxHeight: isMobile ? '93dvh' : '90dvh',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                }}
            >
                {/* Header */}
                <div style={{
                    padding: '1.1rem 1.35rem',
                    borderBottom: '1px solid #f1f5f9',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexShrink: 0,
                }}>
                    <div>
                        <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                            {movement ? 'Editar Movimiento' : 'Registrar Movimiento de Caja'}
                        </h3>
                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                            Control real de entradas y salidas de dinero
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{
                            width: '32px', height: '32px', borderRadius: '0.5rem',
                            backgroundColor: '#f1f5f9', color: '#475569',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                        }}
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Body */}
                <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.2rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Selector Tipo: Salida vs Entrada */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', backgroundColor: '#f1f5f9', padding: '0.3rem', borderRadius: '0.75rem' }}>
                        <button
                            type="button"
                            onClick={() => handleTypeSwitch('egreso')}
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                                padding: '0.6rem', borderRadius: '0.55rem', cursor: 'pointer',
                                fontWeight: 700, fontSize: '0.84rem',
                                background: tipo === 'egreso' ? EXPENSE_BG : 'transparent',
                                color: tipo === 'egreso' ? 'white' : '#475569',
                                boxShadow: tipo === 'egreso' ? `0 4px 12px ${EXPENSE_SHADOW}` : 'none',
                                transition: 'all 0.15s',
                            }}
                        >
                            <ArrowDownRight size={16} /> Salida / Gasto
                        </button>
                        <button
                            type="button"
                            onClick={() => handleTypeSwitch('ingreso')}
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                                padding: '0.6rem', borderRadius: '0.55rem', cursor: 'pointer',
                                fontWeight: 700, fontSize: '0.84rem',
                                backgroundColor: tipo === 'ingreso' ? '#16a34a' : 'transparent',
                                color: tipo === 'ingreso' ? 'white' : '#475569',
                                boxShadow: tipo === 'ingreso' ? '0 2px 8px rgba(22,163,74,0.28)' : 'none',
                                transition: 'all 0.15s',
                            }}
                        >
                            <ArrowUpRight size={16} /> Entrada / Ingreso
                        </button>
                    </div>

                    {/* Monto y Moneda (Tasa BCV automática) */}
                    <div style={{
                        padding: '0.9rem',
                        borderRadius: '0.85rem',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.65rem',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                                Monto ({moneda})
                            </span>
                            <div style={{ display: 'inline-flex', backgroundColor: '#e2e8f0', borderRadius: '0.5rem', padding: '0.18rem' }}>
                                {['USD', 'BS'].map((cur) => (
                                    <button
                                        key={cur}
                                        type="button"
                                        onClick={() => handleCurrencySwitch(cur)}
                                        style={{
                                            padding: '0.25rem 0.7rem',
                                            borderRadius: '0.38rem',
                                            fontSize: '0.75rem',
                                            fontWeight: 700,
                                            cursor: 'pointer',
                                            backgroundColor: moneda === cur ? 'white' : 'transparent',
                                            color: moneda === cur ? '#0f172a' : '#64748b',
                                            boxShadow: moneda === cur ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                                        }}
                                    >
                                        {cur === 'USD' ? '$ USD' : 'Bs.'}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div style={{
                            display: 'flex', alignItems: 'center',
                            backgroundColor: 'white', border: '1.5px solid #cbd5e1',
                            borderRadius: '0.65rem', padding: '0.5rem 0.75rem',
                        }}>
                            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#64748b', marginRight: '0.4rem' }}>
                                {moneda === 'USD' ? '$' : 'Bs.'}
                            </span>
                            <input
                                type="text"
                                inputMode="decimal"
                                value={monto}
                                onChange={(e) => setMonto((prev) => formatAmountInput(e.target.value, prev))}
                                placeholder="0,00"
                                required
                                style={{
                                    width: '100%', border: 'none', outline: 'none',
                                    fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', textAlign: 'right',
                                }}
                            />
                        </div>

                        {/* Info de tasa automática + opción de ajustar para fechas pasadas */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                            <div style={{ fontSize: '0.74rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                {effectiveRate > 0 ? (
                                    <span>
                                        {isUsingTodayRate ? 'Tasa BCV de hoy:' : 'Tasa personalizada:'}{' '}
                                        <strong style={{ color: '#0f172a' }}>Bs. {formatBs(effectiveRate)}</strong>
                                    </span>
                                ) : (
                                    <span style={{ color: '#b45309', fontWeight: 600 }}>Sin tasa BCV guardada</span>
                                )}
                                {equivalentPreview && (
                                    <span style={{ color: '#2563eb', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.15rem' }}>
                                        · <DollarSign size={12} /> {equivalentPreview}
                                    </span>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowRateEditor((v) => !v)}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '0.25rem',
                                    padding: '0.2rem 0.5rem', borderRadius: '0.4rem',
                                    backgroundColor: showRateEditor ? '#e2e8f0' : 'white',
                                    border: '1px solid #cbd5e1',
                                    color: '#334155', fontSize: '0.7rem', fontWeight: 600, cursor: 'pointer',
                                }}
                            >
                                <Edit3 size={11} />
                                {showRateEditor ? 'Ocultar tasa' : 'Cambiar tasa'}
                            </button>
                        </div>

                        {showRateEditor && (
                            <div style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem',
                                paddingTop: '0.55rem', borderTop: '1px dashed #cbd5e1',
                            }}>
                                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                                    Usa otra tasa si registras un movimiento de días anteriores:
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={tasaBcv}
                                        onChange={(e) => setTasaBcv(e.target.value)}
                                        placeholder="0.00"
                                        style={{
                                            width: '105px', padding: '0.35rem 0.55rem',
                                            backgroundColor: 'white', border: '1.5px solid #cbd5e1',
                                            borderRadius: '0.5rem', fontSize: '0.85rem', fontWeight: 700,
                                            color: '#0f172a', textAlign: 'right', outline: 'none',
                                        }}
                                    />
                                    {todayRate > 0 && !isUsingTodayRate && (
                                        <button
                                            type="button"
                                            onClick={() => setTasaBcv(String(todayRate))}
                                            style={{
                                                padding: '0.35rem 0.5rem', borderRadius: '0.45rem',
                                                backgroundColor: '#eff6ff', color: '#2563eb',
                                                fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer',
                                            }}
                                        >
                                            Hoy
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Categoría Visual (Tarjetas con íconos en lugar de select nativo) */}
                    <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.45rem' }}>
                            Categoría
                        </label>
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(2, minmax(0, 1fr))',
                            gap: '0.45rem',
                        }}>
                            {categories.map((cat) => {
                                const IconComp = CATEGORY_ICONS[cat.id] || MoreHorizontal;
                                const selected = categoria === cat.id;
                                const activeColor = tipo === 'egreso' ? EXPENSE_COLOR : '#16a34a';
                                const activeBg = tipo === 'egreso' ? '#fff1f2' : '#f0fdf4';
                                return (
                                    <button
                                        key={cat.id}
                                        type="button"
                                        onClick={() => setCategoria(cat.id)}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem',
                                            padding: '0.55rem 0.65rem',
                                            borderRadius: '0.65rem',
                                            border: `1.5px solid ${selected ? activeColor : '#e2e8f0'}`,
                                            backgroundColor: selected ? activeBg : 'white',
                                            color: selected ? activeColor : '#334155',
                                            textAlign: 'left',
                                            cursor: 'pointer',
                                            transition: 'all 0.14s',
                                        }}
                                    >
                                        <span style={{
                                            width: '26px', height: '26px', borderRadius: '0.45rem',
                                            backgroundColor: selected ? activeColor : '#f1f5f9',
                                            color: selected ? 'white' : '#64748b',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                                        }}>
                                            <IconComp size={14} />
                                        </span>
                                        <span style={{
                                            fontSize: '0.78rem',
                                            fontWeight: selected ? 700 : 600,
                                            lineHeight: 1.2,
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                        }}>
                                            {cat.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Descripción / Concepto (Opcional) */}
                    <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                            Descripción / Concepto <span style={{ fontWeight: 500, color: '#94a3b8' }}>(Opcional)</span>
                        </label>
                        <input
                            type="text"
                            value={concepto}
                            onChange={(e) => setConcepto(e.target.value)}
                            placeholder={`Si lo dejas vacío se guardará como "${getCategoryMeta(categoria, tipo).label}"`}
                            style={{
                                width: '100%', padding: '0.62rem 0.75rem',
                                borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                fontSize: '0.88rem', color: '#0f172a', outline: 'none',
                            }}
                        />
                        {!movement && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.45rem' }}>
                                {quickChips.map((chip) => (
                                    <button
                                        key={chip}
                                        type="button"
                                        onClick={() => setConcepto(chip)}
                                        style={{
                                            padding: '0.22rem 0.55rem',
                                            borderRadius: '999px',
                                            backgroundColor: '#f1f5f9',
                                            color: '#475569',
                                            fontSize: '0.72rem',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {chip}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Medio de Pago (Chips) y Fecha */}
                    <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                            Medio de Pago / Caja
                        </label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                            {CASH_PAYMENT_METHODS.map((m) => {
                                const active = metodoPago === m.id;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => handleMethodSelect(m)}
                                        style={{
                                            padding: '0.42rem 0.7rem',
                                            borderRadius: '0.55rem',
                                            border: `1.5px solid ${active ? '#2563eb' : '#e2e8f0'}`,
                                            backgroundColor: active ? '#eff6ff' : 'white',
                                            color: active ? '#1d4ed8' : '#475569',
                                            fontSize: '0.78rem',
                                            fontWeight: active ? 700 : 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        {m.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '0.75rem' }}>
                        <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                                Fecha y Hora
                            </label>
                            <input
                                type="datetime-local"
                                value={fechaLocal}
                                onChange={(e) => setFechaLocal(e.target.value)}
                                style={{
                                    width: '100%', padding: '0.54rem 0.65rem',
                                    borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                    backgroundColor: '#f8fafc', fontSize: '0.84rem', color: '#0f172a',
                                    outline: 'none',
                                }}
                            />
                        </div>
                        <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                                Notas <span style={{ fontWeight: 500, color: '#94a3b8' }}>(Opcional)</span>
                            </label>
                            <input
                                type="text"
                                value={notas}
                                onChange={(e) => setNotas(e.target.value)}
                                placeholder="Proveedor, ref..."
                                style={{
                                    width: '100%', padding: '0.56rem 0.7rem',
                                    borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                    fontSize: '0.84rem', color: '#0f172a', outline: 'none',
                                }}
                            />
                        </div>
                    </div>

                    {/* Footer */}
                    <div style={{ display: 'flex', gap: '0.65rem', paddingTop: '0.35rem' }}>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{
                                flex: 1, padding: '0.75rem', borderRadius: '0.65rem',
                                backgroundColor: '#f1f5f9', color: '#475569',
                                fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer',
                            }}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            style={{
                                flex: 2, padding: '0.75rem', borderRadius: '0.65rem',
                                background: tipo === 'ingreso' ? '#16a34a' : EXPENSE_BG,
                                color: 'white', fontWeight: 700, fontSize: '0.9rem',
                                cursor: saving ? 'not-allowed' : 'pointer',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem',
                                opacity: saving ? 0.7 : 1,
                            }}
                        >
                            <Save size={16} />
                            {saving ? 'Guardando...' : movement ? 'Guardar Cambios' : tipo === 'ingreso' ? 'Registrar Entrada' : 'Registrar Gasto'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default CashMovementModal;
