import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Minus, Trash2, ShoppingCart, X, Package, Tag, Coffee, Box, Star, AlertTriangle, Clock, ChevronRight, ChevronLeft, GripVertical, Sparkles, ArrowUpToLine, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import CheckoutModal from '../components/CheckoutModal';
import PwaInstallBanner from '../components/PwaInstallBanner';
import { productRepository } from '../services/productRepository';
import { currencyRepository } from '../services/currencyRepository';
import { settingsRepository } from '../services/settingsRepository';
import { backupService } from '../services/backupService';
import { useIsMobile } from '../hooks/useIsMobile';
import { formatBs } from '../utils/formatters';

const POS = () => {
    const isMobile = useIsMobile(768);
    const isTablet = useIsMobile(1024);
    const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
    const [cartDragY, setCartDragY] = useState(0);
    const cartTouchStartY = useRef(null);
    const cartItemsRef = useRef(null);
    const [products, setProducts] = useState([]);
    const [cart, setCart] = useState([]);
    const [productForOptions, setProductForOptions] = useState(null);
    const [optionQuantities, setOptionQuantities] = useState({});
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(false);
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
    const [tasaBcv, setTasaBcv] = useState(0);
    const [rateInfo, setRateInfo] = useState(null);
    const [catalogOrderMode, setCatalogOrderMode] = useState('auto_top');
    const [isReorderMode, setIsReorderMode] = useState(false);
    const [draggingProductId, setDraggingProductId] = useState(null);
    const [pressingProductId, setPressingProductId] = useState(null);
    const [contextMenu, setContextMenu] = useState(null);
    const longPressTimerRef = useRef(null);
    const pressFeedbackTimerRef = useRef(null);
    const touchStartPosRef = useRef(null);
    const justEnteredReorderRef = useRef(false);
    const productsRef = useRef([]);
    const [posConfig, setPosConfig] = useState({
        icon: 'ShoppingCart',
        bg: '#eff6ff',
        iconColor: '#3b82f6',
        useImage: false,
        image: ''
    });
    const [hapticConfig, setHapticConfig] = useState({ enabled: true, duration: 'normal' });
    const searchRef = useRef(null);

    const triggerProductVibration = () => {
        if (!isMobile || !hapticConfig.enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
        const durations = { breve: 15, normal: 30, larga: 50 };
        navigator.vibrate(durations[hapticConfig.duration] || durations.normal);
    };

    useEffect(() => {
        productsRef.current = products;
    }, [products]);

    useEffect(() => {
        let isMounted = true;
        const applyHapticConfig = (config = {}) => {
            if (!isMounted) return;
            setHapticConfig({
                enabled: config.pos_vibracion_activa !== false,
                duration: ['breve', 'normal', 'larga'].includes(config.pos_vibracion_duracion)
                    ? config.pos_vibracion_duracion
                    : 'normal',
            });
        };
        const loadHapticConfig = () => {
            settingsRepository.getConfig()
                .then(applyHapticConfig)
                .catch((error) => console.error('No se pudo cargar la configuración de vibración del POS', error));
        };
        const handleConfigUpdated = (event) => {
            if (event.detail) {
                applyHapticConfig(event.detail);
            } else {
                loadHapticConfig();
            }
        };

        loadHapticConfig();
        window.addEventListener('vectra:config-updated', handleConfigUpdated);
        return () => {
            isMounted = false;
            window.removeEventListener('vectra:config-updated', handleConfigUpdated);
        };
    }, []);

    useEffect(() => {
        if (!contextMenu) return;
        const closeMenu = () => setContextMenu(null);
        const onKeyDown = (e) => {
            if (e.key === 'Escape') setContextMenu(null);
        };
        window.addEventListener('click', closeMenu);
        window.addEventListener('keydown', onKeyDown);
        return () => {
            window.removeEventListener('click', closeMenu);
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [contextMenu]);

    useEffect(() => {
        fetchProducts('');
        fetchRate();

        const savedIcon = localStorage.getItem('pos_product_icon') || 'ShoppingCart';
        const savedBg = localStorage.getItem('pos_product_bg') || '#eff6ff';
        const savedIconColor = localStorage.getItem('pos_product_icon_color') || '#3b82f6';
        const savedUseImage = localStorage.getItem('pos_product_use_image') === 'true';
        const savedImage = localStorage.getItem('pos_product_image') || '';
        setPosConfig({
            icon: savedIcon,
            bg: savedBg,
            iconColor: savedIconColor,
            useImage: savedUseImage,
            image: savedImage
        });

        // Focus en la búsqueda solo en pantallas grandes (no abrir teclado automático en móvil)
        if (window.innerWidth >= 768 && searchRef.current) searchRef.current.focus();

        // Si vuelve el internet o se actualiza la tasa desde otro módulo, refrescar estado
        window.addEventListener('online', fetchRate);
        window.addEventListener('vectra:rate-updated', fetchRate);
        return () => {
            window.removeEventListener('online', fetchRate);
            window.removeEventListener('vectra:rate-updated', fetchRate);
        };
    }, []);

    const fetchRate = async () => {
        try {
            const result = await currencyRepository.ensureUpToDateRate();
            setTasaBcv(result?.tasa || 0);
            setRateInfo(result);
        } catch {
            console.error('No se pudo obtener la tasa BCV local');
        }
    };

    const fetchProducts = async (query) => {
        setLoading(true);
        try {
            const { items, mode } = await productRepository.getPosCatalog(query);
            setProducts(items);
            setCatalogOrderMode(mode);
        } catch (error) {
            console.error(error);
            toast.error('Error cargando productos locales');
        } finally {
            setLoading(false);
        }
    };

    const moveProductInList = (list, fromId, toId) => {
        const fromIdx = list.findIndex((p) => Number(p.id) === Number(fromId));
        const toIdx = list.findIndex((p) => Number(p.id) === Number(toId));
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return list;
        const next = [...list];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return next;
    };

    const persistCurrentOrder = async (orderedList) => {
        try {
            await productRepository.savePosCatalogOrder((orderedList || productsRef.current).map((p) => p.id));
            setCatalogOrderMode('custom');
        } catch (err) {
            console.error('Error guardando orden del catálogo:', err);
        }
    };

    const enterReorderMode = async () => {
        setContextMenu(null);
        if (searchTerm.trim()) {
            setSearchTerm('');
            const { items } = await productRepository.getPosCatalog('');
            setProducts(items);
            productsRef.current = items;
        }
        setIsReorderMode(true);
    };

    const handleMoveToTop = async (product) => {
        setContextMenu(null);
        const { items } = await productRepository.getPosCatalog('');
        const targetIdx = items.findIndex((p) => Number(p.id) === Number(product.id));
        if (targetIdx > 0) {
            const next = [...items];
            const [moved] = next.splice(targetIdx, 1);
            next.unshift(moved);
            await persistCurrentOrder(next);
            if (!searchTerm.trim()) {
                setProducts(next);
            } else {
                await fetchProducts(searchTerm);
            }
        }
        toast.success(`"${product.nombre}" movido al inicio`);
    };

    const handleResetToBestSellers = async () => {
        setContextMenu(null);
        await productRepository.resetPosCatalogOrder();
        await fetchProducts(searchTerm);
        toast.success('Catálogo ordenado por más vendidos');
    };

    const handleMoveStep = async (productId, delta) => {
        const idx = products.findIndex((p) => Number(p.id) === Number(productId));
        const nextIdx = idx + delta;
        if (idx === -1 || nextIdx < 0 || nextIdx >= products.length) return;
        const next = [...products];
        const [moved] = next.splice(idx, 1);
        next.splice(nextIdx, 0, moved);
        setProducts(next);
        await persistCurrentOrder(next);
    };

    const clearLongPressTimers = () => {
        if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
        if (pressFeedbackTimerRef.current) {
            clearTimeout(pressFeedbackTimerRef.current);
            pressFeedbackTimerRef.current = null;
        }
        setPressingProductId(null);
    };

    const handleCardTouchStart = (e, product) => {
        const touch = e.touches?.[0];
        if (!touch) return;
        touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };

        if (isReorderMode) {
            return;
        }

        clearLongPressTimers();
        pressFeedbackTimerRef.current = setTimeout(() => {
            setPressingProductId(product.id);
        }, 450);

        // Mantener presionado ~2.8 segundos para activar Modo Reordenar en teléfono
        longPressTimerRef.current = setTimeout(async () => {
            clearLongPressTimers();
            justEnteredReorderRef.current = true;
            triggerProductVibration();
            await enterReorderMode();
            toast('Modo reordenar activo · Arrastra o usa las flechas', { icon: '↕️', duration: 3500 });
            setTimeout(() => {
                justEnteredReorderRef.current = false;
            }, 450);
        }, 2800);
    };

    const handleCardTouchMove = (e) => {
        const touch = e.touches?.[0];
        if (!touch) return;

        if (!isReorderMode) {
            if (touchStartPosRef.current && longPressTimerRef.current) {
                const dx = touch.clientX - touchStartPosRef.current.x;
                const dy = touch.clientY - touchStartPosRef.current.y;
                if (Math.hypot(dx, dy) > 12) {
                    clearLongPressTimers();
                }
            }
            return;
        }

        if (draggingProductId !== null) {
            e.preventDefault();
            const el = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('[data-reorder-id]');
            const targetId = el ? Number(el.getAttribute('data-reorder-id')) : null;
            if (targetId && targetId !== Number(draggingProductId)) {
                setProducts((prev) => moveProductInList(prev, draggingProductId, targetId));
            }
        }
    };

    const handleCardTouchEnd = async () => {
        clearLongPressTimers();
        if (isReorderMode && draggingProductId !== null) {
            setDraggingProductId(null);
            await persistCurrentOrder(productsRef.current);
        }
    };

    const handleCardContextMenu = (e, product) => {
        if (isMobile) {
            // Evitar menú nativo del navegador durante pulsación larga en teléfono
            e.preventDefault();
            return;
        }
        e.preventDefault();
        setContextMenu({
            x: Math.min(e.clientX, window.innerWidth - 235),
            y: Math.min(e.clientY, window.innerHeight - 175),
            product,
        });
    };

    const handleSearch = (e) => {
        e.preventDefault();
        fetchProducts(searchTerm);
    };

    // Búsqueda en tiempo real (debounced)
    useEffect(() => {
        const timer = setTimeout(() => {
            fetchProducts(searchTerm);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    const addToCart = (product) => {
        if (!product.sin_control_stock && product.stock_actual <= 0) {
            toast.error('Sin stock disponible');
            return;
        }

        triggerProductVibration();

        const options = Array.isArray(product.opciones) ? product.opciones : [];
        if (options.length > 0) {
            setOptionQuantities({});
            setProductForOptions(product);
            return;
        }

        const cartKey = `${product.id}:default`;
        setCart(prev => {
            const existing = prev.find(i => i.cartKey === cartKey);
            const totalProductQuantity = prev
                .filter((item) => Number(item.id) === Number(product.id))
                .reduce((total, item) => total + item.quantity, 0);
            if (!product.sin_control_stock && totalProductQuantity >= product.stock_actual) {
                toast.error(`Stock máximo: ${product.stock_actual}`);
                return prev;
            }
            if (existing) {
                return prev.map(i => i.cartKey === cartKey ? { ...i, quantity: i.quantity + 1 } : i);
            }
            return [...prev, {
                ...product,
                cartKey,
                opcion_nombre: null,
                quantity: 1,
            }];
        });
    };

    const closeProductOptions = () => {
        setProductForOptions(null);
        setOptionQuantities({});
    };

    const changeOptionQuantity = (option, delta) => {
        const currentQuantity = Number(optionQuantities[option.nombre] || 0);
        const nextQuantity = Math.max(0, currentQuantity + delta);
        if (delta > 0 && !productForOptions.sin_control_stock) {
            const alreadyInCart = cart
                .filter((item) => Number(item.id) === Number(productForOptions.id))
                .reduce((total, item) => total + item.quantity, 0);
            const selectedCount = Object.values(optionQuantities)
                .reduce((total, quantity) => total + Number(quantity || 0), 0);
            if (alreadyInCart + selectedCount >= Number(productForOptions.stock_actual || 0)) {
                toast.error(`Stock máximo: ${productForOptions.stock_actual}`);
                return;
            }
        }
        if (delta > 0) triggerProductVibration();
        setOptionQuantities((prev) => ({ ...prev, [option.nombre]: nextQuantity }));
    };

    const confirmProductOptions = () => {
        const product = productForOptions;
        if (!product) return;

        const selectedOptions = product.opciones
            .filter((option) => Number(optionQuantities[option.nombre] || 0) > 0)
            .map((option) => ({
                option,
                quantity: Number(optionQuantities[option.nombre]),
            }));
        const quantityToAdd = selectedOptions.reduce((total, item) => total + item.quantity, 0);
        if (quantityToAdd === 0) return;

        const alreadyInCart = cart
            .filter((item) => Number(item.id) === Number(product.id))
            .reduce((total, item) => total + item.quantity, 0);
        if (!product.sin_control_stock && alreadyInCart + quantityToAdd > Number(product.stock_actual || 0)) {
            toast.error(`Stock máximo: ${product.stock_actual}`);
            return;
        }

        setCart((prev) => {
            const next = [...prev];
            for (const { option, quantity } of selectedOptions) {
                const cartKey = `${product.id}:${option.nombre}`;
                const existingIndex = next.findIndex((item) => item.cartKey === cartKey);
                if (existingIndex >= 0) {
                    next[existingIndex] = {
                        ...next[existingIndex],
                        quantity: next[existingIndex].quantity + quantity,
                    };
                } else {
                    next.push({
                        ...product,
                        cartKey,
                        opcion_nombre: option.nombre,
                        precio_venta_usd_centavos: option.precio_venta_usd_centavos,
                        quantity,
                    });
                }
            }
            return next;
        });
        closeProductOptions();
    };

    const updateQuantity = (cartKey, delta) => {
        setCart(prev => prev.map(item => {
            if (item.cartKey !== cartKey) return item;
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            const otherProductQuantity = prev
                .filter((other) => Number(other.id) === Number(item.id) && other.cartKey !== item.cartKey)
                .reduce((total, other) => total + other.quantity, 0);
            if (!item.sin_control_stock && otherProductQuantity + newQty > item.stock_actual) {
                toast.error(`Stock máximo: ${item.stock_actual}`);
                return item;
            }
            return { ...item, quantity: newQty };
        }).filter(Boolean));
    };

    const updateProductQuantity = (productId, delta) => {
        const productLines = cart.filter((item) => Number(item.id) === Number(productId));
        if (productLines.length === 0) return;
        updateQuantity(productLines[productLines.length - 1].cartKey, delta);
    };

    const removeFromCart = (cartKey) => setCart(prev => prev.filter(i => i.cartKey !== cartKey));

    const clearCart = () => {
        if (cart.length > 0) setIsClearConfirmOpen(true);
    };

    const confirmClearCart = () => {
        setCart([]);
        setIsClearConfirmOpen(false);
    };

    const calculateSubtotal = () => cart.reduce((acc, item) => {
        const precio = (item.precio_venta_usd_centavos || 0) / 100;
        return acc + precio * item.quantity;
    }, 0);

    const calculateIva = () => cart.reduce((acc, item) => {
        if (!item.aplica_iva) return acc;
        const precio = (item.precio_venta_usd_centavos || 0) / 100;
        const subtotal = precio * item.quantity;
        return acc + subtotal * ((item.tasa_iva || 16) / 100);
    }, 0);

    const subtotal = calculateSubtotal();
    const iva = calculateIva();
    const total = subtotal + iva;
    const selectedOptionCount = Object.values(optionQuantities)
        .reduce((sum, quantity) => sum + Number(quantity || 0), 0);
    const selectedOptionTotalUsd = productForOptions
        ? productForOptions.opciones.reduce((sum, option) =>
            sum + (Number(option.precio_venta_usd_centavos || 0) / 100) *
            Number(optionQuantities[option.nombre] || 0), 0)
        : 0;

    const handleCheckoutSuccess = async () => {
        setCart([]);
        setIsMobileCartOpen(false);
        fetchProducts(searchTerm);
        try {
            const autoRes = await backupService.runAutoBackupIfDue();
            if (autoRes?.downloaded) {
                if (autoRes.folderMissing) {
                    toast(`No se encontró "${autoRes.missingFolderName}". Copia descargada normalmente; reconfigura tu carpeta en Ajustes.`, {
                        icon: '⚠️',
                        duration: 6000,
                    });
                } else if (autoRes.directoryPermissionRequired) {
                    toast(`El navegador volvió a pedir acceso a "${autoRes.folderName}". La copia diaria se descargó en Descargas; puedes reactivar el permiso en Ajustes.`, {
                        icon: '⚠️',
                        duration: 7000,
                    });
                } else if (autoRes.method === 'directory') {
                    toast.success(`💾 Copia guardada en ${autoRes.folderName} / ${autoRes.monthFolder}`);
                } else if (autoRes.directoryNotConfigured) {
                    toast((t) => (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                            <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0f172a' }}>
                                💾 Copia diaria descargada. ¿Quieres guardarla automáticamente en una carpeta por mes?
                            </span>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        toast.dismiss(t.id);
                                        try {
                                            const picked = await backupService.selectBackupDirectory();
                                            if (!picked?.cancelled) {
                                                const retry = await backupService.exportBackup();
                                                if (retry?.method === 'directory') {
                                                    toast.success(`💾 Guardado en ${retry.folderName} / ${retry.monthFolder}`);
                                                }
                                            }
                                        } catch (err) {
                                            toast.error(err.message || 'No se pudo configurar la carpeta');
                                        }
                                    }}
                                    style={{
                                        padding: '0.32rem 0.65rem',
                                        borderRadius: '0.45rem',
                                        border: 'none',
                                        backgroundColor: '#2563eb',
                                        color: 'white',
                                        fontSize: '0.76rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Elegir carpeta ahora
                                </button>
                                <button
                                    type="button"
                                    onClick={() => toast.dismiss(t.id)}
                                    style={{
                                        padding: '0.32rem 0.55rem',
                                        borderRadius: '0.45rem',
                                        border: '1px solid #cbd5e1',
                                        backgroundColor: 'white',
                                        color: '#475569',
                                        fontSize: '0.76rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Luego
                                </button>
                            </div>
                        </div>
                    ), { duration: 9000 });
                } else {
                    toast.success('💾 Copia de seguridad diaria descargada automáticamente (.json)');
                }
            } else if (autoRes?.needsPermission) {
                toast((t) => (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.83rem', color: '#0f172a' }}>
                            Confirma para guardar la copia de hoy en <strong>{autoRes.folderName}</strong>.
                        </span>
                        <button
                            type="button"
                            onClick={async () => {
                                toast.dismiss(t.id);
                                try {
                                    const retry = await backupService.exportBackup();
                                    if (retry?.method === 'directory') {
                                        toast.success(`💾 Copia guardada en ${retry.folderName} / ${retry.monthFolder}`);
                                    }
                                } catch (err) {
                                    toast.error(err.message || 'No se pudo guardar en la carpeta');
                                }
                            }}
                            style={{
                                padding: '0.35rem 0.7rem',
                                borderRadius: '0.45rem',
                                border: 'none',
                                backgroundColor: '#2563eb',
                                color: 'white',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            Okay, guardar
                        </button>
                    </div>
                ), { duration: 10000 });
            }
        } catch {
            // Nunca bloquear la venta si falla la descarga automática
        }
    };

    const iconsMap = { ShoppingCart, Package, Tag, Coffee, Box, Star };
    const ProductIcon = iconsMap[posConfig.icon] || ShoppingCart;
    const totalItemsCount = cart.reduce((a, i) => a + i.quantity, 0);

    const handleCartTouchStart = (e) => {
        if (!isMobile) return;
        const listEl = cartItemsRef.current;
        const atTop = !listEl || listEl.scrollTop <= 0;
        const touchedList = listEl && listEl.contains(e.target);
        if (!touchedList || atTop) {
            cartTouchStartY.current = e.touches[0].clientY;
        } else {
            cartTouchStartY.current = null;
        }
    };

    const handleCartTouchMove = (e) => {
        if (!isMobile || cartTouchStartY.current === null) return;
        const deltaY = e.touches[0].clientY - cartTouchStartY.current;
        if (deltaY > 0) {
            setCartDragY(deltaY);
        }
    };

    const handleCartTouchEnd = () => {
        if (!isMobile) return;
        if (cartDragY > 70) {
            setIsMobileCartOpen(false);
        }
        setCartDragY(0);
        cartTouchStartY.current = null;
    };

    const renderCartPanel = () => (
        <div
            onTouchStart={handleCartTouchStart}
            onTouchMove={handleCartTouchMove}
            onTouchEnd={handleCartTouchEnd}
            style={{
                backgroundColor: 'white',
                borderRadius: isMobile ? '1.25rem 1.25rem 0 0' : '1rem',
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                display: 'flex', flexDirection: 'column', overflow: 'hidden',
                height: isMobile ? '85dvh' : '100%',
                width: '100%',
                overscrollBehaviorY: 'contain',
                transform: isMobile && cartDragY > 0 ? `translateY(${cartDragY}px)` : undefined,
                transition: cartDragY === 0 ? 'transform 0.2s ease-out' : 'none',
            }}
        >
            {/* Indicador visual para deslizar hacia abajo en móvil */}
            {isMobile && (
                <div style={{ paddingTop: '0.625rem', display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                    <div style={{ width: '42px', height: '4px', borderRadius: '999px', backgroundColor: '#cbd5e1' }} />
                </div>
            )}

            {/* Header del carrito */}
            <div style={{ padding: isMobile ? '0.625rem 1.25rem 0.875rem' : '1rem 1.25rem', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShoppingCart size={20} color="#2563eb" />
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>Carrito</span>
                    {cart.length > 0 && (
                        <span style={{ backgroundColor: '#2563eb', color: 'white', borderRadius: '50%', width: '22px', height: '22px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.75rem', fontWeight: 700 }}>
                            {totalItemsCount}
                        </span>
                    )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {cart.length > 0 && (
                        <button onClick={clearCart} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600 }}>
                            Limpiar
                        </button>
                    )}
                    {isMobile && (
                        <button
                            onClick={() => setIsMobileCartOpen(false)}
                            style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '30px', height: '30px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#475569' }}
                            aria-label="Cerrar carrito"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>
            </div>

            {/* Items del carrito */}
            <div ref={cartItemsRef} className="light-scroll" style={{ flex: 1, overflowY: 'auto', padding: '0.75rem', overscrollBehaviorY: 'contain' }}>
                {cart.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: '#cbd5e1' }}>
                        <ShoppingCart size={40} style={{ marginBottom: '0.75rem' }} />
                        <p style={{ fontSize: '0.875rem' }}>El carrito está vacío</p>
                        <p style={{ fontSize: '0.75rem' }}>Toca un producto para agregar</p>
                    </div>
                ) : cart.map(item => {
                    const precio = (item.precio_venta_usd_centavos || 0) / 100;
                    const subtotalItem = precio * item.quantity;
                    return (
                        <div key={item.cartKey} style={{
                            display: 'flex', gap: '0.625rem', alignItems: 'center',
                            padding: '0.625rem', marginBottom: '0.5rem',
                            backgroundColor: '#f8fafc', borderRadius: '0.5rem'
                        }}>
                            <div style={{
                                width: '42px', height: '42px', borderRadius: '0.5rem',
                                overflow: 'hidden', flexShrink: 0,
                                backgroundColor: item.imagen || (posConfig.useImage && posConfig.image) ? 'transparent' : posConfig.bg,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                border: '1px solid #e2e8f0'
                            }}>
                                {item.imagen ? (
                                    <img
                                        src={item.imagen}
                                        alt={item.nombre}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                ) : posConfig.useImage && posConfig.image ? (
                                    <img
                                        src={posConfig.image}
                                        alt={item.nombre}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                ) : (
                                    <ProductIcon size={18} color={posConfig.iconColor} />
                                )}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ fontSize: isMobile ? '0.9rem' : '0.8rem', fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {item.nombre}
                                </p>
                                {item.opcion_nombre && (
                                    <p style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.1rem' }}>
                                        {item.opcion_nombre}
                                    </p>
                                )}
                                <p style={{ fontSize: isMobile ? '0.95rem' : '0.75rem', color: '#475569', marginTop: '0.1rem' }}>
                                    ${precio.toFixed(2)} × {item.quantity} = <strong style={{ color: '#1e293b' }}>${subtotalItem.toFixed(2)}</strong>
                                </p>
                                {tasaBcv > 0 && (
                                    <p style={{ fontSize: isMobile ? '1rem' : '0.7rem', color: '#16a34a', fontWeight: 700, marginTop: '0.1rem' }}>
                                        Bs. {formatBs(subtotalItem * tasaBcv)}
                                    </p>
                                )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}>
                                <button
                                    onClick={() => updateQuantity(item.cartKey, -1)}
                                    style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: '#e2e8f0', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                >
                                    <Minus size={12} />
                                </button>
                                <span style={{ fontSize: '0.875rem', fontWeight: 700, minWidth: '24px', textAlign: 'center' }}>{item.quantity}</span>
                                <button
                                    onClick={() => updateQuantity(item.cartKey, 1)}
                                    style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: '#e2e8f0', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                >
                                    <Plus size={12} />
                                </button>
                                <button
                                    onClick={() => removeFromCart(item.cartKey)}
                                    style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: '#fee2e2', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: '0.25rem' }}
                                >
                                    <X size={12} color="#ef4444" />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Totales y botón de cobro */}
            <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid #f1f5f9', paddingBottom: isMobile ? 'calc(1rem + env(safe-area-inset-bottom, 0px))' : '1rem' }}>
                <div style={{ marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: isMobile ? '0.925rem' : '0.875rem', color: '#64748b', marginBottom: '0.25rem' }}>
                        <span>Subtotal:</span>
                        <span>${subtotal.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: isMobile ? '0.925rem' : '0.875rem', color: '#64748b', marginBottom: '0.5rem' }}>
                        <span>IVA (16%):</span>
                        <span>${iva.toFixed(2)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontWeight: 700, fontSize: isMobile ? '1.5rem' : '1.25rem', color: '#1e293b', paddingTop: '0.5rem', borderTop: '2px solid #f1f5f9' }}>
                        <span style={{ fontSize: isMobile ? '1.125rem' : '1.25rem' }}>Total USD:</span>
                        <span style={{ color: '#2563eb' }}>${total.toFixed(2)}</span>
                    </div>
                    {tasaBcv > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.25rem', marginTop: '0.35rem' }}>
                            <span style={{ fontSize: isMobile ? '0.9rem' : '0.8rem', color: '#64748b', fontWeight: 600 }}>
                                Total Bs. (×{formatBs(tasaBcv)}):
                            </span>
                            <span style={{ fontSize: isMobile ? '1.45rem' : '0.85rem', fontWeight: 800, color: '#16a34a', lineHeight: 1.15 }}>
                                Bs. {formatBs(total * tasaBcv)}
                            </span>
                        </div>
                    )}
                </div>
                <button
                    onClick={() => {
                        setIsMobileCartOpen(false);
                        setIsCheckoutOpen(true);
                    }}
                    disabled={cart.length === 0}
                    style={{
                        width: '100%', padding: '1rem',
                        backgroundColor: cart.length === 0 ? '#e2e8f0' : '#2563eb',
                        color: cart.length === 0 ? '#94a3b8' : 'white',
                        border: 'none', borderRadius: '0.75rem',
                        fontSize: '1rem', fontWeight: 700, cursor: cart.length === 0 ? 'not-allowed' : 'pointer',
                        transition: 'background-color 0.15s'
                    }}
                >
                    Cobrar ${total.toFixed(2)}
                </button>
            </div>
        </div>
    );

    return (
        <div style={{
            display: isMobile ? 'flex' : 'grid',
            flexDirection: isMobile ? 'column' : undefined,
            gridTemplateColumns: isMobile ? undefined : (isTablet ? '1fr 310px' : '1fr 380px'),
            gap: isMobile ? '1rem' : '1.5rem',
            height: isMobile ? 'auto' : 'calc(100vh - 4rem)',
            paddingBottom: isMobile && cart.length > 0 ? '5rem' : 0,
        }}>

            {/* ─────────── PANEL IZQUIERDO: Productos ─────────── */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem', overflow: isMobile ? 'visible' : 'hidden' }}>
                {/* Header compacto del POS */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0 }}>
                        <div style={{
                            width: '38px', height: '38px', borderRadius: '0.75rem',
                            overflow: 'hidden', flexShrink: 0,
                            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.12)',
                        }}>
                            <img
                                src="/icons/icon-192.png"
                                alt="Vectra POS"
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                        </div>
                        <div style={{ minWidth: 0 }}>
                            <h1 className="page-title" style={{ margin: 0, fontSize: '1.15rem', lineHeight: 1.2 }}>
                                Punto de Venta
                            </h1>
                            <Link
                                to="/currency"
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                                    fontSize: '0.75rem', color: '#64748b', textDecoration: 'none', marginTop: '0.1rem'
                                }}
                            >
                                <span style={{
                                    width: '7px', height: '7px', borderRadius: '50%',
                                    backgroundColor: tasaBcv > 0 ? '#16a34a' : '#ef4444',
                                    display: 'inline-block', flexShrink: 0
                                }} />
                                <span>
                                    {tasaBcv > 0 ? (
                                        <>Tasa: <strong style={{ color: '#0f172a' }}>Bs. {formatBs(tasaBcv)}</strong></>
                                    ) : (
                                        <strong style={{ color: '#dc2626' }}>Configurar tasa BCV</strong>
                                    )}
                                </span>
                            </Link>
                        </div>
                    </div>
                    <Link
                        to="/sales"
                        title="Historial de Ventas"
                        style={{
                            width: '36px', height: '36px', borderRadius: '50%',
                            backgroundColor: 'white', border: '1px solid #e2e8f0',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: '#475569', flexShrink: 0,
                            boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                        }}
                    >
                        <Clock size={18} />
                    </Link>
                </div>

                {/* Alerta de tasa BCV desactualizada o sin conexión */}
                {rateInfo && (rateInfo.tasa <= 0 || !rateInfo.isUsableForToday || rateInfo.syncFailed) && (
                    <Link
                        to="/currency"
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.625rem',
                            padding: '0.625rem 0.875rem',
                            borderRadius: '0.75rem',
                            backgroundColor: rateInfo.tasa <= 0 ? '#fef2f2' : '#fffbeb',
                            border: `1px solid ${rateInfo.tasa <= 0 ? '#fecaca' : '#fde68a'}`,
                            color: rateInfo.tasa <= 0 ? '#b91c1c' : '#92400e',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            textDecoration: 'none',
                            lineHeight: 1.35,
                        }}
                    >
                        <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                        <span>
                            {rateInfo.tasa <= 0
                                ? 'No hay tasa BCV guardada. Toca aquí para ingresarla manualmente.'
                                : !rateInfo.isUsableForToday
                                    ? `Tasa BCV desactualizada (usando Bs. ${formatBs(rateInfo.tasa)} del ${rateInfo.fecha ? new Date(rateInfo.fecha + 'T12:00:00').toLocaleDateString('es-VE') : 'fecha anterior'}). Toca aquí para actualizarla manualmente.`
                                    : `No se pudo verificar la tasa BCV online (usando Bs. ${formatBs(rateInfo.tasa)}). Toca aquí si deseas ajustarla manualmente.`
                            }
                        </span>
                    </Link>
                )}

                {/* Barra de búsqueda */}
                <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.5rem' }}>
                    <div style={{ position: 'relative', flex: 1 }}>
                        <Search size={18} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        <input
                            ref={searchRef}
                            type="text"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            placeholder="Buscar por nombre o código de barras..."
                            style={{
                                width: '100%',
                                padding: searchTerm ? '0.75rem 2.5rem 0.75rem 2.6rem' : '0.75rem 0.875rem 0.75rem 2.6rem',
                                border: '1px solid #e2e8f0', borderRadius: '0.875rem',
                                backgroundColor: 'white',
                                fontSize: '0.9rem', outline: 'none',
                                boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                                boxSizing: 'border-box'
                            }}
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                style={{
                                    position: 'absolute', right: '0.625rem', top: '50%', transform: 'translateY(-50%)',
                                    background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer',
                                    display: 'flex', padding: '0.25rem'
                                }}
                                aria-label="Limpiar búsqueda"
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                </form>

                <PwaInstallBanner />

                {/* Encabezado de catálogo */}
                {isReorderMode ? (
                    <div style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        flexWrap: 'wrap', gap: '0.5rem',
                        padding: '0.55rem 0.75rem', borderRadius: '0.75rem',
                        backgroundColor: '#eff6ff', border: '1px solid #bfdbfe',
                    }}>
                        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1d4ed8', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <GripVertical size={15} />
                            Modo reordenar · Arrastra las tarjetas o usa ‹ ›
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <button
                                type="button"
                                onClick={handleResetToBestSellers}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                                    padding: '0.35rem 0.65rem', borderRadius: '0.5rem',
                                    backgroundColor: 'white', border: '1px solid #bfdbfe',
                                    color: '#1e40af', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                                }}
                            >
                                <Sparkles size={13} /> Más vendidos
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await persistCurrentOrder(productsRef.current);
                                    setIsReorderMode(false);
                                    toast.success('Orden del catálogo guardado');
                                }}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '0.3rem',
                                    padding: '0.35rem 0.75rem', borderRadius: '0.5rem',
                                    backgroundColor: '#2563eb', color: 'white',
                                    fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                                }}
                            >
                                <Check size={13} /> Listo
                            </button>
                        </div>
                    </div>
                ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.125rem', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.05em', color: '#64748b', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                            Catálogo ({products.length} {products.length === 1 ? 'item' : 'items'})
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#94a3b8', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            {isMobile
                                ? 'Mantén 3s para ordenar'
                                : `${catalogOrderMode === 'auto_top' ? 'Más vendidos primero' : 'Orden personalizado'} · Clic der. para ordenar`}
                        </span>
                    </div>
                )}

                {/* Grid de Productos */}
                <div className="light-scroll" style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(165px, 1fr))',
                    gap: '0.75rem',
                    overflowY: isMobile ? 'visible' : 'auto',
                    paddingTop: '0.375rem',
                    paddingRight: '0.375rem',
                    paddingBottom: '0.5rem'
                }}>
                    {products.map((product, productIndex) => {
                        const qtyInCart = cart
                            .filter((item) => Number(item.id) === Number(product.id))
                            .reduce((total, item) => total + item.quantity, 0);
                        const productOptions = Array.isArray(product.opciones) ? product.opciones : [];
                        const startingPrice = productOptions.length > 0
                            ? Math.min(...productOptions.map((option) => Number(option.precio_venta_usd_centavos || 0)))
                            : Number(product.precio_venta_usd_centavos || 0);
                        const isOutOfStock = !product.sin_control_stock && product.stock_actual <= 0;
                        const isLowStock = !product.sin_control_stock && !isOutOfStock && product.stock_actual <= product.stock_minimo;
                        const hasPhoto = Boolean(product.imagen || (posConfig.useImage && posConfig.image));
                        const isDragging = Number(draggingProductId) === Number(product.id);
                        const isPressing = Number(pressingProductId) === Number(product.id);

                        return (
                            <div
                                key={product.id}
                                data-reorder-id={product.id}
                                draggable={isReorderMode && !isMobile}
                                onDragStart={() => {
                                    if (!isReorderMode) return;
                                    setDraggingProductId(product.id);
                                }}
                                onDragOver={(e) => {
                                    if (!isReorderMode || draggingProductId === null) return;
                                    e.preventDefault();
                                    if (Number(draggingProductId) !== Number(product.id)) {
                                        setProducts((prev) => moveProductInList(prev, draggingProductId, product.id));
                                    }
                                }}
                                onDragEnd={async () => {
                                    if (!isReorderMode) return;
                                    setDraggingProductId(null);
                                    await persistCurrentOrder(productsRef.current);
                                }}
                                onTouchStart={(e) => handleCardTouchStart(e, product)}
                                onTouchMove={handleCardTouchMove}
                                onTouchEnd={handleCardTouchEnd}
                                onTouchCancel={clearLongPressTimers}
                                onContextMenu={(e) => handleCardContextMenu(e, product)}
                                onClick={() => {
                                    if (justEnteredReorderRef.current) return;
                                    if (isReorderMode) return;
                                    addToCart(product);
                                }}
                                style={{
                                    position: 'relative',
                                    backgroundColor: 'white', borderRadius: '1rem',
                                    padding: '0.75rem',
                                    cursor: isReorderMode ? 'grab' : (!isOutOfStock ? 'pointer' : 'not-allowed'),
                                    border: isDragging
                                        ? '2px dashed #2563eb'
                                        : isPressing
                                            ? '2px solid #f59e0b'
                                            : isReorderMode
                                                ? '1.5px solid #93c5fd'
                                                : '1px solid #e2e8f0',
                                    transition: 'transform 0.15s, border-color 0.15s, box-shadow 0.15s',
                                    transform: isPressing ? 'scale(0.97)' : isDragging ? 'scale(1.02)' : 'scale(1)',
                                    opacity: isDragging ? 0.8 : (!isReorderMode && isOutOfStock) ? 0.5 : 1,
                                    boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    userSelect: 'none',
                                    WebkitUserSelect: 'none',
                                    WebkitTouchCallout: 'none',
                                    WebkitTapHighlightColor: 'transparent',
                                }}
                            >
                                {/* Badge de posición y handle de arrastre SOLO en Modo Reordenar */}
                                {isReorderMode && (
                                    <div
                                        onTouchStart={(e) => {
                                            e.stopPropagation();
                                            setDraggingProductId(product.id);
                                        }}
                                        style={{
                                            position: 'absolute',
                                            top: '6px',
                                            left: '6px',
                                            zIndex: 3,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.2rem',
                                            padding: '0.2rem 0.45rem',
                                            borderRadius: '0.5rem',
                                            backgroundColor: 'rgba(15, 23, 42, 0.82)',
                                            color: 'white',
                                            fontSize: '0.7rem',
                                            fontWeight: 700,
                                            touchAction: 'none',
                                            cursor: 'grab',
                                        }}
                                    >
                                        <GripVertical size={12} />
                                        #{productIndex + 1}
                                    </div>
                                )}

                                {/* Badge de cantidad en esquina superior derecha */}
                                {!isReorderMode && qtyInCart > 0 && (
                                    <div style={{
                                        position: 'absolute',
                                        top: isMobile ? '-8px' : '0.5rem',
                                        right: isMobile ? '-8px' : '0.5rem',
                                        minWidth: isMobile ? '24px' : '26px',
                                        height: isMobile ? '24px' : '26px',
                                        padding: isMobile ? '0 6px' : (qtyInCart > 9 ? '0 6px' : '0'),
                                        borderRadius: '999px',
                                        backgroundColor: '#2563eb',
                                        color: 'white',
                                        fontSize: '0.75rem',
                                        fontWeight: 800,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxShadow: '0 2px 6px rgba(37, 99, 235, 0.4)',
                                        zIndex: 2,
                                    }}>
                                        {qtyInCart}
                                    </div>
                                )}

                                <div>
                                    {/* Ícono / color placeholder u Opcion de Imagen */}
                                    <div
                                        onTouchStart={(e) => {
                                            if (isReorderMode) {
                                                e.stopPropagation();
                                                setDraggingProductId(product.id);
                                            }
                                        }}
                                        style={{
                                            height: '92px', borderRadius: '0.75rem', marginBottom: '0.625rem',
                                            backgroundColor: isOutOfStock ? '#f1f5f9' : (hasPhoto ? 'transparent' : posConfig.bg),
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                            overflow: 'hidden',
                                            transition: 'all 0.2s ease',
                                            border: '1px solid #f1f5f9',
                                            touchAction: isReorderMode ? 'none' : 'auto',
                                        }}
                                    >
                                        {product.imagen ? (
                                            <img
                                                src={product.imagen}
                                                alt={product.nombre}
                                                draggable={false}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                                            />
                                        ) : isOutOfStock ? (
                                            <ProductIcon size={26} color="#cbd5e1" />
                                        ) : posConfig.useImage && posConfig.image ? (
                                            <img
                                                src={posConfig.image}
                                                alt={product.nombre}
                                                draggable={false}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                                            />
                                        ) : (
                                            <div style={{
                                                width: '44px', height: '44px', borderRadius: '0.75rem',
                                                backgroundColor: 'white',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06)'
                                            }}>
                                                <ProductIcon size={22} color={posConfig.iconColor} />
                                            </div>
                                        )}
                                    </div>

                                    <p style={{
                                        fontSize: '0.875rem', fontWeight: 700, color: '#0f172a',
                                        marginBottom: '0.3rem', lineHeight: 1.25,
                                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden'
                                    }}>
                                        {product.nombre}
                                    </p>

                                    {/* Precio USD + Bs en la misma línea */}
                                    <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', gap: productOptions.length > 0 ? '0.2rem' : '0.35rem', marginBottom: '0.25rem' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: '0.15rem', fontSize: productOptions.length > 0 ? '0.9rem' : '1rem', fontWeight: 800, color: '#2563eb' }}>
                                            {productOptions.length > 0 && (
                                                <span style={{ fontSize: '0.58rem', fontWeight: 600, color: '#64748b' }}>
                                                    Desde
                                                </span>
                                            )}
                                            ${(startingPrice / 100).toFixed(2)}
                                        </span>
                                        {tasaBcv > 0 && (
                                            <span style={{ fontSize: productOptions.length > 0 ? '0.64rem' : '0.72rem', fontWeight: 600, color: '#16a34a' }}>
                                                Bs. {formatBs((startingPrice / 100) * tasaBcv)}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Fila inferior: Stock + Stepper / Botón + */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
                                    {product.sin_control_stock ? (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', fontWeight: 600, color: '#16a34a' }}>
                                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#16a34a', display: 'inline-block' }} />
                                            Disponible
                                        </span>
                                    ) : isLowStock ? (
                                        <span style={{
                                            fontSize: '0.7rem', fontWeight: 700,
                                            padding: '0.15rem 0.45rem', borderRadius: '0.375rem',
                                            backgroundColor: '#fef3c7', color: '#b45309'
                                        }}>
                                            Stock: {product.stock_actual}
                                        </span>
                                    ) : (
                                        <span style={{ fontSize: '0.72rem', color: isOutOfStock ? '#ef4444' : '#64748b', fontWeight: 500 }}>
                                            {isOutOfStock ? 'Agotado' : `Stock: ${product.stock_actual}`}
                                        </span>
                                    )}

                                    {isReorderMode ? (
                                        <div
                                            onClick={(e) => e.stopPropagation()}
                                            style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}
                                        >
                                            <button
                                                type="button"
                                                disabled={productIndex === 0}
                                                onClick={() => handleMoveStep(product.id, -1)}
                                                style={{
                                                    width: '26px', height: '26px', borderRadius: '0.45rem',
                                                    backgroundColor: '#f1f5f9',
                                                    color: productIndex === 0 ? '#cbd5e1' : '#334155',
                                                    border: '1px solid #e2e8f0',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    cursor: productIndex === 0 ? 'not-allowed' : 'pointer',
                                                }}
                                                aria-label="Mover antes"
                                            >
                                                <ChevronLeft size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={productIndex === products.length - 1}
                                                onClick={() => handleMoveStep(product.id, 1)}
                                                style={{
                                                    width: '26px', height: '26px', borderRadius: '0.45rem',
                                                    backgroundColor: '#f1f5f9',
                                                    color: productIndex === products.length - 1 ? '#cbd5e1' : '#334155',
                                                    border: '1px solid #e2e8f0',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                    cursor: productIndex === products.length - 1 ? 'not-allowed' : 'pointer',
                                                }}
                                                aria-label="Mover después"
                                            >
                                                <ChevronRight size={14} />
                                            </button>
                                        </div>
                                    ) : qtyInCart > 0 ? (
                                        <div
                                            onClick={e => e.stopPropagation()}
                                            style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0 }}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => updateProductQuantity(product.id, -1)}
                                                style={{
                                                    width: '24px', height: '24px', borderRadius: '0.4rem',
                                                    backgroundColor: '#f1f5f9', color: '#334155',
                                                    border: '1px solid #e2e8f0',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                                                }}
                                                aria-label="Restar"
                                            >
                                                <Minus size={12} />
                                            </button>
                                            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0f172a', minWidth: '16px', textAlign: 'center' }}>
                                                {qtyInCart}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => addToCart(product)}
                                                style={{
                                                    width: '24px', height: '24px', borderRadius: '0.4rem',
                                                    backgroundColor: '#2563eb', color: 'white',
                                                    border: 'none',
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer'
                                                }}
                                                aria-label="Sumar"
                                            >
                                                <Plus size={12} />
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); addToCart(product); }}
                                            disabled={isOutOfStock}
                                            style={{
                                                width: '28px', height: '28px', borderRadius: '0.5rem',
                                                backgroundColor: '#f8fafc', color: isOutOfStock ? '#cbd5e1' : '#475569',
                                                border: '1px solid #e2e8f0',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                cursor: isOutOfStock ? 'not-allowed' : 'pointer', flexShrink: 0
                                            }}
                                            aria-label="Agregar"
                                        >
                                            <Plus size={15} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    {products.length === 0 && !loading && (
                        <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
                            <Search size={40} style={{ marginBottom: '0.75rem', opacity: 0.4 }} />
                            <p>No se encontraron productos</p>
                        </div>
                    )}
                    {loading && (
                        <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                            Buscando...
                        </div>
                    )}
                </div>
            </div>

            {/* ─────────── PANEL DERECHO: Carrito ─────────── */}
            {!isMobile && renderCartPanel()}

            {/* ─────────── MÓVIL: Botón flotante para abrir Carrito ─────────── */}
            {isMobile && cart.length > 0 && !isMobileCartOpen && (
                <button
                    onClick={() => setIsMobileCartOpen(true)}
                    style={{
                        position: 'fixed',
                        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 74px)',
                        left: '1rem',
                        right: '1rem',
                        zIndex: 990,
                        background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)',
                        color: 'white',
                        border: 'none',
                        borderRadius: '1rem',
                        padding: '0.75rem 1rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        boxShadow: '0 8px 24px rgba(37, 99, 235, 0.35)',
                        fontWeight: 700,
                        fontSize: '0.95rem',
                        cursor: 'pointer'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                        <div style={{
                            width: '32px', height: '32px', borderRadius: '0.5rem',
                            backgroundColor: 'rgba(255,255,255,0.2)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            flexShrink: 0
                        }}>
                            <ShoppingCart size={17} />
                        </div>
                        <span style={{ fontWeight: 700 }}>Ver Carrito</span>
                        <span style={{
                            backgroundColor: 'rgba(255,255,255,0.25)',
                            color: 'white',
                            borderRadius: '999px',
                            padding: '0.1rem 0.5rem',
                            fontSize: '0.75rem',
                            fontWeight: 800
                        }}>
                            {totalItemsCount}
                        </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <div style={{ textAlign: 'right' }}>
                            <span style={{ fontSize: '1.05rem', fontWeight: 800 }}>${total.toFixed(2)}</span>
                            {tasaBcv > 0 && (
                                <span style={{ fontSize: '0.72rem', opacity: 0.9, marginLeft: '0.35rem', fontWeight: 500 }}>
                                    · Bs. {formatBs(total * tasaBcv)}
                                </span>
                            )}
                        </div>
                        <ChevronRight size={18} />
                    </div>
                </button>
            )}

            {/* ─────────── MÓVIL: Drawer / Bottom Sheet del Carrito ─────────── */}
            {isMobile && isMobileCartOpen && (
                <div
                    onClick={() => setIsMobileCartOpen(false)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 1100,
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(2px)',
                        display: 'flex',
                        alignItems: 'flex-end',
                    }}
                >
                    <div onClick={e => e.stopPropagation()} style={{ width: '100%' }}>
                        {renderCartPanel()}
                    </div>
                </div>
            )}

            {/* Modal de Cobro */}
            {productForOptions && (
                <div
                    onClick={closeProductOptions}
                    style={{
                        position: 'fixed', inset: 0, zIndex: 9999,
                        backgroundColor: 'rgba(15, 23, 42, 0.5)',
                        backdropFilter: 'blur(6px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: isMobile ? '1rem' : '1.5rem'
                    }}
                >
                    <div
                        onClick={(event) => event.stopPropagation()}
                        style={{
                            width: isMobile ? 'min(650px, 100%)' : 'min(510px, 100%)',
                            maxHeight: '88dvh', display: 'flex', flexDirection: 'column',
                            overflow: 'hidden', backgroundColor: 'white',
                            borderRadius: isMobile ? '1.75rem' : '1rem',
                            boxShadow: '0 28px 80px rgba(15, 23, 42, 0.28)',
                            border: '1px solid rgba(226, 232, 240, 0.9)'
                        }}
                    >
                        <div style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                            gap: '1rem', padding: isMobile ? '1.4rem 1.4rem 1rem' : '1.25rem 1.25rem 1rem',
                            borderBottom: '1px solid #f1f5f9', flexShrink: 0
                        }}>
                            <div style={{ minWidth: 0 }}>
                                <h3 style={{
                                    margin: 0, color: '#0f172a',
                                    fontSize: isMobile ? '1.55rem' : '1.15rem',
                                    lineHeight: 1.2, fontWeight: 800, letterSpacing: '-0.035em'
                                }}>
                                    Selecciona las opciones
                                </h3>
                                <p style={{ margin: '0.45rem 0 0', color: '#475569', fontSize: isMobile ? '1rem' : '0.85rem' }}>
                                    {productForOptions.nombre}
                                </p>
                                {!productForOptions.sin_control_stock && (
                                    <p style={{ margin: '0.4rem 0 0', color: '#64748b', fontSize: isMobile ? '0.8rem' : '0.72rem' }}>
                                        Disponible: {Math.max(0, Number(productForOptions.stock_actual || 0) - cart
                                            .filter((item) => Number(item.id) === Number(productForOptions.id))
                                            .reduce((total, item) => total + item.quantity, 0))}
                                    </p>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={closeProductOptions}
                                aria-label="Cerrar opciones"
                                style={{
                                    width: isMobile ? '52px' : '34px', height: isMobile ? '52px' : '34px',
                                    border: 'none', borderRadius: '50%',
                                    backgroundColor: '#f1f3ff', color: '#475569', cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}
                            >
                                <X size={isMobile ? 24 : 18} />
                            </button>
                        </div>
                        <div className="light-scroll" style={{
                            display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            alignContent: 'start', gap: isMobile ? '0.85rem' : '0.65rem',
                            overflowY: 'auto', padding: isMobile ? '1.1rem 1.4rem' : '1rem 1.25rem'
                        }}>
                            {productForOptions.opciones.map((option) => (
                                <div
                                    key={option.nombre}
                                    style={{
                                        position: 'relative',
                                        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                                        gap: isMobile ? '0.85rem' : '0.65rem',
                                        minHeight: isMobile ? '190px' : '155px',
                                        padding: isMobile ? '0.9rem' : '0.75rem',
                                        border: `${optionQuantities[option.nombre] ? '2px' : '1px'} solid ${optionQuantities[option.nombre] ? '#2563eb' : '#cbd5e1'}`,
                                        borderRadius: isMobile ? '1.25rem' : '0.8rem',
                                        backgroundColor: optionQuantities[option.nombre] ? '#f8faff' : 'white',
                                        boxShadow: optionQuantities[option.nombre] ? '0 3px 12px rgba(37, 99, 235, 0.08)' : 'none',
                                        transition: 'border-color 0.15s, background-color 0.15s, box-shadow 0.15s'
                                    }}
                                >
                                    {optionQuantities[option.nombre] > 0 && (
                                        <span
                                            aria-hidden="true"
                                            style={{
                                                position: 'absolute', top: '0.55rem', right: '0.55rem',
                                                minWidth: isMobile ? '24px' : '20px',
                                                height: isMobile ? '24px' : '20px',
                                                padding: '0 0.4rem', borderRadius: '999px',
                                                backgroundColor: '#2563eb', color: 'white',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                fontSize: isMobile ? '0.7rem' : '0.6rem',
                                                fontWeight: 700, lineHeight: 1
                                            }}
                                        >
                                            {optionQuantities[option.nombre]}
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => changeOptionQuantity(option, 1)}
                                        style={{
                                            display: 'flex', flexDirection: 'column', alignItems: 'stretch',
                                            gap: '0.7rem', padding: 0, border: 'none',
                                            background: 'transparent', cursor: 'pointer', textAlign: 'left',
                                            minWidth: 0, flex: 1
                                        }}
                                    >
                                        <span style={{
                                            display: 'block',
                                            paddingRight: optionQuantities[option.nombre] > 0 ? '1.75rem' : 0,
                                            color: '#0f172a',
                                            fontSize: isMobile ? '1rem' : '0.85rem', fontWeight: 700
                                        }}>
                                            <span>{option.nombre}</span>
                                        </span>
                                        <span style={{ whiteSpace: 'nowrap' }}>
                                            <strong style={{
                                                display: 'block', color: '#2563eb',
                                                fontSize: isMobile ? '1.4rem' : '1.05rem',
                                                lineHeight: 1.15, fontWeight: 800
                                            }}>
                                                ${(Number(option.precio_venta_usd_centavos) / 100).toFixed(2)}
                                            </strong>
                                            {tasaBcv > 0 && (
                                                <small style={{
                                                    color: '#047857', fontWeight: 700,
                                                    fontSize: isMobile ? '0.75rem' : '0.62rem'
                                                }}>
                                                    Bs. {formatBs((Number(option.precio_venta_usd_centavos) / 100) * tasaBcv)}
                                                </small>
                                            )}
                                        </span>
                                    </button>
                                    <div style={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                        gap: '0.35rem', padding: '0.3rem',
                                        border: '1px solid #e2e8f0', borderRadius: '0.85rem',
                                        backgroundColor: 'white', flexShrink: 0
                                    }}>
                                        <button
                                            type="button"
                                            onClick={() => changeOptionQuantity(option, -1)}
                                            disabled={!optionQuantities[option.nombre]}
                                            aria-label={`Quitar una opción ${option.nombre}`}
                                            style={{
                                                width: isMobile ? '38px' : '32px', height: isMobile ? '38px' : '32px',
                                                border: 'none', borderRadius: '0.65rem',
                                                backgroundColor: '#f1f3ff',
                                                color: optionQuantities[option.nombre] ? '#334155' : '#cbd5e1',
                                                cursor: optionQuantities[option.nombre] ? 'pointer' : 'not-allowed',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                                            }}
                                        >
                                            <Minus size={isMobile ? 17 : 14} />
                                        </button>
                                        <span aria-live="polite" style={{
                                            minWidth: '22px', textAlign: 'center',
                                            fontSize: isMobile ? '1rem' : '0.85rem', fontWeight: 800, color: '#0f172a'
                                        }}>
                                            {optionQuantities[option.nombre] || 0}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => changeOptionQuantity(option, 1)}
                                            aria-label={`Agregar una opción ${option.nombre}`}
                                            style={{
                                                width: isMobile ? '38px' : '32px', height: isMobile ? '38px' : '32px',
                                                border: 'none', borderRadius: '0.65rem', backgroundColor: '#2563eb',
                                                color: 'white', cursor: 'pointer',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center'
                                            }}
                                        >
                                            <Plus size={isMobile ? 19 : 15} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <div style={{
                            borderTop: '1px solid #dbeafe',
                            padding: isMobile ? '1rem 1.4rem 1.4rem' : '0.85rem 1.25rem 1.1rem',
                            display: 'flex', flexDirection: 'column', gap: isMobile ? '1rem' : '0.75rem',
                            backgroundColor: '#fbfcff', flexShrink: 0
                        }}>
                            <div style={{
                                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                                gap: '1rem', color: '#0f172a'
                            }}>
                                <span style={{
                                    color: '#475569', fontSize: isMobile ? '0.9rem' : '0.7rem',
                                    fontWeight: 500, maxWidth: '45%'
                                }}>
                                    {selectedOptionCount} {selectedOptionCount === 1 ? 'unidad seleccionada' : 'unidades seleccionadas'}
                                </span>
                                <div style={{ textAlign: 'right', minWidth: 0 }}>
                                    <span style={{ color: '#64748b', fontSize: isMobile ? '0.8rem' : '0.68rem', marginRight: '0.4rem' }}>
                                        Total
                                    </span>
                                    <strong style={{ color: '#0f172a', fontSize: isMobile ? '1rem' : '0.9rem', whiteSpace: 'nowrap' }}>
                                        ${selectedOptionTotalUsd.toFixed(2)}
                                    </strong>
                                    {tasaBcv > 0 && (
                                        <span style={{
                                            color: '#047857', fontSize: isMobile ? '0.8rem' : '0.68rem',
                                            fontWeight: 700, display: isMobile ? 'block' : 'inline',
                                            marginLeft: isMobile ? 0 : '0.4rem'
                                        }}>
                                            / Bs. {formatBs(selectedOptionTotalUsd * tasaBcv)}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={confirmProductOptions}
                                disabled={selectedOptionCount === 0}
                                style={{
                                    width: '100%', padding: isMobile ? '0.95rem 1rem' : '0.7rem 1rem',
                                    backgroundColor: selectedOptionCount > 0 ? '#2563eb' : '#e2e8f0',
                                    color: selectedOptionCount > 0 ? 'white' : '#94a3b8',
                                    border: 'none', borderRadius: isMobile ? '1rem' : '0.6rem',
                                    fontSize: isMobile ? '1rem' : '0.8rem', fontWeight: 800,
                                    cursor: selectedOptionCount > 0 ? 'pointer' : 'not-allowed',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    gap: '0.5rem', boxShadow: selectedOptionCount > 0 ? '0 5px 12px rgba(37, 99, 235, 0.22)' : 'none'
                                }}
                            >
                                <Check size={isMobile ? 20 : 15} />
                                Listo
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <CheckoutModal
                isOpen={isCheckoutOpen}
                onClose={() => setIsCheckoutOpen(false)}
                cart={cart}
                totalUsd={total}
                tasaBcv={tasaBcv}
                onSuccess={handleCheckoutSuccess}
            />

            {/* ── Modal Confirmar Limpiar Carrito ── */}
            {isClearConfirmOpen && (
                <div
                    onClick={() => setIsClearConfirmOpen(false)}
                    style={{
                        position: 'fixed', inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.55)',
                        backdropFilter: 'blur(4px)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        zIndex: 9999,
                        animation: 'fadeIn 0.18s ease'
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            backgroundColor: 'white',
                            borderRadius: '1.25rem',
                            padding: '2rem',
                            width: '360px',
                            maxWidth: '90vw',
                            boxShadow: '0 25px 60px rgba(0,0,0,0.2)',
                            animation: 'slideUp 0.22s cubic-bezier(0.34,1.56,0.64,1)'
                        }}
                    >
                        {/* Ícono */}
                        <div style={{
                            width: '56px', height: '56px', borderRadius: '50%',
                            backgroundColor: '#fef2f2',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            margin: '0 auto 1.25rem'
                        }}>
                            <Trash2 size={26} color="#ef4444" />
                        </div>

                        {/* Título */}
                        <h3 style={{
                            textAlign: 'center', fontWeight: 700,
                            fontSize: '1.125rem', color: '#1e293b',
                            marginBottom: '0.5rem'
                        }}>
                            ¿Limpiar carrito?
                        </h3>

                        {/* Descripción */}
                        <p style={{
                            textAlign: 'center', fontSize: '0.875rem',
                            color: '#64748b', marginBottom: '1.25rem', lineHeight: 1.5
                        }}>
                            Se eliminarán{' '}
                            <strong style={{ color: '#1e293b' }}>
                                {cart.reduce((a, i) => a + i.quantity, 0)} producto{cart.reduce((a, i) => a + i.quantity, 0) !== 1 ? 's' : ''}
                            </strong>
                            {' '}del carrito. Esta acción no se puede deshacer.
                        </p>

                        {/* Resumen rápido */}
                        <div style={{
                            backgroundColor: '#f8fafc', borderRadius: '0.75rem',
                            padding: '0.75rem 1rem', marginBottom: '1.5rem',
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                        }}>
                            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Total a descartar</span>
                            <span style={{ fontWeight: 700, fontSize: '1rem', color: '#ef4444' }}>
                                ${total.toFixed(2)}
                            </span>
                        </div>

                        {/* Botones */}
                        <div style={{ display: 'flex', gap: '0.75rem' }}>
                            <button
                                onClick={() => setIsClearConfirmOpen(false)}
                                style={{
                                    flex: 1, padding: '0.75rem',
                                    backgroundColor: '#f1f5f9', color: '#475569',
                                    border: 'none', borderRadius: '0.75rem',
                                    fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                                    transition: 'background-color 0.15s'
                                }}
                                onMouseEnter={e => e.currentTarget.style.backgroundColor = '#e2e8f0'}
                                onMouseLeave={e => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={confirmClearCart}
                                style={{
                                    flex: 1, padding: '0.75rem',
                                    backgroundColor: '#ef4444', color: 'white',
                                    border: 'none', borderRadius: '0.75rem',
                                    fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer',
                                    transition: 'background-color 0.15s'
                                }}
                                onMouseEnter={e => e.currentTarget.style.backgroundColor = '#dc2626'}
                                onMouseLeave={e => e.currentTarget.style.backgroundColor = '#ef4444'}
                            >
                                Sí, limpiar
                            </button>
                        </div>
                    </div>

                    {/* Keyframes inline */}
                    <style>{`
                        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
                        @keyframes slideUp { from { opacity: 0; transform: translateY(24px) scale(0.95) } to { opacity: 1; transform: translateY(0) scale(1) } }
                    `}</style>
                </div>
            )}
            {/* Menú contextual clic derecho en PC para reordenar catálogo */}
            {contextMenu && (
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        position: 'fixed',
                        top: contextMenu.y,
                        left: contextMenu.x,
                        zIndex: 9999,
                        width: '220px',
                        backgroundColor: 'white',
                        borderRadius: '0.8rem',
                        boxShadow: '0 16px 36px -8px rgba(15, 23, 42, 0.25)',
                        border: '1px solid #e2e8f0',
                        padding: '0.35rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.15rem',
                    }}
                >
                    <div style={{
                        padding: '0.35rem 0.6rem',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        color: '#64748b',
                        borderBottom: '1px solid #f1f5f9',
                        marginBottom: '0.15rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                        {contextMenu.product.nombre}
                    </div>
                    <button
                        type="button"
                        onClick={() => handleMoveToTop(contextMenu.product)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '0.5rem',
                            width: '100%', padding: '0.5rem 0.6rem', borderRadius: '0.5rem',
                            backgroundColor: 'transparent', color: '#0f172a',
                            fontSize: '0.8rem', fontWeight: 600, textAlign: 'left', cursor: 'pointer',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                    >
                        <ArrowUpToLine size={14} color="#2563eb" /> Mover al inicio (#1)
                    </button>
                    <button
                        type="button"
                        onClick={enterReorderMode}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '0.5rem',
                            width: '100%', padding: '0.5rem 0.6rem', borderRadius: '0.5rem',
                            backgroundColor: 'transparent', color: '#0f172a',
                            fontSize: '0.8rem', fontWeight: 600, textAlign: 'left', cursor: 'pointer',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                    >
                        <GripVertical size={14} color="#475569" /> Reordenar arrastrando
                    </button>
                    <button
                        type="button"
                        onClick={handleResetToBestSellers}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '0.5rem',
                            width: '100%', padding: '0.5rem 0.6rem', borderRadius: '0.5rem',
                            backgroundColor: 'transparent', color: '#0f172a',
                            fontSize: '0.8rem', fontWeight: 600, textAlign: 'left', cursor: 'pointer',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#f1f5f9'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                    >
                        <Sparkles size={14} color="#16a34a" /> Ordenar por más vendidos
                    </button>
                </div>
            )}
        </div>
    );
};

export default POS;
