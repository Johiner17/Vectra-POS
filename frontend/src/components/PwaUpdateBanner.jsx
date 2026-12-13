import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { ArrowRight, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react';
import './PwaUpdateBanner.css';

export default function PwaUpdateBanner() {
    const [updating, setUpdating] = useState(false);
    const [updateError, setUpdateError] = useState('');
    const updateCheckTimer = useRef(null);
    const {
        needRefresh: [needRefresh, setNeedRefresh],
        updateServiceWorker,
    } = useRegisterSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
            if (!registration) return;
            if (updateCheckTimer.current) clearInterval(updateCheckTimer.current);
            const checkForUpdate = () => {
                registration.update().catch(error => {
                    console.error('[PWA] No se pudo comprobar si hay una actualización:', error);
                });
            };
            checkForUpdate();
            updateCheckTimer.current = setInterval(checkForUpdate, 60 * 60 * 1000);
        },
        onRegisterError(error) {
            console.error('[PWA] Error al registrar Service Worker:', error);
        },
    });

    useEffect(() => () => {
        if (updateCheckTimer.current) clearInterval(updateCheckTimer.current);
    }, []);

    const dismissUpdate = useCallback(() => {
        if (updating) return;
        setUpdateError('');
        setNeedRefresh(false);
    }, [updating, setNeedRefresh]);

    useEffect(() => {
        if (!needRefresh) return undefined;
        const handleKeyDown = event => {
            if (event.key === 'Escape') dismissUpdate();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [needRefresh, dismissUpdate]);

    if (!needRefresh) return null;

    const acceptUpdate = async () => {
        setUpdating(true);
        setUpdateError('');
        try {
            await updateServiceWorker(true);
        } catch (error) {
            console.error('[PWA] No se pudo activar la actualización:', error);
            setUpdateError('No se pudo completar la actualización. Inténtalo de nuevo.');
            setUpdating(false);
        }
    };

    return (
        <div
            className="pwa-update-overlay"
            onMouseDown={event => {
                if (event.target === event.currentTarget) dismissUpdate();
            }}
        >
            <section
                className="pwa-update-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="pwa-update-title"
                aria-describedby="pwa-update-description"
            >
                <div className="pwa-update-dialog__top">
                    <div className="pwa-update-dialog__brand" aria-hidden="true">
                        <Sparkles size={20} />
                    </div>
                    <span className="pwa-update-dialog__badge">
                        <span className="pwa-update-dialog__badge-dot" />
                        Actualización disponible
                    </span>
                    <button
                        type="button"
                        className="pwa-update-dialog__close"
                        onClick={dismissUpdate}
                        disabled={updating}
                        aria-label="Ahora no"
                    >
                        <X size={19} />
                    </button>
                </div>

                <h2 id="pwa-update-title">Hay una actualización para Vectra POS</h2>
                <p id="pwa-update-description" className="pwa-update-dialog__description">
                    Tenemos mejoras y correcciones listas para ti. Puedes aplicarlas ahora sin instalar nada.
                </p>

                <div className="pwa-update-notes">
                    <p className="pwa-update-notes__heading">Qué hay de nuevo</p>
                    <div className="pwa-update-note">
                        <span className="pwa-update-note__icon pwa-update-note__icon--blue">
                            <Sparkles size={17} />
                        </span>
                        <div>
                            <strong>Historial de ventas más completo</strong>
                            <p>Consulta totales filtrados y pagos recibidos en dólares.</p>
                        </div>
                    </div>
                    <div className="pwa-update-note">
                        <span className="pwa-update-note__icon pwa-update-note__icon--violet">
                            <RefreshCw size={17} />
                        </span>
                        <div>
                            <strong>Tasa BCV de última publicación</strong>
                            <p>Se considera la fecha de vigencia publicada, incluso si es futura.</p>
                        </div>
                    </div>
                    <div className="pwa-update-note">
                        <span className="pwa-update-note__icon pwa-update-note__icon--amber">
                            <ShieldCheck size={17} />
                        </span>
                        <div>
                            <strong>Actualización bajo tu control</strong>
                            <p>Tú decides cuándo aplicar y recargar la aplicación.</p>
                        </div>
                    </div>
                </div>

                <p className="pwa-update-dialog__notice">
                    Tus ventas y configuración local se conservan; no necesitas reinstalar. Al continuar, la app se recargará. Finaliza cualquier operación en curso antes de actualizar.
                </p>

                {updateError && (
                    <p className="pwa-update-dialog__error" role="alert">{updateError}</p>
                )}

                <button
                    type="button"
                    className="pwa-update-dialog__accept"
                    onClick={acceptUpdate}
                    disabled={updating}
                    autoFocus
                >
                    {updating ? (
                        <>
                            <span className="pwa-update-spinner" aria-hidden="true" />
                            Actualizando...
                        </>
                    ) : (
                        <>
                            Actualizar ahora
                            <ArrowRight size={18} />
                        </>
                    )}
                </button>
                <button
                    type="button"
                    className="pwa-update-dialog__later"
                    onClick={dismissUpdate}
                    disabled={updating}
                >
                    Ahora no
                </button>
            </section>
        </div>
    );
}

