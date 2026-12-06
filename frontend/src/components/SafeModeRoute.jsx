import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock, Delete, ArrowLeft, KeyRound, Check, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { securityService, PROTECTABLE_MODULES } from '../services/securityService';

const SafeModeRoute = ({ children }) => {
    const location = useLocation();
    const navigate = useNavigate();

    const [checking, setChecking] = useState(true);
    const [config, setConfig] = useState(null);
    const [unlocked, setUnlocked] = useState(false);

    // Estado del teclado numérico
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [shaking, setShaking] = useState(false);

    // Estado de recuperación con código de licencia
    const [recoveryMode, setRecoveryMode] = useState(false);
    const [licenseCode, setLicenseCode] = useState('');
    const [newPin, setNewPin] = useState('');
    const [confirmNewPin, setConfirmNewPin] = useState('');
    const [recovering, setRecovering] = useState(false);

    const evaluateLockState = useCallback(async () => {
        try {
            const cfg = await securityService.getConfig();
            setConfig(cfg);
            const isProtected = securityService.isRouteProtected(location.pathname, cfg);
            if (!isProtected) {
                setUnlocked(true);
            } else {
                const sessionOk = securityService.isSessionUnlocked(cfg.autoLockMode);
                if (sessionOk) {
                    securityService.touchActivity();
                }
                setUnlocked(sessionOk);
            }
        } catch (err) {
            console.error('Error evaluando Modo Seguro:', err);
            setUnlocked(true);
        } finally {
            setChecking(false);
        }
    }, [location.pathname]);

    useEffect(() => {
        evaluateLockState();
        const handler = () => evaluateLockState();
        window.addEventListener('vectra:security-updated', handler);
        return () => window.removeEventListener('vectra:security-updated', handler);
    }, [evaluateLockState]);

    // Limpiar PIN al cambiar de ruta
    useEffect(() => {
        setPin('');
        setError('');
        setRecoveryMode(false);
    }, [location.pathname]);

    const triggerShake = (msg) => {
        setError(msg);
        setPin('');
        setShaking(true);
        setTimeout(() => setShaking(false), 380);
    };

    const submitPin = useCallback(async (candidatePin) => {
        if (!candidatePin || candidatePin.length < 4) return;
        const res = await securityService.verifyPin(candidatePin, { unlockOnSuccess: true });
        if (res.ok) {
            setPin('');
            setError('');
            setUnlocked(true);
        } else {
            triggerShake(res.message || 'PIN incorrecto');
        }
    }, []);

    const handleDigit = useCallback((digit) => {
        setError('');
        setPin((prev) => {
            if (prev.length >= 6) return prev;
            const next = prev + digit;
            if (config?.pinLength && next.length === config.pinLength) {
                setTimeout(() => submitPin(next), 70);
            }
            return next;
        });
    }, [config?.pinLength, submitPin]);

    const handleBackspace = useCallback(() => {
        setError('');
        setPin((prev) => prev.slice(0, -1));
    }, []);

    // Soporte para teclado físico en PC cuando está bloqueado
    useEffect(() => {
        if (checking || unlocked || recoveryMode) return;
        const onKeyDown = (e) => {
            if (/^\d$/.test(e.key)) {
                e.preventDefault();
                handleDigit(e.key);
            } else if (e.key === 'Backspace') {
                e.preventDefault();
                handleBackspace();
            } else if (e.key === 'Enter' && pin.length >= 4) {
                e.preventDefault();
                submitPin(pin);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [checking, unlocked, recoveryMode, pin, handleDigit, handleBackspace, submitPin]);

    const handleRecoverPin = async (e) => {
        e.preventDefault();
        setError('');
        if (!/^\d{4,6}$/.test(newPin.trim())) {
            setError('El nuevo PIN debe tener entre 4 y 6 dígitos numéricos.');
            return;
        }
        if (newPin.trim() !== confirmNewPin.trim()) {
            setError('Los PIN nuevos no coinciden.');
            return;
        }
        setRecovering(true);
        try {
            await securityService.resetPinWithLicense(licenseCode, newPin);
            toast.success('PIN restablecido correctamente');
            setRecoveryMode(false);
            setLicenseCode('');
            setNewPin('');
            setConfirmNewPin('');
            setUnlocked(true);
        } catch (err) {
            setError(err.message || 'No se pudo restablecer el PIN');
        } finally {
            setRecovering(false);
        }
    };

    if (checking) return null;
    if (unlocked) return children;

    const moduleInfo = PROTECTABLE_MODULES.find((m) => location.pathname.startsWith(m.path));
    const expectedDots = config?.pinLength || 4;

    return (
        <div style={{
            minHeight: 'calc(100dvh - 110px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
        }}>
            <div style={{
                width: '100%',
                maxWidth: '370px',
                backgroundColor: 'white',
                borderRadius: '1.35rem',
                padding: '1.6rem 1.4rem',
                boxShadow: '0 20px 45px -12px rgba(15, 23, 42, 0.16)',
                border: '1px solid #e2e8f0',
                textAlign: 'center',
                animation: shaking ? 'pinShake 0.35s ease' : 'none',
            }}>
                <style>{`
                    @keyframes pinShake {
                        0%, 100% { transform: translateX(0); }
                        20% { transform: translateX(-8px); }
                        40% { transform: translateX(8px); }
                        60% { transform: translateX(-5px); }
                        80% { transform: translateX(5px); }
                    }
                `}</style>

                <div style={{
                    width: '52px', height: '52px', borderRadius: '1rem',
                    background: 'linear-gradient(135deg, #1e293b, #0f172a)',
                    color: 'white',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    margin: '0 auto 0.9rem',
                    boxShadow: '0 8px 18px rgba(15, 23, 42, 0.22)',
                }}>
                    {recoveryMode ? <KeyRound size={24} /> : <Lock size={24} />}
                </div>

                <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                    {recoveryMode ? 'Restablecer PIN' : 'Modo Seguro Activo'}
                </h2>
                <p style={{ margin: '0.3rem 0 1.15rem', fontSize: '0.82rem', color: '#64748b' }}>
                    {recoveryMode
                        ? 'Ingresa el código de licencia del negocio para crear un nuevo PIN'
                        : `Ingresa el PIN numérico para acceder a ${moduleInfo?.label || 'este módulo'}`}
                </p>

                {error && (
                    <div style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                        padding: '0.55rem 0.75rem', borderRadius: '0.6rem',
                        backgroundColor: '#fff1f2', border: '1px solid #fecdd3', color: '#9f1239',
                        fontSize: '0.78rem', fontWeight: 600, marginBottom: '1rem',
                    }}>
                        <AlertCircle size={15} style={{ flexShrink: 0 }} />
                        <span>{error}</span>
                    </div>
                )}

                {!recoveryMode ? (
                    <>
                        {/* Indicador de puntos */}
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
                            {Array.from({ length: Math.max(expectedDots, pin.length) }).map((_, idx) => {
                                const filled = idx < pin.length;
                                return (
                                    <span
                                        key={idx}
                                        style={{
                                            width: '15px', height: '15px', borderRadius: '50%',
                                            backgroundColor: filled ? '#2563eb' : '#e2e8f0',
                                            transform: filled ? 'scale(1.12)' : 'scale(1)',
                                            transition: 'all 0.12s ease',
                                        }}
                                    />
                                );
                            })}
                        </div>

                        {/* Teclado numérico */}
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem', maxWidth: '270px', margin: '0 auto 1.1rem' }}>
                            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                                <button
                                    key={digit}
                                    type="button"
                                    onClick={() => handleDigit(digit)}
                                    style={{
                                        height: '52px', borderRadius: '0.8rem',
                                        backgroundColor: '#f8fafc', border: '1px solid #e2e8f0',
                                        fontSize: '1.25rem', fontWeight: 700, color: '#0f172a',
                                        cursor: 'pointer',
                                    }}
                                >
                                    {digit}
                                </button>
                            ))}

                            <button
                                type="button"
                                onClick={handleBackspace}
                                aria-label="Borrar"
                                style={{
                                    height: '52px', borderRadius: '0.8rem',
                                    backgroundColor: '#f8fafc', border: '1px solid #e2e8f0',
                                    color: '#475569', display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: 'pointer',
                                }}
                            >
                                <Delete size={20} />
                            </button>

                            <button
                                type="button"
                                onClick={() => handleDigit('0')}
                                style={{
                                    height: '52px', borderRadius: '0.8rem',
                                    backgroundColor: '#f8fafc', border: '1px solid #e2e8f0',
                                    fontSize: '1.25rem', fontWeight: 700, color: '#0f172a',
                                    cursor: 'pointer',
                                }}
                            >
                                0
                            </button>

                            <button
                                type="button"
                                onClick={() => submitPin(pin)}
                                disabled={pin.length < 4}
                                aria-label="Confirmar PIN"
                                style={{
                                    height: '52px', borderRadius: '0.8rem',
                                    backgroundColor: pin.length >= 4 ? '#2563eb' : '#e2e8f0',
                                    color: pin.length >= 4 ? 'white' : '#94a3b8',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    cursor: pin.length >= 4 ? 'pointer' : 'not-allowed',
                                }}
                            >
                                <Check size={20} />
                            </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', alignItems: 'center' }}>
                            <button
                                type="button"
                                onClick={() => navigate('/pos')}
                                style={{
                                    display: 'inline-flex', alignItems: 'center', gap: '0.4rem',
                                    padding: '0.55rem 1rem', borderRadius: '0.6rem',
                                    backgroundColor: '#f1f5f9', color: '#334155',
                                    fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer',
                                    width: '100%', justifyContent: 'center',
                                }}
                            >
                                <ArrowLeft size={15} /> Volver al Punto de Venta
                            </button>

                            <button
                                type="button"
                                onClick={() => { setRecoveryMode(true); setError(''); }}
                                style={{
                                    background: 'none', color: '#64748b',
                                    fontSize: '0.76rem', fontWeight: 600,
                                    textDecoration: 'underline', cursor: 'pointer', marginTop: '0.2rem',
                                }}
                            >
                                ¿Olvidaste tu PIN?
                            </button>
                        </div>
                    </>
                ) : (
                    <form onSubmit={handleRecoverPin} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', textAlign: 'left' }}>
                        <div>
                            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.25rem' }}>
                                Código de Licencia
                            </label>
                            <input
                                type="text"
                                value={licenseCode}
                                onChange={(e) => setLicenseCode(e.target.value)}
                                placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                                required
                                style={{
                                    width: '100%', padding: '0.6rem 0.75rem', borderRadius: '0.6rem',
                                    border: '1.5px solid #cbd5e1', fontSize: '0.88rem', fontFamily: 'monospace',
                                    textTransform: 'uppercase', outline: 'none',
                                }}
                            />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.25rem' }}>
                                    Nuevo PIN (4-6 díg.)
                                </label>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={newPin}
                                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                                    placeholder="••••"
                                    required
                                    style={{
                                        width: '100%', padding: '0.6rem 0.75rem', borderRadius: '0.6rem',
                                        border: '1.5px solid #cbd5e1', fontSize: '1rem', textAlign: 'center', outline: 'none',
                                    }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#334155', marginBottom: '0.25rem' }}>
                                    Confirmar PIN
                                </label>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={confirmNewPin}
                                    onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
                                    placeholder="••••"
                                    required
                                    style={{
                                        width: '100%', padding: '0.6rem 0.75rem', borderRadius: '0.6rem',
                                        border: '1.5px solid #cbd5e1', fontSize: '1rem', textAlign: 'center', outline: 'none',
                                    }}
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={recovering}
                            style={{
                                padding: '0.72rem', borderRadius: '0.65rem',
                                backgroundColor: '#2563eb', color: 'white',
                                fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer', marginTop: '0.2rem',
                            }}
                        >
                            {recovering ? 'Validando...' : 'Restablecer y Desbloquear'}
                        </button>
                        <button
                            type="button"
                            onClick={() => { setRecoveryMode(false); setError(''); }}
                            style={{
                                padding: '0.55rem', borderRadius: '0.6rem',
                                backgroundColor: '#f1f5f9', color: '#475569',
                                fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer',
                            }}
                        >
                            Volver al teclado numérico
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
};

export default SafeModeRoute;
