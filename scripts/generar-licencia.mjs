#!/usr/bin/env node
/**
 * Generador CLI de licencias v2 para Vectra POS.
 * Uso:
 *   node scripts/generar-licencia.mjs "Puesto de Sopas El Sabor" PERM
 *   node scripts/generar-licencia.mjs "Bodega La Esquina" 30d
 *   node scripts/generar-licencia.mjs "Bodega La Esquina" 1y
 *   node scripts/generar-licencia.mjs "Bodega La Esquina" 2027-06-30
 *   node scripts/generar-licencia.mjs "Bodega La Esquina" 15d --trial
 */
import crypto from 'node:crypto';

const LICENSE_EPOCH_MS = Date.UTC(2025, 0, 1);
const PERM_EXP_DAY = 0xffff;
const LICENSE_V2_VERSION = 2;

const PLAN_TIMED = 0;
const PLAN_PERM = 1;
const PLAN_TRIAL = 2;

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

function getDerivedKeys() {
    const root = Buffer.alloc(32);
    for (let i = 0; i < 32; i++) {
        root[i] = _KA[i] ^ _KB[i];
    }
    return {
        kMac: crypto.createHmac('sha256', root).update('vectra:v2:auth:2026', 'utf8').digest(),
        kMask: crypto.createHmac('sha256', root).update('vectra:v2:obf:2026', 'utf8').digest(),
    };
}

function hmac256(key, ...parts) {
    const h = crypto.createHmac('sha256', key);
    for (const p of parts) {
        h.update(typeof p === 'string' ? Buffer.from(p, 'utf8') : p);
    }
    return h.digest();
}

function normalizeBusinessName(name) {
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

function isoDateToDayNumber(isoStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return null;
    const [y, m, d] = isoStr.split('-').map(Number);
    const utc = Date.UTC(y, m - 1, d);
    const dt = new Date(utc);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
        return null;
    }
    return Math.floor((utc - LICENSE_EPOCH_MS) / 86400000);
}

function dayNumberToFormatted(dayNum) {
    const dt = new Date(LICENSE_EPOCH_MS + dayNum * 86400000);
    const d = String(dt.getUTCDate()).padStart(2, '0');
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const y = dt.getUTCFullYear();
    return `${d}/${m}/${y}`;
}

function encodeBase32Crockford(bytes) {
    let buffer = 0;
    let bits = 0;
    let out = '';
    for (let i = 0; i < bytes.length; i++) {
        buffer = (buffer << 8) | bytes[i];
        bits += 8;
        while (bits >= 5) {
            bits -= 5;
            out += B32_ALPHABET[(buffer >>> bits) & 31];
        }
    }
    return out.match(/.{1,4}/g).join('-');
}

function generateLicenseV2(businessName, planType, expDay) {
    const issuedDay = getTodayDayNumber();
    if (issuedDay < 0 || issuedDay >= PERM_EXP_DAY) {
        throw new Error('Fecha del sistema fuera de rango.');
    }
    if (planType !== PLAN_PERM && (expDay < issuedDay || expDay >= PERM_EXP_DAY)) {
        throw new Error('La fecha de vencimiento debe ser igual o posterior a hoy.');
    }

    const nonce = crypto.randomBytes(3);
    const plainMeta = Buffer.from([
        ((LICENSE_V2_VERSION & 0x0f) << 4) | (planType & 0x0f),
        (issuedDay >> 8) & 0xff,
        issuedDay & 0xff,
        (expDay >> 8) & 0xff,
        expDay & 0xff,
    ]);

    const { kMac, kMask } = getDerivedKeys();

    const metaMask = hmac256(kMask, 'META', nonce).subarray(0, 5);
    const maskedMeta = Buffer.alloc(5);
    for (let i = 0; i < 5; i++) maskedMeta[i] = plainMeta[i] ^ metaMask[i];

    const normalizedName = normalizeBusinessName(businessName);
    const mac = hmac256(kMac, normalizedName, Buffer.from([0x00]), nonce, plainMeta).subarray(0, 7);

    const nonceMask = hmac256(kMask, 'NONCE', mac).subarray(0, 3);
    const obfNonce = Buffer.alloc(3);
    for (let i = 0; i < 3; i++) obfNonce[i] = nonce[i] ^ nonceMask[i];

    const raw = Buffer.concat([maskedMeta, obfNonce, mac]);
    const permuted = Buffer.alloc(15);
    for (let i = 0; i < 15; i++) permuted[i] = raw[PERM_TABLE[i]];

    return {
        code: encodeBase32Crockford(permuted),
        issuedDay,
        expDay,
        planType,
    };
}

function parseArgs() {
    const args = process.argv.slice(2);
    const flags = new Set(args.filter((a) => a.startsWith('--')));
    const positional = args.filter((a) => !a.startsWith('--'));
    const [businessName, expArg = 'PERM'] = positional;

    if (!businessName) {
        console.error(
            'Uso: node scripts/generar-licencia.mjs "<Nombre del Negocio>" [PERM | 7d | 15d | 30d | 1m | 3m | 1y | YYYY-MM-DD] [--trial]'
        );
        process.exit(1);
    }

    const isTrialFlag = flags.has('--trial');
    const upper = expArg.toUpperCase();
    const today = getTodayDayNumber();

    if (upper === 'PERM') {
        return { businessName, planType: PLAN_PERM, expDay: PERM_EXP_DAY };
    }

    const relMatch = /^(\d+)([DMY])$/i.exec(expArg);
    if (relMatch) {
        const amount = Number(relMatch[1]);
        const unit = relMatch[2].toUpperCase();
        const now = new Date();
        const target = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
        if (unit === 'D') target.setUTCDate(target.getUTCDate() + amount);
        else if (unit === 'M') target.setUTCMonth(target.getUTCMonth() + amount);
        else if (unit === 'Y') target.setUTCFullYear(target.getUTCFullYear() + amount);
        const expDay = Math.floor((target.getTime() - LICENSE_EPOCH_MS) / 86400000);
        return {
            businessName,
            planType: isTrialFlag ? PLAN_TRIAL : PLAN_TIMED,
            expDay,
        };
    }

    const expDay = isoDateToDayNumber(expArg);
    if (expDay === null || expDay < today) {
        console.error('Vigencia inválida o anterior a hoy. Usa PERM, 30d, 1m, 1y o YYYY-MM-DD.');
        process.exit(1);
    }

    return {
        businessName,
        planType: isTrialFlag ? PLAN_TRIAL : PLAN_TIMED,
        expDay,
    };
}

const { businessName, planType, expDay } = parseArgs();
const res = generateLicenseV2(businessName, planType, expDay);
const planLabel =
    res.planType === PLAN_PERM
        ? 'Permanente'
        : res.planType === PLAN_TRIAL
          ? 'Prueba'
          : 'Temporal / Renovación';

console.log('\n=== Licencia Vectra POS v2 Generada ===');
console.log(`Negocio : ${businessName.trim()}`);
console.log(`Tipo    : ${planLabel}`);
console.log(`Emitida : ${dayNumberToFormatted(res.issuedDay)}`);
console.log(`Vigencia: ${res.planType === PLAN_PERM ? 'Sin vencimiento' : dayNumberToFormatted(res.expDay)}`);
console.log(`Código  : ${res.code}\n`);
