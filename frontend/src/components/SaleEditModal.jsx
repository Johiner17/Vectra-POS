import { useEffect, useState } from 'react';
import { LockKeyhole, X } from 'lucide-react';
import { formatBs, formatPaymentLabel } from '../utils/formatters';
import './SaleEditModal.css';

const MIXED_METHOD = 'pago_mixto';

const PAYMENT_METHODS = [
    { id: 'punto_venta', label: 'Punto de Venta', moneda: 'BS' },
    { id: 'transferencia_bs', label: 'Pago Móvil', moneda: 'BS' },
    { id: 'efectivo_bs', label: 'Efectivo Bs.', moneda: 'BS' },
    { id: 'efectivo_usd', label: 'Efectivo USD', moneda: 'USD' },
    { id: 'transferencia_usd', label: 'Binance USDT', moneda: 'USD' },
];

export default function SaleEditModal({ sale, onClose, onSave }) {
    const hasMixedPayment = sale.payments.length > 1;
    const initialMethod = hasMixedPayment
        ? MIXED_METHOD
        : sale.payments[0]?.tipo_pago || '';
    const [selectedMethod, setSelectedMethod] = useState(initialMethod);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const handleKeyDown = event => {
            if (event.key === 'Escape' && !saving) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onClose, saving]);

    const handleSave = async () => {
        if (!selectedMethod || selectedMethod === MIXED_METHOD) return;
        setSaving(true);
        try {
            await onSave(sale.id, { payment_method: selectedMethod });
        } catch {
            setSaving(false);
        }
    };

    const methodOptions = PAYMENT_METHODS.map(method => ({
        ...method,
        label: formatPaymentLabel(method.id),
    }));

    return (
        <div
            className="sale-edit-overlay"
            onMouseDown={event => {
                if (event.target === event.currentTarget && !saving) onClose();
            }}
        >
            <section
                className="sale-edit-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="sale-edit-title"
            >
                <header className="sale-edit-header">
                    <div className="sale-edit-header__grabber" aria-hidden="true" />
                    <h2 id="sale-edit-title">Editar Venta #{sale.numero_factura}</h2>
                    <button
                        type="button"
                        className="sale-edit-close"
                        onClick={onClose}
                        disabled={saving}
                        aria-label="Cerrar"
                    >
                        <X size={20} />
                    </button>
                </header>

                <div className="sale-edit-content">
                    <div className="sale-edit-summary">
                        <div className="sale-edit-summary__heading">
                            <LockKeyhole size={15} />
                            Información de la venta (solo lectura)
                        </div>
                        <div className="sale-edit-summary__row">
                            <span>Fecha:</span>
                            <strong>{new Date(sale.fecha_venta).toLocaleString('es-VE')}</strong>
                        </div>
                        <div className="sale-edit-summary__row">
                            <span>Total:</span>
                            <strong>${(Number(sale.total_usd_centavos || 0) / 100).toFixed(2)}</strong>
                        </div>
                        <p className="sale-edit-summary__bs">
                            Bs. {formatBs(Number(sale.total_bs_centavos || 0) / 100)}
                        </p>
                    </div>

                    <div className="sale-edit-method-section">
                        <h3>Método de Pago</h3>
                        <div className="sale-edit-methods">
                            {methodOptions.map(method => (
                                <button
                                    key={method.id}
                                    type="button"
                                    className={`sale-edit-method${selectedMethod === method.id ? ' is-selected' : ''}`}
                                    onClick={() => setSelectedMethod(method.id)}
                                    disabled={saving}
                                    aria-pressed={selectedMethod === method.id}
                                >
                                    {method.label}
                                </button>
                            ))}
                            <button
                                type="button"
                                className={`sale-edit-method${selectedMethod === MIXED_METHOD ? ' is-selected' : ''}`}
                                onClick={() => hasMixedPayment && setSelectedMethod(MIXED_METHOD)}
                                disabled={saving || !hasMixedPayment}
                                aria-pressed={selectedMethod === MIXED_METHOD}
                                title={!hasMixedPayment ? 'Para crear un pago mixto se debe especificar el monto de cada método.' : undefined}
                            >
                                Pago Mixto
                            </button>
                        </div>
                        <p className="sale-edit-hint">
                            <LockKeyhole size={13} />
                            Solo se permite actualizar el método de pago.
                        </p>
                        {!hasMixedPayment && (
                            <p className="sale-edit-hint">
                                Para crear un pago mixto hay que indicar cuánto corresponde a cada método.
                            </p>
                        )}
                    </div>
                </div>

                <footer className="sale-edit-actions">
                    <button
                        type="button"
                        className="sale-edit-cancel"
                        onClick={onClose}
                        disabled={saving}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className="sale-edit-save"
                        onClick={handleSave}
                        disabled={saving || !selectedMethod || selectedMethod === MIXED_METHOD || selectedMethod === initialMethod}
                    >
                        {saving ? 'Guardando...' : 'Guardar Cambios'}
                    </button>
                </footer>
            </section>
        </div>
    );
}
