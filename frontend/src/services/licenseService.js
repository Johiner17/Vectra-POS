import db from './db';
import { settingsRepository } from './settingsRepository';

const LICENSE_STORAGE_KEY = 'app_license';
const LICENSE_META_KEY = 'app_license_meta';
const LS_META_KEY = 'vpos_lic_meta_v2';

// Solo para validar licencias heredadas (VPOS-*) ya guardadas previamente en el dispositivo
const LEGACY_LICENSE_SECRET = 'VECTRA-POS-VE-2026-SOPA-KEY-94F2';

// Epoch 2025-01-01 UTC
const LICENSE_EPOCH_MS = Date.UTC(2025, 0, 1);
const PERM_EXP_DAY = 0xffff;
const LICENSE_V2_VERSION = 2;

export const LICENSE_PLANS = {
    TIMED: 0,
    PERMANENT: 1,
    TRIAL: 2,
};

const B32_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PERM_TABLE = [9, 2, 13, 0, 7, 11, 4, 14, 1, 6, 10, 3, 12, 5, 8];

const _KA = [
    0x91, 0x4c, 0xe7, 0x23, 0x5a, 0x8f, 0x19, 0xd4,
    0x62, 0xb8, 0x0e, 0x77, 0xc3, 0x35, 0xa1, 0x4d,
    0x86, 0x1f, 0x52, 0xe9, 0x04, 0xbb, 0x73, 0x2c,
    0xd8, 0x69, 0x3e, 0xf1, 0x48, 0x95, 0x27, 0xc0,
];
const _KB = [
    0x37, 0xa2, 0x59, 0x8e, 0x11, 0x64, 0xc7, 0x2b,
    0x9f, 0x05, 0xe2, 0x38, 0x7d, 0xd1, 0x44, 0x9a,
    0x20, 0xf3, 0x6b, 0x17, 0x8c, 0x4e, 0xd5, 0x09,
    0x61, 0xba, 0x83, 0x2f, 0x5c, 0xe4, 0x76, 0x13,
];

const textEncoder = new TextEncoder();

function utf8Bytes(str) {
    return textEncoder.encode(String(str || ''));
}

function concatBytes(...arrays) {
    const total = arrays.reduce((acc, a) => acc + a.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const a of arrays) {
        out.set(a, offset);
        offset += a.length;
    }
    return out;
}

const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA_H0 = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

/**
 * Implementación pura en JS de SHA-256 sobre bytes para que funcione
 * offline tanto en https:// como en http://192.168.x.x.
 */
export function sha256Bytes(input) {
    const data = input instanceof Uint8Array ? input : utf8Bytes(input);
    const len = data.length;
    const totalLen = Math.ceil((len + 9) / 64) * 64;
    const padded = new Uint8Array(totalLen);
    padded.set(data);
    padded[len] = 0x80;

    const bitLen = len * 8;
    const hiBits = Math.floor(bitLen / 0x100000000);
    const loBits = bitLen >>> 0;
    padded[totalLen - 8] = (hiBits >>> 24) & 0xff;
    padded[totalLen - 7] = (hiBits >>> 16) & 0xff;
    padded[totalLen - 6] = (hiBits >>> 8) & 0xff;
    padded[totalLen - 5] = hiBits & 0xff;
    padded[totalLen - 4] = (loBits >>> 24) & 0xff;
    padded[totalLen - 3] = (loBits >>> 16) & 0xff;
    padded[totalLen - 2] = (loBits >>> 8) & 0xff;
    padded[totalLen - 1] = loBits & 0xff;

    const hash = new Uint32Array(SHA_H0);
    const w = new Uint32Array(64);
    const rotr = (v, n) => (v >>> n) | (v << (32 - n));

    for (let offset = 0; offset < totalLen; offset += 64) {
        for (let i = 0; i < 16; i++) {
            const idx = offset + i * 4;
            w[i] =
                ((padded[idx] << 24) |
                    (padded[idx + 1] << 16) |
                    (padded[idx + 2] << 8) |
                    padded[idx + 3]) >>>
                0;
        }
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
            const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }

        let [a, b, c, d, e, f, g, h] = hash;
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            const ch = (e & f) ^ (~e & g);
            const temp1 = (h + S1 + ch + SHA_K[i] + w[i]) >>> 0;
            const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const temp2 = (S0 + maj) >>> 0;

            h = g;
            g = f;
            f = e;
            e = (d + temp1) >>> 0;
            d = c;
            c = b;
            b = a;
            a = (temp1 + temp2) >>> 0;
        }

        hash[0] = (hash[0] + a) >>> 0;
        hash[1] = (hash[1] + b) >>> 0;
        hash[2] = (hash[2] + c) >>> 0;
        hash[3] = (hash[3] + d) >>> 0;
        hash[4] = (hash[4] + e) >>> 0;
        hash[5] = (hash[5] + f) >>> 0;
        hash[6] = (hash[6] + g) >>> 0;
        hash[7] = (hash[7] + h) >>> 0;
    }

    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) {
        out[i * 4] = (hash[i] >>> 24) & 0xff;
        out[i * 4 + 1] = (hash[i] >>> 16) & 0xff;
        out[i * 4 + 2] = (hash[i] >>> 8) & 0xff;
        out[i * 4 + 3] = hash[i] & 0xff;
    }
    return out;
}

export function sha256Hex(input) {
    const bytes = sha256Bytes(input);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
}

function hmacSha256Bytes(keyBytes, messageBytes) {
    const blockSize = 64;
    const normalizedKey = keyBytes.length > blockSize ? sha256Bytes(keyBytes) : keyBytes;
    const keyPad = new Uint8Array(blockSize);
    keyPad.set(normalizedKey);

    const iKeyPad = new Uint8Array(blockSize);
    const oKeyPad = new Uint8Array(blockSize);
    for (let i = 0; i < blockSize; i++) {
        iKeyPad[i] = keyPad[i] ^ 0x36;
        oKeyPad[i] = keyPad[i] ^ 0x5c;
    }

    const inner = sha256Bytes(concatBytes(iKeyPad, messageBytes));
    return sha256Bytes(concatBytes(oKeyPad, inner));
}

function getDerivedKeys() {
    const root = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
        root[i] = _KA[i] ^ _KB[i];
    }
    return {
        kMac: hmacSha256Bytes(root, utf8Bytes('vectra:v2:auth:2026')),
        kMask: hmacSha256Bytes(root, utf8Bytes('vectra:v2:obf:2026')),
    };
}

/** Normaliza el nombre del negocio para evitar fallos por mayúsculas o espacios extras */
export function normalizeBusinessName(name) {
    return String(name || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ');
}

function getTodayDayNumber() {
    const now = new Date();
    const utcMidnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor((utcMidnight - LICENSE_EPOCH_MS) / 86400000);
}

function dayNumberToFormattedDate(dayNum) {
    const dt = new Date(LICENSE_EPOCH_MS + dayNum * 86400000);
    const d = String(dt.getUTCDate()).padStart(2, '0');
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const y = dt.getUTCFullYear();
    return `${d}/${m}/${y}`;
}

function compactDateToDayNumber(compact) {
    const y = Number(compact.slice(0, 4));
    const m = Number(compact.slice(4, 6));
    const d = Number(compact.slice(6, 8));
    return Math.floor((Date.UTC(y, m - 1, d) - LICENSE_EPOCH_MS) / 86400000);
}

function decodeBase32Crockford(rawCode) {
    const cleaned = String(rawCode || '')
        .trim()
        .toUpperCase()
        .replace(/[\s-]/g, '')
        .replace(/O/g, '0')
        .replace(/[IL]/g, '1');

    if (cleaned.length !== 24) return null;

    let buffer = 0;
    let bits = 0;
    const out = new Uint8Array(15);
    let idx = 0;

    for (let i = 0; i < cleaned.length; i++) {
        const val = B32_ALPHABET.indexOf(cleaned[i]);
        if (val === -1) return null;
        buffer = (buffer << 5) | val;
        bits += 5;
        if (bits >= 8) {
            bits -= 8;
            out[idx++] = (buffer >>> bits) & 0xff;
        }
    }
    return { bytes: out, canonicalRaw: cleaned };
}

export function formatCanonicalV2Code(canonicalRaw) {
    return String(canonicalRaw || '').match(/.{1,4}/g)?.join('-') || '';
}

export function normalizeLicenseCode(rawCode) {
    const str = String(rawCode || '').trim().toUpperCase();
    if (str.startsWith('VPOS-')) return str;
    const decoded = decodeBase32Crockford(str);
    return decoded ? formatCanonicalV2Code(decoded.canonicalRaw) : str;
}

function constantTimeEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
        diff |= a[i] ^ b[i];
    }
    return diff === 0;
}

/**
 * Decodifica y valida criptográficamente un código v2 (24 caracteres Crockford Base32).
 */
export function verifyV2LicenseCode(businessName, rawCode, referenceTodayDay = getTodayDayNumber()) {
    const cleanName = String(businessName || '').trim();
    if (!cleanName) {
        return { valid: false, reason: 'Ingresa el nombre del negocio.' };
    }

    const decoded = decodeBase32Crockford(rawCode);
    if (!decoded) {
        return {
            valid: false,
            reason: 'Formato de código inválido. Debe tener 24 caracteres (XXXX-XXXX-XXXX-XXXX-XXXX-XXXX).',
        };
    }

    const permuted = decoded.bytes;
    const raw = new Uint8Array(15);
    for (let i = 0; i < 15; i++) {
        raw[PERM_TABLE[i]] = permuted[i];
    }

    const maskedMeta = raw.slice(0, 5);
    const obfNonce = raw.slice(5, 8);
    const mac = raw.slice(8, 15);

    const { kMac, kMask } = getDerivedKeys();

    const nonceMask = hmacSha256Bytes(kMask, concatBytes(utf8Bytes('NONCE'), mac)).slice(0, 3);
    const nonce = new Uint8Array(3);
    for (let i = 0; i < 3; i++) {
        nonce[i] = obfNonce[i] ^ nonceMask[i];
    }

    const metaMask = hmacSha256Bytes(kMask, concatBytes(utf8Bytes('META'), nonce)).slice(0, 5);
    const plainMeta = new Uint8Array(5);
    for (let i = 0; i < 5; i++) {
        plainMeta[i] = maskedMeta[i] ^ metaMask[i];
    }

    const normalizedName = normalizeBusinessName(cleanName);
    const macInput = concatBytes(utf8Bytes(normalizedName), new Uint8Array([0x00]), nonce, plainMeta);
    const expectedMac = hmacSha256Bytes(kMac, macInput).slice(0, 7);

    if (!constantTimeEqual(mac, expectedMac)) {
        return { valid: false, reason: 'El código no corresponde a este negocio o es inválido.' };
    }

    const version = (plainMeta[0] >> 4) & 0x0f;
    const planType = plainMeta[0] & 0x0f;
    const issuedDay = (plainMeta[1] << 8) | plainMeta[2];
    const expDay = (plainMeta[3] << 8) | plainMeta[4];

    if (version !== LICENSE_V2_VERSION || ![0, 1, 2].includes(planType)) {
        return { valid: false, reason: 'Licencia corrupta o versión incompatible.' };
    }

    const isPermanent = planType === LICENSE_PLANS.PERMANENT;
    if (isPermanent && expDay !== PERM_EXP_DAY) {
        return { valid: false, reason: 'Licencia inválida.' };
    }
    if (!isPermanent && (expDay === PERM_EXP_DAY || expDay < issuedDay)) {
        return { valid: false, reason: 'Vigencia de licencia inválida.' };
    }

    const canonicalCode = formatCanonicalV2Code(decoded.canonicalRaw);
    const codeHash = sha256Hex(canonicalCode);

    if (!isPermanent && referenceTodayDay > expDay) {
        const formatted = dayNumberToFormattedDate(expDay);
        return {
            valid: false,
            expired: true,
            version: 2,
            planType,
            issuedDay,
            expDay,
            isPermanent: false,
            canonicalCode,
            codeHash,
            expiresAt: formatted,
            reason: `La licencia venció el ${formatted}. Solicita un código de renovación.`,
        };
    }

    return {
        valid: true,
        expired: false,
        version: 2,
        planType,
        issuedDay,
        expDay,
        isPermanent,
        canonicalCode,
        codeHash,
        expiresAt: isPermanent ? 'Permanente' : dayNumberToFormattedDate(expDay),
    };
}

/**
 * Validación heredada SOLO para licencias VPOS-* ya instaladas antes de la v2.
 */
function verifyLegacyVposCode(businessName, rawCode, referenceTodayDay = getTodayDayNumber()) {
    const cleanName = String(businessName || '').trim();
    if (!cleanName) {
        return { valid: false, reason: 'Ingresa el nombre del negocio.' };
    }

    const code = String(rawCode || '').trim().toUpperCase();
    const parts = code.split('-');
    if (parts.length !== 3 || parts[0] !== 'VPOS') {
        return { valid: false, reason: 'Formato de código inválido.' };
    }

    const [, expPart, sigPart] = parts;
    if (expPart !== 'PERM' && !/^\d{8}$/.test(expPart)) {
        return { valid: false, reason: 'Fecha de licencia inválida en el código.' };
    }

    const normalized = normalizeBusinessName(cleanName);
    const payload = `${normalized}|${expPart}|${LEGACY_LICENSE_SECRET}`;
    const expectedSig = sha256Hex(payload).slice(0, 8).toUpperCase();
    if (sigPart !== expectedSig) {
        return { valid: false, reason: 'El código no corresponde a este negocio o es inválido.' };
    }

    if (expPart !== 'PERM') {
        const expDay = compactDateToDayNumber(expPart);
        const formatted = `${expPart.slice(6, 8)}/${expPart.slice(4, 6)}/${expPart.slice(0, 4)}`;
        if (referenceTodayDay > expDay) {
            return {
                valid: false,
                expired: true,
                version: 1,
                isPermanent: false,
                expDay,
                expiresAt: formatted,
                reason: `La licencia venció el ${formatted}. Solicita un código de renovación.`,
            };
        }
        return { valid: true, expired: false, version: 1, isPermanent: false, expDay, expiresAt: formatted, expPart };
    }

    return { valid: true, expired: false, version: 1, isPermanent: true, expiresAt: 'Permanente', expPart: 'PERM' };
}

/**
 * Valida códigos (en nuevas activaciones solo acepta v2).
 */
export function verifyLicenseCode(businessName, rawCode) {
    return verifyV2LicenseCode(businessName, rawCode);
}

function readLocalMeta() {
    try {
        const raw = localStorage.getItem(LS_META_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

function writeLocalMeta(meta) {
    try {
        localStorage.setItem(LS_META_KEY, JSON.stringify(meta));
    } catch {
        // Ignorar si almacenamiento privado bloquea localStorage
    }
}

async function readSecurityMeta() {
    const dbRow = await db.settings.get(LICENSE_META_KEY);
    const dbVal = dbRow?.valor || {};
    const lsVal = readLocalMeta() || {};

    const retiredSet = new Set([
        ...(Array.isArray(dbVal.retiredHashes) ? dbVal.retiredHashes : []),
        ...(Array.isArray(lsVal.retiredHashes) ? lsVal.retiredHashes : []),
    ]);

    return {
        highWaterDay: Math.max(Number(dbVal.highWaterDay) || 0, Number(lsVal.highWaterDay) || 0),
        minIssuedDay: Math.max(Number(dbVal.minIssuedDay) || 0, Number(lsVal.minIssuedDay) || 0),
        retiredHashes: Array.from(retiredSet).slice(-120),
    };
}

async function writeSecurityMeta(meta) {
    const payload = {
        highWaterDay: Number(meta.highWaterDay) || 0,
        minIssuedDay: Number(meta.minIssuedDay) || 0,
        retiredHashes: Array.isArray(meta.retiredHashes) ? meta.retiredHashes.slice(-120) : [],
    };
    await db.settings.put({
        clave: LICENSE_META_KEY,
        valor: payload,
        updated_at: new Date().toISOString(),
    });
    writeLocalMeta(payload);
}

export const licenseService = {
    normalizeLicenseCode,

    async getSavedLicense() {
        const row = await db.settings.get(LICENSE_STORAGE_KEY);
        if (!row?.valor) return null;

        const { businessName, code } = row.valor;
        const systemToday = getTodayDayNumber();
        const meta = await readSecurityMeta();

        // Actualizar marca de agua de fecha si el reloj del sistema avanzó dentro de un rango sano
        let highWaterDay = meta.highWaterDay;
        if (systemToday >= 0 && systemToday <= 18262 && systemToday > highWaterDay) {
            highWaterDay = systemToday;
            await writeSecurityMeta({ ...meta, highWaterDay });
        }

        const effectiveToday = Math.max(systemToday, highWaterDay);
        const isLegacy = String(code || '').trim().toUpperCase().startsWith('VPOS-');

        const check = isLegacy
            ? verifyLegacyVposCode(businessName, code, effectiveToday)
            : verifyV2LicenseCode(businessName, code, effectiveToday);

        // Detectar retroceso manual del reloj antes de la fecha de emisión (solo v2)
        if (!isLegacy && check.issuedDay !== undefined && systemToday < check.issuedDay - 1) {
            return {
                businessName,
                code,
                ...check,
                valid: false,
                reason: 'La fecha del dispositivo es anterior a la emisión de la licencia. Verifica la fecha y hora de tu equipo.',
            };
        }

        // Si ya expiró, retirar el hash para que no pueda reingresarse
        if (check.expired && check.codeHash && !meta.retiredHashes.includes(check.codeHash)) {
            await writeSecurityMeta({
                ...meta,
                highWaterDay,
                retiredHashes: [...meta.retiredHashes, check.codeHash],
            });
        }

        return {
            businessName,
            code,
            ...check,
        };
    },

    async activateLicense(businessName, rawCode) {
        const trimmedCode = String(rawCode || '').trim().toUpperCase();
        if (trimmedCode.startsWith('VPOS-')) {
            throw new Error(
                'Este formato de código anterior ya no es válido para nuevas activaciones. Solicita un código actualizado.'
            );
        }

        const systemToday = getTodayDayNumber();
        const meta = await readSecurityMeta();
        let highWaterDay = meta.highWaterDay;
        if (systemToday >= 0 && systemToday <= 18262 && systemToday > highWaterDay) {
            highWaterDay = systemToday;
        }
        const effectiveToday = Math.max(systemToday, highWaterDay);

        const check = verifyV2LicenseCode(businessName, rawCode, effectiveToday);
        if (!check.valid) {
            if (check.expired && check.codeHash && !meta.retiredHashes.includes(check.codeHash)) {
                await writeSecurityMeta({
                    ...meta,
                    highWaterDay,
                    retiredHashes: [...meta.retiredHashes, check.codeHash],
                });
            }
            throw new Error(check.reason);
        }

        if (systemToday < check.issuedDay - 1) {
            throw new Error(
                'La fecha de este dispositivo está atrasada respecto a la emisión del código. Ajusta la fecha y hora.'
            );
        }

        if (meta.retiredHashes.includes(check.codeHash)) {
            throw new Error('Este código ya fue utilizado o reemplazado en este dispositivo. Solicita uno nuevo.');
        }

        if (meta.minIssuedDay > 0 && check.issuedDay < meta.minIssuedDay) {
            throw new Error(
                'Este código es anterior a la última licencia activada en este dispositivo. Solicita un código vigente.'
            );
        }

        const cleanName = String(businessName).trim();
        const canonicalCode = check.canonicalCode;
        const retiredSet = new Set(meta.retiredHashes);

        // Si había una licencia previa distinta, retirarla para que no pueda reutilizarse luego
        const existing = await db.settings.get(LICENSE_STORAGE_KEY);
        if (existing?.valor?.code) {
            const prevNorm = normalizeLicenseCode(existing.valor.code);
            if (prevNorm && prevNorm !== canonicalCode) {
                retiredSet.add(sha256Hex(prevNorm));
            }
        }

        await writeSecurityMeta({
            highWaterDay,
            minIssuedDay: Math.max(meta.minIssuedDay, check.issuedDay),
            retiredHashes: Array.from(retiredSet),
        });

        await db.settings.put({
            clave: LICENSE_STORAGE_KEY,
            valor: {
                businessName: cleanName,
                code: canonicalCode,
                version: 2,
                planType: check.planType,
                activatedAt: new Date().toISOString(),
            },
            updated_at: new Date().toISOString(),
        });

        // Sincronizar el nombre del negocio en la configuración de la app
        await settingsRepository.saveConfig({ empresa_nombre: cleanName });

        return {
            businessName: cleanName,
            code: canonicalCode,
            ...check,
        };
    },

    async clearLicense() {
        const existing = await db.settings.get(LICENSE_STORAGE_KEY);
        if (existing?.valor?.code) {
            const meta = await readSecurityMeta();
            const norm = normalizeLicenseCode(existing.valor.code);
            const retiredSet = new Set(meta.retiredHashes);
            if (norm) retiredSet.add(sha256Hex(norm));
            await writeSecurityMeta({ ...meta, retiredHashes: Array.from(retiredSet) });
        }
        await db.settings.delete(LICENSE_STORAGE_KEY);
    },
};
