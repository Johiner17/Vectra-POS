import React, { useEffect, useState } from 'react';
import { Outlet, Link, useLocation } from 'react-router-dom';
import {
    LayoutDashboard, ShoppingCart, Package, ClipboardList,
    TrendingUp, Settings, Store, Palette, BarChart3, Menu, X, Wallet, Lock
} from 'lucide-react';
import { settingsRepository } from '../services/settingsRepository';
import { currencyRepository } from '../services/currencyRepository';
import { securityService } from '../services/securityService';

/** Detecta si la pantalla es móvil (< 768px) */
function useIsMobile() {
    const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);
    useEffect(() => {
        const handler = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', handler);
        return () => window.removeEventListener('resize', handler);
    }, []);
    return isMobile;
}

const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard',          path: '/dashboard' },
    { icon: ShoppingCart,   label: 'Punto de Venta',      path: '/pos' },
    { icon: Package,        label: 'Inventario',           path: '/inventory' },
    { icon: ClipboardList,  label: 'Historial de Ventas',  path: '/sales' },
    { icon: Wallet,         label: 'Flujo de Caja',        path: '/cash-flow' },
    { icon: BarChart3,      label: 'Reportería',           path: '/reports' },
    { icon: TrendingUp,     label: 'Tasa BCV',             path: '/currency' },
    { icon: Settings,       label: 'Configuración',        path: '/settings' },
    { icon: Palette,        label: 'Personalización',      path: '/customization' },
];

/** Ítems que aparecen en la barra inferior de móvil (el 5to botón abre el menú completo) */
const bottomNavItems = [
    { icon: ShoppingCart,  label: 'POS',        path: '/pos' },
    { icon: Package,       label: 'Inventario', path: '/inventory' },
    { icon: Wallet,        label: 'Flujo Caja', path: '/cash-flow' },
    { icon: BarChart3,     label: 'Reportes',   path: '/reports' },
];

const Layout = () => {
    const location = useLocation();
    const isMobile = useIsMobile();
    const [businessName, setBusinessName] = useState('Vectra POS');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [securityConfig, setSecurityConfig] = useState(null);
    const [safeUnlocked, setSafeUnlocked] = useState(false);

    useEffect(() => {
        const loadSecurity = async () => {
            try {
                const cfg = await securityService.getConfig();
                setSecurityConfig(cfg);
                setSafeUnlocked(securityService.isSessionUnlocked(cfg.autoLockMode));
            } catch {
                // ignorar
            }
        };
        loadSecurity();
        window.addEventListener('vectra:security-updated', loadSecurity);
        return () => window.removeEventListener('vectra:security-updated', loadSecurity);
    }, []);

    useEffect(() => {
        const loadBusiness = async () => {
            try {
                const cfg = await settingsRepository.getConfig();
                if (cfg?.empresa_nombre) setBusinessName(cfg.empresa_nombre);
            } catch {
                // usar nombre por defecto
            }
        };
        loadBusiness();
        window.addEventListener('vectra:config-updated', loadBusiness);

        // Auto-sincronizar tasa BCV al iniciar y cuando vuelva el internet
        let reconnectTimer = null;
        const syncRateOnReconnect = () => {
            if (reconnectTimer) clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(() => {
                currencyRepository.ensureUpToDateRate().catch(() => {});
            }, 1500);
        };
        currencyRepository.ensureUpToDateRate().catch(() => {});
        window.addEventListener('online', syncRateOnReconnect);

        return () => {
            window.removeEventListener('vectra:config-updated', loadBusiness);
            window.removeEventListener('online', syncRateOnReconnect);
            if (reconnectTimer) clearTimeout(reconnectTimer);
        };
    }, []);

    // Cierra sidebar al navegar en móvil y bloquea sesión automáticamente al volver al POS si aplica
    useEffect(() => {
        setSidebarOpen(false);
        if (
            location.pathname === '/pos' &&
            securityConfig?.enabled &&
            securityConfig.autoLockMode === 'on_pos' &&
            securityService.isSessionUnlocked(securityConfig.autoLockMode)
        ) {
            securityService.lockSession();
        }
    }, [location.pathname, securityConfig]);

    /* ── Sidebar compartido (desktop siempre visible / móvil como drawer) ── */
    const SidebarContent = () => (
        <aside style={{
            width: '250px',
            backgroundColor: '#1e293b',
            color: 'white',
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
        }}>
            {/* Logo / Nombre */}
            <div style={{ padding: '1.25rem 1.25rem 1.1rem', borderBottom: '1px solid rgba(148, 163, 184, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div>
                    <h1 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', color: '#f8fafc' }}>{businessName}</h1>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.55rem' }}>
                        <div style={{
                            width: '28px', height: '28px', borderRadius: '50%',
                            background: 'linear-gradient(135deg, #2563eb, #7c3aed)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            boxShadow: '0 2px 8px rgba(37, 99, 235, 0.35)'
                        }}>
                            <Store size={14} color="#fff" />
                        </div>
                        <div>
                            <p style={{ fontSize: '0.8125rem', color: '#e2e8f0', margin: 0, fontWeight: 600 }}>Vectra POS</p>
                            <p style={{ fontSize: '0.6875rem', color: '#94a3b8', margin: 0 }}>Punto de Venta</p>
                        </div>
                    </div>
                </div>
                {/* Botón cerrar en móvil */}
                {isMobile && (
                    <button
                        onClick={() => setSidebarOpen(false)}
                        style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.25rem' }}
                        aria-label="Cerrar menú"
                    >
                        <X size={22} />
                    </button>
                )}
            </div>

            {/* Nav links */}
            <nav className="sidebar-nav" style={{ flex: 1, padding: '0.85rem 0.75rem', overflowY: 'auto' }}>
                {navItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    const itemLocked =
                        securityService.isRouteProtected(item.path, securityConfig) && !safeUnlocked;
                    return (
                        <Link
                            key={item.path}
                            to={item.path}
                            className={isActive ? 'sidebar-link-active' : 'sidebar-link'}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '0.62rem 0.9rem',
                                marginBottom: '0.2rem',
                                borderRadius: '0.6rem',
                                color: isActive ? 'white' : '#94a3b8',
                                backgroundColor: isActive ? '#2563eb' : 'transparent',
                                boxShadow: isActive ? '0 4px 12px rgba(37, 99, 235, 0.28)' : 'none',
                                fontWeight: isActive ? 600 : 500,
                                transition: 'all 0.15s ease',
                                fontSize: '0.865rem',
                                WebkitTapHighlightColor: 'transparent',
                            }}
                        >
                            <span style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                                <item.icon size={18} style={{ marginRight: '0.75rem', flexShrink: 0 }} />
                                {item.label}
                            </span>
                            {itemLocked && (
                                <Lock size={13} style={{ opacity: 0.7, flexShrink: 0 }} />
                            )}
                        </Link>
                    );
                })}
            </nav>

            <div style={{ padding: '0.9rem 1.25rem', borderTop: '1px solid rgba(148, 163, 184, 0.12)', fontSize: '0.74rem', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {securityConfig?.enabled && safeUnlocked && (
                    <button
                        type="button"
                        onClick={() => securityService.lockSession()}
                        style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                            width: '100%', padding: '0.48rem 0.7rem', borderRadius: '0.5rem',
                            backgroundColor: 'rgba(159, 18, 57, 0.22)',
                            border: '1px solid rgba(251, 113, 133, 0.35)',
                            color: '#fda4af', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
                        }}
                    >
                        <Lock size={13} /> Bloquear Modo Seguro
                    </button>
                )}
                <span>Datos guardados en este dispositivo</span>
            </div>
        </aside>
    );

    return (
        <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>

            {/* ── DESKTOP: sidebar siempre visible ── */}
            {!isMobile && <SidebarContent />}

            {/* ── MÓVIL: overlay + drawer ── */}
            {isMobile && sidebarOpen && (
                <>
                    {/* Fondo oscuro */}
                    <div
                        onClick={() => setSidebarOpen(false)}
                        style={{
                            position: 'fixed', inset: 0, zIndex: 1000,
                            backgroundColor: 'rgba(0,0,0,0.5)',
                            backdropFilter: 'blur(2px)',
                        }}
                    />
                    {/* Drawer */}
                    <div style={{
                        position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 1001,
                        display: 'flex',
                    }}>
                        <SidebarContent />
                    </div>
                </>
            )}

            {/* ── Main content ── */}
            <main style={{
                flex: 1,
                overflow: 'auto',
                backgroundColor: '#f1f5f9',
                display: 'flex',
                flexDirection: 'column',
                // Deja espacio para barra inferior en móvil
                paddingBottom: isMobile ? '64px' : 0,
            }}>
                {/* Contenido de la página */}
                <div style={{ flex: 1, padding: isMobile ? '1rem' : '2rem', overflow: 'auto' }}>
                    <Outlet />
                </div>
            </main>

            {/* ── MÓVIL: Barra de navegación inferior ── */}
            {isMobile && (
                <nav style={{
                    position: 'fixed',
                    bottom: 0, left: 0, right: 0,
                    zIndex: 999,
                    backgroundColor: 'white',
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-around',
                    alignItems: 'stretch',
                    paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                    boxShadow: '0 -2px 10px rgba(0,0,0,0.08)',
                }}>
                    {bottomNavItems.map(item => {
                        const active = location.pathname.startsWith(item.path);
                        return (
                            <Link
                                key={item.path}
                                to={item.path}
                                style={{
                                    flex: 1,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    padding: '0.5rem 0.25rem',
                                    color: active ? '#2563eb' : '#94a3b8',
                                    textDecoration: 'none',
                                    WebkitTapHighlightColor: 'transparent',
                                    minHeight: '56px',
                                }}
                            >
                                <item.icon size={22} />
                                <span style={{ fontSize: '0.625rem', marginTop: '0.25rem', fontWeight: active ? 700 : 400 }}>
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}
                    <button
                        type="button"
                        onClick={() => setSidebarOpen(true)}
                        style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.5rem 0.25rem',
                            background: 'none',
                            border: 'none',
                            color: sidebarOpen ? '#2563eb' : '#94a3b8',
                            WebkitTapHighlightColor: 'transparent',
                            minHeight: '56px',
                            cursor: 'pointer',
                        }}
                        aria-label="Más opciones"
                    >
                        <Menu size={22} />
                        <span style={{ fontSize: '0.625rem', marginTop: '0.25rem', fontWeight: sidebarOpen ? 700 : 400 }}>
                            Más
                        </span>
                    </button>
                </nav>
            )}
        </div>
    );
};

export default Layout;
