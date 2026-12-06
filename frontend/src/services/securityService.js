import { db } from './db.js';
import { licenseService, sha256Hex } from './licenseService.js';

const SECURITY_CONFIG_KEY = 'security_pin_config';
const UNLOCKED_KEY = 'vectra_safe_unlocked';
const LAST_ACTIVITY_KEY = 'vectra_safe_last_activity';
const PIN_SALT = 'VECTRA-SAFE-PIN-2026';

export const PROTECTABLE_MODULES = [
    { path: '/dashboard', label: 'Dashboard', description: 'Resumen y métricas de hoy' },
    { path: '/inventory', label: 'Inventario', description: 'Productos, precios, costos y stock' },
    { path: '/sales', label: 'Historial de Ventas', description: 'Facturas emitidas y detalles' },
    { path: '/cash-flow', label: 'Flujo de Caja', description: 'Gastos, entradas y ganancia neta' },
    { path: '/reports', label: 'Reportería', description: 'Gráficos, márgenes y rendimiento' },
    { path: '/currency', label: 'Tasa BCV', description: 'Modificar tasa de cambio' },
    { path: '/customization', label: 'Personalización', description: 'Apariencia del catálogo POS' },
    { path: '/settings', label: 'Configuración', description: 'Datos del negocio, respaldos y seguridad', lockedAlways: true },
];

export const DEFAULT_PROTECTED_ROUTES = PROTECTABLE_MODULES.map((m) => m.path);

export const AUTO_LOCK_OPTIONS = [
    { id: 'on_pos', label: 'Al volver al Punto de Venta (Recomendado)' },
    { id: '5m', label: 'Tras 5 minutos de inactividad' },
    { id: '15m', label: 'Tras 15 minutos de inactividad' },
    { id: 'session', label: 'Manual o al cerrar el navegador' },
];

const DEFAULT_SECURITY_STATE = {
    enabled: false,
    pinHash: null,
    pinLength: 4,
    protectedRoutes: DEFAULT_PROTECTED_ROUTES,
    autoLockMode: 'on_pos',
};

let failedAttempts = 0;
let lockoutUntil = 0;

function hashPin(pin) {
    return sha256Hex(`${PIN_SALT}:${String(pin).trim()}`);
}

function validatePinFormat(pin) {
    const clean = String(pin || '').trim();
    if (!/^\d{4,6}$/.test(clean)) {
        throw new Error('El PIN debe ser numérico y tener entre 4 y 6 dígitos.');
    }
    return clean;
}

function normalizeProtectedRoutes(routes) {
    const validSet = new Set(DEFAULT_PROTECTED_ROUTES);
    const cleaned = Array.isArray(routes) ? routes.filter((r) => validSet.has(r)) : [...DEFAULT_PROTECTED_ROUTES];
    if (!cleaned.includes('/settings')) {
        cleaned.push('/settings');
    }
    return cleaned;
}

function emitSecurityUpdate() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('vectra:security-updated'));
    }
}

async function getRawRecord() {
    const row = await db.settings.get(SECURITY_CONFIG_KEY);
    if (!row?.valor) return { ...DEFAULT_SECURITY_STATE };
    return {
        ...DEFAULT_SECURITY_STATE,
        ...row.valor,
        protectedRoutes: normalizeProtectedRoutes(row.valor.protectedRoutes),
    };
}

async function saveRawRecord(next) {
    const record = {
        ...DEFAULT_SECURITY_STATE,
        ...next,
        protectedRoutes: normalizeProtectedRoutes(next.protectedRoutes),
    };
    await db.settings.put({
        clave: SECURITY_CONFIG_KEY,
        valor: record,
        updated_at: new Date().toISOString(),
    });
    emitSecurityUpdate();
    return record;
}

export const securityService = {
    /**
     * Devuelve la configuración pública de seguridad (sin exponer pinHash).
     */
    async getConfig() {
        const raw = await getRawRecord();
        return {
            enabled: Boolean(raw.enabled && raw.pinHash),
            hasPin: Boolean(raw.pinHash),
            pinLength: Number(raw.pinLength || 4),
            protectedRoutes: raw.protectedRoutes,
            autoLockMode: raw.autoLockMode || 'on_pos',
        };
    },

    /**
     * Crea un nuevo PIN numérico (4 a 6 dígitos) y activa el Modo Seguro.
     */
    async setupPinAndEnable(pin, options = {}) {
        const cleanPin = validatePinFormat(pin);
        const current = await getRawRecord();
        const updated = await saveRawRecord({
            ...current,
            enabled: true,
            pinHash: hashPin(cleanPin),
            pinLength: cleanPin.length,
            protectedRoutes: options.protectedRoutes ?? current.protectedRoutes,
            autoLockMode: options.autoLockMode ?? current.autoLockMode,
        });
        this.unlockSession();
        return {
            enabled: updated.enabled,
            hasPin: true,
            pinLength: updated.pinLength,
            protectedRoutes: updated.protectedRoutes,
            autoLockMode: updated.autoLockMode,
        };
    },

    /**
     * Cambia el PIN verificando el PIN actual.
     */
    async changePin(currentPin, newPin) {
        const check = await this.verifyPin(currentPin, { unlockOnSuccess: false });
        if (!check.ok) {
            throw new Error(check.message || 'El PIN actual es incorrecto.');
        }
        const cleanNew = validatePinFormat(newPin);
        const current = await getRawRecord();
        await saveRawRecord({
            ...current,
            pinHash: hashPin(cleanNew),
            pinLength: cleanNew.length,
        });
        this.unlockSession();
        return true;
    },

    /**
     * Activa o desactiva el Modo Seguro. Para desactivar exige el PIN actual.
     */
    async setEnabled(enabled, currentPin = null) {
        const current = await getRawRecord();
        if (!current.pinHash) {
            throw new Error('Primero crea un PIN numérico para activar el Modo Seguro.');
        }
        if (!enabled && current.enabled) {
            const check = await this.verifyPin(currentPin, { unlockOnSuccess: false });
            if (!check.ok) {
                throw new Error(check.message || 'PIN incorrecto.');
            }
        }
        await saveRawRecord({
            ...current,
            enabled: Boolean(enabled),
        });
        if (enabled) {
            this.unlockSession();
        } else {
            this.lockSession();
        }
        return Boolean(enabled);
    },

    async updatePreferences({ protectedRoutes, autoLockMode }) {
        const current = await getRawRecord();
        const updated = await saveRawRecord({
            ...current,
            protectedRoutes: protectedRoutes !== undefined ? protectedRoutes : current.protectedRoutes,
            autoLockMode: autoLockMode || current.autoLockMode,
        });
        return {
            enabled: Boolean(updated.enabled && updated.pinHash),
            hasPin: Boolean(updated.pinHash),
            pinLength: updated.pinLength,
            protectedRoutes: updated.protectedRoutes,
            autoLockMode: updated.autoLockMode,
        };
    },

    async verifyPin(pin, { unlockOnSuccess = true } = {}) {
        const now = Date.now();
        if (lockoutUntil > now) {
            const secs = Math.ceil((lockoutUntil - now) / 1000);
            return {
                ok: false,
                lockedOut: true,
                remainingSeconds: secs,
                message: `Demasiados intentos. Espera ${secs}s para volver a intentar.`,
            };
        }

        const raw = await getRawRecord();
        if (!raw.pinHash) {
            if (unlockOnSuccess) this.unlockSession();
            return { ok: true };
        }

        const clean = String(pin || '').trim();
        if (hashPin(clean) === raw.pinHash) {
            failedAttempts = 0;
            lockoutUntil = 0;
            if (unlockOnSuccess) this.unlockSession();
            return { ok: true };
        }

        failedAttempts += 1;
        if (failedAttempts >= 5) {
            lockoutUntil = Date.now() + 15000;
            failedAttempts = 0;
            return {
                ok: false,
                lockedOut: true,
                remainingSeconds: 15,
                message: 'Demasiados intentos fallidos. Espera 15 segundos.',
            };
        }

        return {
            ok: false,
            attemptsLeft: 5 - failedAttempts,
            message: `PIN incorrecto (${5 - failedAttempts} intentos restantes)`,
        };
    },

    /**
     * Permite restablecer un PIN olvidado validando el código de licencia del negocio.
     */
    async resetPinWithLicense(licenseCode, newPin) {
        const saved = await licenseService.getSavedLicense();
        if (!saved?.valid || !saved?.code) {
            throw new Error('No hay una licencia activa válida en este dispositivo.');
        }

        const entered = licenseService.normalizeLicenseCode(licenseCode);
        const savedNorm = licenseService.normalizeLicenseCode(saved.code);
        if (!entered || entered !== savedNorm) {
            throw new Error('El código de licencia ingresado no coincide con el de este comercio.');
        }

        const cleanNew = validatePinFormat(newPin);
        const current = await getRawRecord();
        await saveRawRecord({
            ...current,
            enabled: true,
            pinHash: hashPin(cleanNew),
            pinLength: cleanNew.length,
        });
        failedAttempts = 0;
        lockoutUntil = 0;
        this.unlockSession();
        return true;
    },

    isSessionUnlocked(autoLockMode = 'on_pos') {
        try {
            const unlocked = sessionStorage.getItem(UNLOCKED_KEY) === '1';
            if (!unlocked) return false;

            const lastActivity = Number(sessionStorage.getItem(LAST_ACTIVITY_KEY) || 0);
            const now = Date.now();
            if (autoLockMode === '5m' && lastActivity > 0 && now - lastActivity > 5 * 60 * 1000) {
                this.lockSession();
                return false;
            }
            if (autoLockMode === '15m' && lastActivity > 0 && now - lastActivity > 15 * 60 * 1000) {
                this.lockSession();
                return false;
            }
            return true;
        } catch {
            return false;
        }
    },

    touchActivity() {
        try {
            if (sessionStorage.getItem(UNLOCKED_KEY) === '1') {
                sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
            }
        } catch {
            // ignorar
        }
    },

    unlockSession() {
        try {
            sessionStorage.setItem(UNLOCKED_KEY, '1');
            sessionStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
        } catch {
            // ignorar
        }
        emitSecurityUpdate();
    },

    lockSession() {
        try {
            sessionStorage.removeItem(UNLOCKED_KEY);
            sessionStorage.removeItem(LAST_ACTIVITY_KEY);
        } catch {
            // ignorar
        }
        emitSecurityUpdate();
    },

    isRouteProtected(pathname, config) {
        if (!config?.enabled || !config?.hasPin) return false;
        if (!pathname || pathname === '/pos' || pathname.startsWith('/pos/')) return false;
        return (config.protectedRoutes || []).some(
            (r) => pathname === r || pathname.startsWith(`${r}/`)
        );
    },
};

export default securityService;
