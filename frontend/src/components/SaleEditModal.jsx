import { useEffect, useState } from 'react';
import { LockKeyhole, Package, Shuffle, X } from 'lucide-react';
import { formatBs } from '../utils/formatters';
import { PAYMENT_METHODS } from '../utils/paymentMethods';
import './SaleEditModal.css';

const MIXED_METHOD = 'pago_mixto';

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

                    <section className="sale-edit-products" aria-labelledby="sale-edit-products-title">
                        <div className="sale-edit-products__heading">
                            <Package size={17} />
                            <h3 id="sale-edit-products-title">Productos vendidos</h3>
                            <span>{sale.items?.length || 0}</span>
                        </div>
                        {sale.items?.length > 0 ? (
                            <div className="sale-edit-products__list">
                                {sale.items.map((item, index) => (
                                    <div className="sale-edit-product" key={item.id || `${item.producto_id}-${index}`}>
                                        <div className="sale-edit-product__info">
                                            <strong>{item.nombre_producto || 'Producto'}</strong>
                                            <span>Cantidad: {item.cantidad}</span>
                                        </div>
                                        <strong className="sale-edit-product__total">
                                            ${(Number(item.total_usd_centavos || 0) / 100).toFixed(2)}
                                        </strong>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="sale-edit-products__empty">No hay productos registrados en esta venta.</p>
                        )}
                    </section>

                    <div className="sale-edit-method-section">
                        <h3>Método de Pago</h3>
                        <div className="sale-edit-methods">
                            {PAYMENT_METHODS.map(method => {
                                const MethodIcon = method.icon;
                                const isSelected = selectedMethod === method.id;
                                return (
                                <button
                                    key={method.id}
                                    type="button"
                                    className={`sale-edit-method${isSelected ? ' is-selected' : ''}`}
                                    onClick={() => setSelectedMethod(method.id)}
                                    disabled={saving}
                                    aria-pressed={isSelected}
                                    style={{
                                        borderColor: isSelected ? method.color : '#e2e8f0',
                                        backgroundColor: isSelected ? `${method.color}15` : 'white',
                                        color: isSelected ? method.color : '#374151',
                                    }}
                                >
                                    <MethodIcon size={16} color={method.color} />
                                    <span>{method.label}</span>
                                </button>
                                );
                            })}
                            <button
                                type="button"
                                className={`sale-edit-method${selectedMethod === MIXED_METHOD ? ' is-selected' : ''}`}
                                onClick={() => hasMixedPayment && setSelectedMethod(MIXED_METHOD)}
                                disabled={saving || !hasMixedPayment}
                                aria-pressed={selectedMethod === MIXED_METHOD}
                                style={{
                                    borderColor: selectedMethod === MIXED_METHOD ? '#f59e0b' : '#e2e8f0',
                                    backgroundColor: selectedMethod === MIXED_METHOD ? '#fffbeb' : 'white',
                                    color: selectedMethod === MIXED_METHOD ? '#f59e0b' : '#374151',
                                }}
                            >
                                <Shuffle size={16} color="#f59e0b" />
                                <span>Pago Mixto</span>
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
