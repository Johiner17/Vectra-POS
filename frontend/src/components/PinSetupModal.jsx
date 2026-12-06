import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { X, Lock, ShieldCheck, AlertCircle } from 'lucide-react';
import { securityService } from '../services/securityService';

/**
 * Modal para crear PIN, cambiar PIN o verificar PIN antes de desactivar el Modo Seguro.
 * mode: 'create' | 'change' | 'disable'
 */
const PinSetupModal = ({ isOpen, mode = 'create', onClose, onCompleted }) => {
    const mouseDownInsidePanel = useRef(false);
    const [currentPin, setCurrentPin] = useState('');
    const [newPin, setNewPin] = useState('');
    const [confirmPin, setConfirmPin] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setCurrentPin('');
        setNewPin('');
        setConfirmPin('');
        setError('');
    }, [isOpen, mode]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        try {
            setSaving(true);
            if (mode === 'disable') {
                if (!/^\d{4,6}$/.test(currentPin)) {
                    throw new Error('Ingresa tu PIN numérico actual (4 a 6 dígitos).');
                }
                await securityService.setEnabled(false, currentPin);
                toast.success('Modo Seguro desactivado');
            } else if (mode === 'change') {
                if (!/^\d{4,6}$/.test(currentPin)) {
                    throw new Error('Ingresa tu PIN actual.');
                }
                if (!/^\d{4,6}$/.test(newPin)) {
                    throw new Error('El nuevo PIN debe tener entre 4 y 6 dígitos numéricos.');
                }
                if (newPin !== confirmPin) {
                    throw new Error('Los PIN nuevos no coinciden.');
                }
                await securityService.changePin(currentPin, newPin);
                toast.success('PIN actualizado correctamente');
            } else {
                if (!/^\d{4,6}$/.test(newPin)) {
                    throw new Error('El PIN debe tener entre 4 y 6 dígitos numéricos.');
                }
                if (newPin !== confirmPin) {
                    throw new Error('Los PIN ingresados no coinciden.');
                }
                await securityService.setupPinAndEnable(newPin);
                toast.success('Modo Seguro activado con PIN');
            }

            onCompleted?.();
            onClose();
        } catch (err) {
            setError(err.message || 'No se pudo completar la operación.');
        } finally {
            setSaving(false);
        }
    };

    const titles = {
        create: 'Crear PIN de Modo Seguro',
        change: 'Cambiar PIN de Acceso',
        disable: 'Desactivar Modo Seguro',
    };

    const subtitles = {
        create: 'Define una clave numérica (4 a 6 dígitos) para proteger los módulos administrativos.',
        change: 'Ingresa tu PIN actual y elige un nuevo PIN numérico.',
        disable: 'Confirma tu PIN actual para desactivar la protección por clave.',
    };

    const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, 6);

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
                backdropFilter: 'blur(5px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999,
                padding: '1rem',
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
                    borderRadius: '1.2rem',
                    width: '100%',
                    maxWidth: '400px',
                    padding: '1.4rem',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)',
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{
                            width: '38px', height: '38px', borderRadius: '0.7rem',
                            backgroundColor: mode === 'disable' ? '#fff1f2' : '#eff6ff',
                            color: mode === 'disable' ? '#9f1239' : '#2563eb',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                            {mode === 'disable' ? <Lock size={18} /> : <ShieldCheck size={18} />}
                        </div>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
                                {titles[mode]}
                            </h3>
                            <p style={{ margin: '0.15rem 0 0', fontSize: '0.76rem', color: '#64748b', lineHeight: 1.35 }}>
                                {subtitles[mode]}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ padding: '0.3rem', borderRadius: '0.45rem', backgroundColor: '#f1f5f9', color: '#475569' }}
                    >
                        <X size={16} />
                    </button>
                </div>

                {error && (
                    <div style={{
                        display: 'flex', alignItems: 'center', gap: '0.4rem',
                        padding: '0.55rem 0.75rem', borderRadius: '0.6rem',
                        backgroundColor: '#fff1f2', border: '1px solid #fecdd3', color: '#9f1239',
                        fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.9rem',
                    }}>
                        <AlertCircle size={15} style={{ flexShrink: 0 }} />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {(mode === 'change' || mode === 'disable') && (
                        <div>
                            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.3rem' }}>
                                PIN actual
                            </label>
                            <input
                                type="password"
                                inputMode="numeric"
                                autoFocus
                                maxLength={6}
                                value={currentPin}
                                onChange={(e) => setCurrentPin(onlyDigits(e.target.value))}
                                placeholder="••••"
                                style={{
                                    width: '100%', padding: '0.65rem', borderRadius: '0.65rem',
                                    border: '1.5px solid #cbd5e1', fontSize: '1.2rem',
                                    letterSpacing: '0.35em', textAlign: 'center', outline: 'none',
                                }}
                            />
                        </div>
                    )}

                    {(mode === 'create' || mode === 'change') && (
                        <>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.3rem' }}>
                                    {mode === 'change' ? 'Nuevo PIN (4 a 6 dígitos)' : 'PIN numérico (4 a 6 dígitos)'}
                                </label>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    autoFocus={mode === 'create'}
                                    maxLength={6}
                                    value={newPin}
                                    onChange={(e) => setNewPin(onlyDigits(e.target.value))}
                                    placeholder="••••"
                                    style={{
                                        width: '100%', padding: '0.65rem', borderRadius: '0.65rem',
                                        border: '1.5px solid #cbd5e1', fontSize: '1.2rem',
                                        letterSpacing: '0.35em', textAlign: 'center', outline: 'none',
                                    }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '0.3rem' }}>
                                    Confirmar PIN
                                </label>
                                <input
                                    type="password"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={confirmPin}
                                    onChange={(e) => setConfirmPin(onlyDigits(e.target.value))}
                                    placeholder="••••"
                                    style={{
                                        width: '100%', padding: '0.65rem', borderRadius: '0.65rem',
                                        border: '1.5px solid #cbd5e1', fontSize: '1.2rem',
                                        letterSpacing: '0.35em', textAlign: 'center', outline: 'none',
                                    }}
                                />
                            </div>
                        </>
                    )}

                    <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.25rem' }}>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{
                                flex: 1, padding: '0.7rem', borderRadius: '0.65rem',
                                backgroundColor: '#f1f5f9', color: '#475569', fontWeight: 700,
                            }}
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            style={{
                                flex: 1.5, padding: '0.7rem', borderRadius: '0.65rem',
                                background: mode === 'disable'
                                    ? 'linear-gradient(135deg, #9f1239 0%, #9f1239dd 100%)'
                                    : '#2563eb',
                                color: 'white', fontWeight: 700,
                                opacity: saving ? 0.7 : 1,
                            }}
                        >
                            {saving ? 'Guardando...' : mode === 'disable' ? 'Desactivar' : 'Guardar PIN'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default PinSetupModal;
