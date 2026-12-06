import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { X, ArrowDownRight, ArrowUpRight, Save, DollarSign } from 'lucide-react';
import {
    EXPENSE_CATEGORIES,
    INCOME_CATEGORIES,
    CASH_PAYMENT_METHODS,
    cashFlowRepository,
} from '../services/cashFlowRepository';
import { useIsMobile } from '../hooks/useIsMobile';
import { formatBs } from '../utils/formatters';

function toLocalDateTimeInputValue(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
    const [moneda, setMoneda] = useState('USD');
    const [monto, setMonto] = useState('');
    const [tasaBcv, setTasaBcv] = useState('');
    const [metodoPago, setMetodoPago] = useState('efectivo_usd');
    const [fechaLocal, setFechaLocal] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        if (movement) {
            setTipo(movement.tipo || 'egreso');
            setCategoria(movement.categoria || (movement.tipo === 'ingreso' ? 'ingreso_extra' : 'otros_egresos'));
            setConcepto(movement.concepto || '');
            setNotas(movement.notas || '');
            setMoneda(movement.moneda || 'USD');
            setMonto(
                movement.monto_original_centavos !== undefined
                    ? String((Number(movement.monto_original_centavos) / 100).toFixed(2))
                    : ''
            );
            setTasaBcv(String(movement.tasa_bcv_usada || currentRate || ''));
            setMetodoPago(movement.metodo_pago || 'efectivo_usd');
            setFechaLocal(toLocalDateTimeInputValue(movement.fecha || movement.created_at));
        } else {
            const t = initialType === 'ingreso' ? 'ingreso' : 'egreso';
            setTipo(t);
            setCategoria(t === 'ingreso' ? 'aporte_caja' : 'ingredientes');
            setConcepto('');
            setNotas('');
            setMoneda('USD');
            setMonto('');
            setTasaBcv(currentRate > 0 ? String(currentRate) : '');
            setMetodoPago('efectivo_usd');
            setFechaLocal(toLocalDateTimeInputValue(new Date()));
        }
    }, [isOpen, movement, initialType, currentRate]);

    if (!isOpen) return null;

    const categories = tipo === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    const quickChips = tipo === 'ingreso' ? QUICK_INCOME_CHIPS : QUICK_EXPENSE_CHIPS;
    const parsedMonto = parseFloat(monto) || 0;
    const parsedRate = parseFloat(tasaBcv) || 0;

    const equivalentPreview =
        parsedMonto > 0 && parsedRate > 0
            ? moneda === 'BS'
                ? `≈ $${(parsedMonto / parsedRate).toFixed(2)} USD`
                : `≈ Bs. ${formatBs(parsedMonto * parsedRate)}`
            : null;

    const handleTypeSwitch = (newTipo) => {
        setTipo(newTipo);
        const list = newTipo === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
        if (!list.some((c) => c.id === categoria)) {
            setCategoria(list[0].id);
        }
    };

    const handleCurrencySwitch = (newMoneda) => {
        setMoneda(newMoneda);
        const currentMethodObj = CASH_PAYMENT_METHODS.find((m) => m.id === metodoPago);
        if (currentMethodObj && currentMethodObj.moneda !== newMoneda) {
            setMetodoPago(newMoneda === 'BS' ? 'efectivo_bs' : 'efectivo_usd');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!concepto.trim()) {
            toast.error('Ingresa una descripción o concepto.');
            return;
        }
        if (parsedMonto <= 0) {
            toast.error('Ingresa un monto mayor a cero.');
            return;
        }
        if (moneda === 'BS' && parsedRate <= 0) {
            toast.error('Ingresa una tasa BCV válida para convertir el monto en Bs.');
            return;
        }

        setSaving(true);
        try {
            const fechaIso = fechaLocal ? new Date(fechaLocal).toISOString() : new Date().toISOString();
            const payload = {
                tipo,
                categoria,
                concepto: concepto.trim(),
                notas: notas.trim(),
                moneda,
                monto: parsedMonto,
                tasa_bcv_usada: parsedRate,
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
                    width: isMobile ? '100%' : 'min(520px, calc(100vw - 2rem))',
                    maxHeight: isMobile ? '93dvh' : '90dvh',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                }}
            >
                {/* Header */}
                <div style={{
                    padding: '1.15rem 1.35rem',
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
                <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {/* Selector Tipo: Salida vs Entrada */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', backgroundColor: '#f1f5f9', padding: '0.3rem', borderRadius: '0.75rem' }}>
                        <button
                            type="button"
                            onClick={() => handleTypeSwitch('egreso')}
                            style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                                padding: '0.6rem', borderRadius: '0.55rem', cursor: 'pointer',
                                fontWeight: 700, fontSize: '0.84rem',
                                backgroundColor: tipo === 'egreso' ? '#dc2626' : 'transparent',
                                color: tipo === 'egreso' ? 'white' : '#475569',
                                boxShadow: tipo === 'egreso' ? '0 2px 8px rgba(220,38,38,0.28)' : 'none',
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

                    {/* Monto y Moneda */}
                    <div style={{
                        padding: '0.9rem',
                        borderRadius: '0.85rem',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.7rem',
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                                Moneda y Monto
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

                        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '0.65rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>
                                    Monto ({moneda})
                                </label>
                                <div style={{
                                    display: 'flex', alignItems: 'center',
                                    backgroundColor: 'white', border: '1.5px solid #cbd5e1',
                                    borderRadius: '0.6rem', padding: '0.45rem 0.65rem',
                                }}>
                                    <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#64748b', marginRight: '0.35rem' }}>
                                        {moneda === 'USD' ? '$' : 'Bs.'}
                                    </span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={monto}
                                        onChange={(e) => setMonto(e.target.value)}
                                        placeholder="0.00"
                                        required
                                        style={{
                                            width: '100%', border: 'none', outline: 'none',
                                            fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', textAlign: 'right',
                                        }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>
                                    Tasa BCV (Bs/$)
                                </label>
                                <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={tasaBcv}
                                    onChange={(e) => setTasaBcv(e.target.value)}
                                    placeholder="0.00"
                                    style={{
                                        width: '100%', padding: '0.52rem 0.65rem',
                                        backgroundColor: 'white', border: '1.5px solid #cbd5e1',
                                        borderRadius: '0.6rem', fontSize: '0.9rem', fontWeight: 700,
                                        color: '#334155', textAlign: 'right', outline: 'none',
                                    }}
                                />
                            </div>
                        </div>

                        {equivalentPreview && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.76rem', fontWeight: 600, color: '#2563eb' }}>
                                <DollarSign size={13} /> Equivalente registrado: <strong>{equivalentPreview}</strong>
                            </div>
                        )}
                    </div>

                    {/* Categoría */}
                    <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.45rem' }}>
                            Categoría
                        </label>
                        <select
                            value={categoria}
                            onChange={(e) => setCategoria(e.target.value)}
                            style={{
                                width: '100%', padding: '0.6rem 0.75rem',
                                borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                backgroundColor: '#f8fafc', fontSize: '0.88rem', fontWeight: 600, color: '#0f172a',
                                outline: 'none',
                            }}
                        >
                            {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                    {cat.label}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Concepto + Chips rápidos */}
                    <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                            Concepto / Descripción
                        </label>
                        <input
                            type="text"
                            value={concepto}
                            onChange={(e) => setConcepto(e.target.value)}
                            placeholder={tipo === 'egreso' ? 'Ej: Compra de verduras, pollo, aceite...' : 'Ej: Fondo inicial de caja...'}
                            required
                            style={{
                                width: '100%', padding: '0.62rem 0.75rem',
                                borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                fontSize: '0.9rem', color: '#0f172a', outline: 'none',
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

                    {/* Método de Pago y Fecha */}
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '0.75rem' }}>
                        <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                                Medio de Pago / Caja
                            </label>
                            <select
                                value={metodoPago}
                                onChange={(e) => setMetodoPago(e.target.value)}
                                style={{
                                    width: '100%', padding: '0.58rem 0.7rem',
                                    borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                    backgroundColor: '#f8fafc', fontSize: '0.85rem', fontWeight: 600, color: '#0f172a',
                                    outline: 'none',
                                }}
                            >
                                {CASH_PAYMENT_METHODS.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.label}
                                    </option>
                                ))}
                            </select>
                        </div>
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
                    </div>

                    {/* Notas opcionales */}
                    <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.35rem' }}>
                            Notas / Proveedor / Referencia <span style={{ fontWeight: 500, color: '#94a3b8' }}>(Opcional)</span>
                        </label>
                        <textarea
                            rows={2}
                            value={notas}
                            onChange={(e) => setNotas(e.target.value)}
                            placeholder="Detalle adicional, nro. de factura del proveedor o referencia..."
                            style={{
                                width: '100%', padding: '0.58rem 0.75rem',
                                borderRadius: '0.6rem', border: '1.5px solid #e2e8f0',
                                fontSize: '0.86rem', color: '#0f172a', resize: 'vertical', outline: 'none',
                            }}
                        />
                    </div>

                    {/* Footer */}
                    <div style={{ display: 'flex', gap: '0.65rem', paddingTop: '0.4rem' }}>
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
                                backgroundColor: tipo === 'ingreso' ? '#16a34a' : '#dc2626',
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
