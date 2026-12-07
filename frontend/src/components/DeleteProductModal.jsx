import React, { useState, useEffect, useRef } from 'react';
import { Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { productRepository } from '../services/productRepository';

const DeleteProductModal = ({ isOpen, onClose, product, onDeleted }) => {
    const [deleting, setDeleting] = useState(false);
    const mouseDownInside = useRef(false);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e) => {
            if (e.key === 'Escape' && !deleting) {
                onClose();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, deleting, onClose]);

    if (!isOpen || !product) return null;

    const handleConfirmDelete = async () => {
        if (deleting) return;
        setDeleting(true);
        try {
            await productRepository.remove(product.id);
            toast.success(`"${product.nombre}" eliminado del catálogo`);
            onDeleted?.(product);
            onClose();
        } catch (err) {
            toast.error(err.message || 'No se pudo eliminar el producto');
        } finally {
            setDeleting(false);
        }
    };

    const priceUsd = ((Number(product.precio_venta_usd_centavos) || 0) / 100).toFixed(2);

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-product-title"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) mouseDownInside.current = false;
            }}
            onClick={(e) => {
                if (e.target === e.currentTarget && !mouseDownInside.current && !deleting) {
                    onClose();
                }
                mouseDownInside.current = false;
            }}
            style={{
                position: 'fixed',
                inset: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.58)',
                backdropFilter: 'blur(3px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
                zIndex: 1200,
            }}
        >
            <div
                onMouseDown={() => {
                    mouseDownInside.current = true;
                }}
                style={{
                    width: '100%',
                    maxWidth: '390px',
                    backgroundColor: '#ffffff',
                    borderRadius: '1.125rem',
                    padding: '1.5rem',
                    boxShadow: '0 24px 48px -12px rgba(15, 23, 42, 0.28)',
                    border: '1px solid #f1f5f9',
                    textAlign: 'center',
                }}
            >
                {/* Ícono */}
                <div
                    style={{
                        width: '54px',
                        height: '54px',
                        borderRadius: '999px',
                        backgroundColor: '#fff1f2',
                        border: '1px solid #fecdd3',
                        color: '#be123c',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 0.9rem',
                    }}
                >
                    <Trash2 size={24} strokeWidth={2.2} />
                </div>

                {/* Título */}
                <h2
                    id="delete-product-title"
                    style={{
                        margin: '0 0 0.45rem',
                        fontSize: '1.15rem',
                        fontWeight: 800,
                        color: '#0f172a',
                    }}
                >
                    ¿Eliminar producto?
                </h2>

                {/* Tarjeta resumen del producto */}
                <div
                    style={{
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '0.75rem',
                        padding: '0.7rem 0.85rem',
                        margin: '0.75rem 0',
                        textAlign: 'left',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                    }}
                >
                    <div style={{ minWidth: 0 }}>
                        <div
                            style={{
                                fontSize: '0.92rem',
                                fontWeight: 700,
                                color: '#1e293b',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                            }}
                        >
                            {product.nombre}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.1rem' }}>
                            {product.codigo_barras ? `SKU: ${product.codigo_barras}` : 'Sin código de barras'}
                        </div>
                    </div>
                    <span
                        style={{
                            fontSize: '0.9rem',
                            fontWeight: 800,
                            color: '#2563eb',
                            flexShrink: 0,
                        }}
                    >
                        ${priceUsd}
                    </span>
                </div>

                {/* Mensaje informativo */}
                <p
                    style={{
                        margin: '0 0 1.25rem',
                        fontSize: '0.82rem',
                        lineHeight: 1.45,
                        color: '#64748b',
                    }}
                >
                    Dejará de aparecer en el catálogo y en el punto de venta. Las ventas anteriores se conservarán.
                </p>

                {/* Botones apilados verticalmente: Eliminar arriba, Cancelar abajo */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                    <button
                        type="button"
                        onClick={handleConfirmDelete}
                        disabled={deleting}
                        style={{
                            width: '100%',
                            padding: '0.82rem 1rem',
                            borderRadius: '0.75rem',
                            border: 'none',
                            backgroundColor: '#be123c',
                            color: '#ffffff',
                            fontSize: '0.92rem',
                            fontWeight: 700,
                            cursor: deleting ? 'not-allowed' : 'pointer',
                            opacity: deleting ? 0.78 : 1,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.45rem',
                            boxShadow: '0 4px 12px rgba(190, 18, 60, 0.25)',
                            transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={(e) => {
                            if (!deleting) e.currentTarget.style.backgroundColor = '#9f1239';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#be123c';
                        }}
                    >
                        {deleting ? (
                            <>
                                <Loader2 size={17} style={{ animation: 'spin 1s linear infinite' }} />
                                Eliminando...
                            </>
                        ) : (
                            'Eliminar producto'
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={deleting}
                        autoFocus
                        style={{
                            width: '100%',
                            padding: '0.8rem 1rem',
                            borderRadius: '0.75rem',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#ffffff',
                            color: '#334155',
                            fontSize: '0.92rem',
                            fontWeight: 700,
                            cursor: deleting ? 'not-allowed' : 'pointer',
                            transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={(e) => {
                            if (!deleting) e.currentTarget.style.backgroundColor = '#f8fafc';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#ffffff';
                        }}
                    >
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    );
};

export default DeleteProductModal;
