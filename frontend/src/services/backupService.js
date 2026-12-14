import { db } from './db.js';

const LAST_BACKUP_KEY = 'last_backup_at';
const AUTO_BACKUP_KEY = 'auto_backup_enabled';
const BACKUP_DIR_HANDLE_KEY = 'backup_directory_handle';
const CUSTOMIZATION_KEYS = [
    'pos_product_icon',
    'pos_product_bg',
    'pos_product_icon_color',
    'pos_product_use_image',
    'pos_product_image',
];

const MONTH_NAMES_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function getTodayStamp(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/**
 * Devuelve el nombre de la subcarpeta mensual ordenada cronológicamente,
 * por ejemplo: "2026-12 - Diciembre".
 */
function getMonthFolderName(date = new Date()) {
    const y = date.getFullYear();
    const monthIndex = date.getMonth();
    const m = String(monthIndex + 1).padStart(2, '0');
    return `${y}-${m} - ${MONTH_NAMES_ES[monthIndex]}`;
}

function triggerBrowserDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

async function getSavedDirectoryHandle() {
    try {
        const row = await db.localHandles.get(BACKUP_DIR_HANDLE_KEY);
        return row?.handle || null;
    } catch {
        return null;
    }
}

/**
 * Verifica y (si corresponde) solicita permiso de escritura sobre la carpeta configurada.
 * Se ejecuta antes de leer todas las tablas para preservar el gesto de usuario (user activation).
 */
async function prepareDirectoryAccess({ allowPrompt = true } = {}) {
    if (typeof window === 'undefined' || typeof window.showDirectoryPicker !== 'function') {
        return { configured: false, granted: false, unsupported: true };
    }

    const handle = await getSavedDirectoryHandle();
    if (!handle) {
        return { configured: false, granted: false };
    }

    try {
        let permission = await handle.queryPermission({ mode: 'readwrite' });
        if (permission !== 'granted' && allowPrompt) {
            permission = await handle.requestPermission({ mode: 'readwrite' });
        }

        if (permission === 'granted') {
            return { configured: true, granted: true, handle, folderName: handle.name };
        }

        return {
            configured: true,
            granted: false,
            needsPermission: true,
            permission,
            folderName: handle.name,
        };
    } catch {
        return {
            configured: true,
            granted: false,
            needsPermission: true,
            folderName: handle.name,
        };
    }
}

async function writeToMonthlySubfolder(handle, fileName, content) {
    const monthFolder = getMonthFolderName();
    const monthDir = await handle.getDirectoryHandle(monthFolder, { create: true });
    const fileHandle = await monthDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
    return {
        folderName: handle.name,
        monthFolder,
        fileName,
    };
}

async function buildBackupPayload() {
    const [products, exchangeRates, sales, saleItems, payments, saleEdits, inventoryMovements, cashMovements, settings] =
        await Promise.all([
            db.products.toArray(),
            db.exchangeRates.toArray(),
            db.sales.toArray(),
            db.saleItems.toArray(),
            db.payments.toArray(),
            db.saleEdits.toArray(),
            db.inventoryMovements.toArray(),
            db.cashMovements.toArray(),
            db.settings.toArray(),
        ]);

    const customization = {};
    for (const key of CUSTOMIZATION_KEYS) {
        const val = localStorage.getItem(key);
        if (val !== null) customization[key] = val;
    }

    const now = new Date().toISOString();
    const payload = {
        app: 'Vectra POS',
        version: 1,
        exportedAt: now,
        tables: {
            products,
            exchangeRates,
            sales,
            saleItems,
            payments,
            saleEdits,
            inventoryMovements,
            cashMovements,
            settings,
        },
        customization,
    };

    return {
        payload,
        now,
        fileName: `vectra-pos-backup-${getTodayStamp()}.json`,
        counts: {
            products: products.length,
            sales: sales.length,
            exchangeRates: exchangeRates.length,
            cashMovements: cashMovements.length,
        },
    };
}

export const backupService = {
    supportsDirectoryPicker() {
        return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
    },

    getCurrentMonthFolderName() {
        return getMonthFolderName();
    },

    /**
     * Solicita almacenamiento persistente al navegador si la API está disponible.
     */
    async requestPersistentStorage() {
        try {
            if (navigator.storage?.persist) {
                return await navigator.storage.persist();
            }
        } catch {
            // Ignorar si el navegador no lo soporta
        }
        return false;
    },

    async getDirectoryStatus() {
        const supported = this.supportsDirectoryPicker();
        const currentMonthFolder = getMonthFolderName();
        if (!supported) {
            return {
                supported: false,
                configured: false,
                folderName: null,
                permission: null,
                currentMonthFolder,
            };
        }

        const handle = await getSavedDirectoryHandle();
        if (!handle) {
            return {
                supported: true,
                configured: false,
                folderName: null,
                permission: null,
                currentMonthFolder,
            };
        }

        let permission = 'prompt';
        try {
            permission = await handle.queryPermission({ mode: 'readwrite' });
        } catch {
            permission = 'prompt';
        }

        return {
            supported: true,
            configured: true,
            folderName: handle.name,
            permission,
            currentMonthFolder,
        };
    },

    /**
     * Abre el selector de carpeta del sistema operativo (una sola vez en PC) y guarda el handle en IndexedDB.
     */
    async selectBackupDirectory() {
        if (!this.supportsDirectoryPicker()) {
            throw new Error('Tu navegador no permite fijar una carpeta personalizada. Usa la descarga estándar.');
        }

        try {
            const handle = await window.showDirectoryPicker({
                id: 'vectra-pos-backups',
                mode: 'readwrite',
                startIn: 'documents',
            });

            let permission = await handle.queryPermission({ mode: 'readwrite' });
            if (permission !== 'granted') {
                permission = await handle.requestPermission({ mode: 'readwrite' });
            }

            if (permission !== 'granted') {
                throw new Error('Se requiere permiso de escritura en la carpeta para guardar copias automáticamente.');
            }

            await db.localHandles.put({
                key: BACKUP_DIR_HANDLE_KEY,
                handle,
                updated_at: new Date().toISOString(),
            });

            return {
                cancelled: false,
                folderName: handle.name,
                permission,
                currentMonthFolder: getMonthFolderName(),
            };
        } catch (err) {
            if (err?.name === 'AbortError') {
                return { cancelled: true };
            }
            throw err;
        }
    },

    async requestDirectoryPermission() {
        const handle = await getSavedDirectoryHandle();
        if (!handle) {
            throw new Error('No hay una carpeta configurada.');
        }
        const permission = await handle.requestPermission({ mode: 'readwrite' });
        return {
            granted: permission === 'granted',
            permission,
            folderName: handle.name,
        };
    },

    async clearBackupDirectory() {
        await db.localHandles.delete(BACKUP_DIR_HANDLE_KEY);
    },

    async getStatus() {
        const [productsCount, salesCount, ratesCount, movementsCount, cashMovementsCount, lastBackupEntry, directory] = await Promise.all([
            db.products.count(),
            db.sales.count(),
            db.exchangeRates.count(),
            db.inventoryMovements.count(),
            db.cashMovements.count(),
            db.settings.get(LAST_BACKUP_KEY),
            this.getDirectoryStatus(),
        ]);

        let persisted = false;
        try {
            if (navigator.storage?.persisted) {
                persisted = await navigator.storage.persisted();
            }
        } catch {
            persisted = false;
        }

        return {
            lastBackupAt: lastBackupEntry?.valor || null,
            persisted,
            autoBackupEnabled: await this.isAutoBackupEnabled(),
            directory,
            counts: {
                products: productsCount,
                sales: salesCount,
                exchangeRates: ratesCount,
                inventoryMovements: movementsCount,
                cashMovements: cashMovementsCount,
            },
        };
    },

    async isAutoBackupEnabled() {
        const row = await db.settings.get(AUTO_BACKUP_KEY);
        // Activado por defecto si nunca se ha configurado
        return row?.valor !== undefined ? Boolean(row.valor) : true;
    },

    async setAutoBackupEnabled(enabled) {
        await db.settings.put({
            clave: AUTO_BACKUP_KEY,
            valor: Boolean(enabled),
            updated_at: new Date().toISOString(),
        });
        return Boolean(enabled);
    },

    async needsDailyBackup() {
        const [salesCount, lastEntry] = await Promise.all([
            db.sales.count(),
            db.settings.get(LAST_BACKUP_KEY),
        ]);
        if (salesCount === 0) return { needed: false, salesCount: 0, lastBackupAt: null };
        const lastAt = lastEntry?.valor || null;
        if (!lastAt) return { needed: true, salesCount, lastBackupAt: null };
        const lastStamp = getTodayStamp(new Date(lastAt));
        return {
            needed: lastStamp !== getTodayStamp(),
            salesCount,
            lastBackupAt: lastAt,
        };
    },

    canShareFiles() {
        return typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
    },

    /**
     * Prepara el File .txt (contenido JSON) listo para compartir de forma síncrona dentro del clic.
     * Se usa text/plain (.txt) porque Chrome/Android bloquea application/json en Web Share API.
     */
    async prepareShareFile() {
        const { payload, now, counts } = await buildBackupPayload();
        const fileName = `vectra-pos-backup-${getTodayStamp()}.txt`;
        const file = new File([JSON.stringify(payload, null, 2)], fileName, {
            type: 'text/plain',
        });
        return { file, now, counts };
    },

    /**
     * Exporta toda la base IndexedDB + personalización visual.
     * Si hay una carpeta configurada en el dispositivo (PC), guarda allí dentro de una subcarpeta mensual.
     * De lo contrario (móvil o sin carpeta configurada), descarga por el navegador.
     */
    async exportBackup({ allowPrompt = true, fallbackWhenPermissionBlocked = false } = {}) {
        const dirAccess = await prepareDirectoryAccess({ allowPrompt });
        const { payload, now, fileName, counts } = await buildBackupPayload();
        const jsonString = JSON.stringify(payload, null, 2);

        if (dirAccess.granted && dirAccess.handle) {
            try {
                const written = await writeToMonthlySubfolder(dirAccess.handle, fileName, jsonString);
                await db.settings.put({
                    clave: LAST_BACKUP_KEY,
                    valor: now,
                    updated_at: now,
                });
                return {
                    saved: true,
                    exportedAt: now,
                    counts,
                    method: 'directory',
                    folderName: written.folderName,
                    monthFolder: written.monthFolder,
                    fileName: written.fileName,
                };
            } catch (err) {
                if (err?.name === 'NotFoundError') {
                    // La carpeta elegida fue movida o eliminada en Windows; respaldar vía descarga estándar
                    const blob = new Blob([jsonString], { type: 'application/json' });
                    triggerBrowserDownload(blob, fileName);
                    await db.settings.put({
                        clave: LAST_BACKUP_KEY,
                        valor: now,
                        updated_at: now,
                    });
                    return {
                        saved: true,
                        exportedAt: now,
                        counts,
                        method: 'download',
                        folderMissing: true,
                        missingFolderName: dirAccess.folderName,
                        fileName,
                    };
                }
                throw err;
            }
        }

        if (dirAccess.configured && dirAccess.needsPermission && !fallbackWhenPermissionBlocked) {
            return {
                saved: false,
                needsPermission: true,
                folderName: dirAccess.folderName,
                counts,
            };
        }

        const blob = new Blob([jsonString], { type: 'application/json' });
        triggerBrowserDownload(blob, fileName);

        await db.settings.put({
            clave: LAST_BACKUP_KEY,
            valor: now,
            updated_at: now,
        });

        return {
            saved: true,
            exportedAt: now,
            counts,
            method: 'download',
            fileName,
            directoryNotConfigured: this.supportsDirectoryPicker() && !dirAccess.configured,
            directoryPermissionRequired: Boolean(dirAccess.configured && dirAccess.needsPermission),
            folderName: dirAccess.needsPermission ? dirAccess.folderName : undefined,
        };
    },

    /**
     * Comparte el archivo de respaldo por WhatsApp / Drive usando Web Share API (móvil).
     * Si el navegador (ej. PC) no soporta compartir archivos, devuelve { shared: false, unsupported: true }
     * sin duplicar la descarga de "Descargar Copia".
     */
    async shareBackup(preBuilt = null) {
        const prepared = preBuilt || (await this.prepareShareFile());
        const { file, now, counts } = prepared;

        let canShare = false;
        try {
            canShare = this.canShareFiles() && navigator.canShare({ files: [file] });
        } catch {
            canShare = false;
        }

        if (!canShare) {
            return { shared: false, unsupported: true, counts };
        }

        try {
            await navigator.share({
                files: [file],
                title: 'Respaldo Vectra POS',
                text: `Copia de seguridad de Vectra POS (${counts.products} productos, ${counts.sales} ventas).`,
            });
            await db.settings.put({
                clave: LAST_BACKUP_KEY,
                valor: now,
                updated_at: now,
            });
            return { shared: true, exportedAt: now, counts };
        } catch (err) {
            if (err?.name === 'AbortError') {
                return { cancelled: true };
            }
            return { shared: false, unsupported: true, error: err?.message, counts };
        }
    },

    /**
     * Si el respaldo automático diario está activo y hoy aún no se ha descargado copia,
     * guarda la copia en la carpeta configurada (por mes) o la descarga automáticamente.
     */
    async runAutoBackupIfDue() {
        const enabled = await this.isAutoBackupEnabled();
        if (!enabled) return { downloaded: false, reason: 'disabled' };

        const { needed } = await this.needsDailyBackup();
        if (!needed) return { downloaded: false, reason: 'already_backed_up_today' };

        const res = await this.exportBackup({
            allowPrompt: false,
            fallbackWhenPermissionBlocked: true,
        });

        if (res.needsPermission) {
            return {
                downloaded: false,
                needsPermission: true,
                folderName: res.folderName,
            };
        }

        return { downloaded: true, ...res };
    },

    /**
     * Si hay carpeta configurada y el navegador soporta showOpenFilePicker, abre la búsqueda
     * directamente dentro de la carpeta de respaldos. Devuelve null si debe usarse <input type="file">.
     */
    async pickBackupFileFromDirectory() {
        if (typeof window === 'undefined' || typeof window.showOpenFilePicker !== 'function') {
            return { supported: false };
        }

        const handle = await getSavedDirectoryHandle();
        if (!handle) {
            return { supported: false };
        }

        try {
            const [fileHandle] = await window.showOpenFilePicker({
                startIn: handle,
                multiple: false,
                types: [
                    {
                        description: 'Copia de seguridad Vectra POS',
                        accept: {
                            'application/json': ['.json'],
                            'text/plain': ['.txt'],
                        },
                    },
                ],
            });
            const file = await fileHandle.getFile();
            return { supported: true, file };
        } catch (err) {
            if (err?.name === 'AbortError') {
                return { supported: true, cancelled: true };
            }
            return { supported: false };
        }
    },

    /**
     * Restaura un archivo JSON exportado previamente, reemplazando las tablas locales de forma atómica.
     */
    async importBackup(file) {
        if (!file) throw new Error('Selecciona un archivo JSON válido.');

        const text = await file.text();
        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch {
            throw new Error('El archivo no tiene un formato JSON válido.');
        }

        if (!parsed || parsed.app !== 'Vectra POS' || !parsed.tables) {
            throw new Error('El archivo no corresponde a una copia de seguridad de Vectra POS.');
        }

        const {
            products = [],
            exchangeRates = [],
            sales = [],
            saleItems = [],
            payments = [],
            saleEdits = [],
            inventoryMovements = [],
            cashMovements = [],
            settings = [],
        } = parsed.tables;

        await db.transaction(
            'rw',
            db.products,
            db.exchangeRates,
            db.sales,
            db.saleItems,
            db.payments,
            db.saleEdits,
            db.inventoryMovements,
            db.cashMovements,
            db.settings,
            async () => {
                await Promise.all([
                    db.products.clear(),
                    db.exchangeRates.clear(),
                    db.sales.clear(),
                    db.saleItems.clear(),
                    db.payments.clear(),
                    db.saleEdits.clear(),
                    db.inventoryMovements.clear(),
                    db.cashMovements.clear(),
                    db.settings.clear(),
                ]);

                if (products.length) await db.products.bulkPut(products);
                if (exchangeRates.length) await db.exchangeRates.bulkPut(exchangeRates);
                if (sales.length) await db.sales.bulkPut(sales);
                if (saleItems.length) await db.saleItems.bulkPut(saleItems);
                if (payments.length) await db.payments.bulkPut(payments);
                if (saleEdits.length) await db.saleEdits.bulkPut(saleEdits);
                if (inventoryMovements.length) await db.inventoryMovements.bulkPut(inventoryMovements);
                if (cashMovements.length) await db.cashMovements.bulkPut(cashMovements);
                if (settings.length) await db.settings.bulkPut(settings);
            }
        );

        if (parsed.customization && typeof parsed.customization === 'object') {
            for (const key of CUSTOMIZATION_KEYS) {
                if (parsed.customization[key] !== undefined) {
                    localStorage.setItem(key, parsed.customization[key]);
                }
            }
        }

        window.dispatchEvent(new CustomEvent('vectra:config-updated'));
        return {
            products: products.length,
            sales: sales.length,
            exchangeRates: exchangeRates.length,
        };
    },

    /**
     * Exporta el historial de ventas en formato CSV compatible con Excel / Google Sheets.
     * Si hay carpeta configurada en PC, lo guarda también dentro de la subcarpeta del mes actual.
     */
    async exportSalesCsv() {
        const dirAccess = await prepareDirectoryAccess({ allowPrompt: true });
        const [sales, items] = await Promise.all([db.sales.toArray(), db.saleItems.toArray()]);
        if (sales.length === 0) {
            throw new Error('No hay ventas registradas para exportar.');
        }

        const itemsBySale = new Map();
        for (const item of items) {
            const list = itemsBySale.get(Number(item.venta_id)) || [];
            list.push(`${item.cantidad}x ${item.nombre_producto}`);
            itemsBySale.set(Number(item.venta_id), list);
        }

        const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const headers = ['Factura', 'Fecha', 'Moneda', 'Tasa BCV', 'Total USD', 'Total Bs', 'Productos', 'Estado'];
        const rows = sales
            .sort((a, b) => new Date(b.fecha_venta) - new Date(a.fecha_venta))
            .map((s) => [
                s.numero_factura,
                new Date(s.fecha_venta).toLocaleString('es-VE'),
                s.moneda_venta,
                Number(s.tasa_bcv_usada || 0).toFixed(4),
                (Number(s.total_usd_centavos || 0) / 100).toFixed(2),
                (Number(s.total_bs_centavos || 0) / 100).toFixed(2),
                (itemsBySale.get(Number(s.id)) || []).join(' | '),
                s.estado || 'completada',
            ]);

        const csvContent = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
        const fileName = `vectra-pos-ventas-${getTodayStamp()}.csv`;

        if (dirAccess.granted && dirAccess.handle) {
            try {
                const written = await writeToMonthlySubfolder(dirAccess.handle, fileName, csvContent);
                return {
                    count: sales.length,
                    method: 'directory',
                    folderName: written.folderName,
                    monthFolder: written.monthFolder,
                    fileName: written.fileName,
                };
            } catch (err) {
                if (err?.name !== 'NotFoundError') throw err;
            }
        }

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        triggerBrowserDownload(blob, fileName);

        return {
            count: sales.length,
            method: 'download',
            fileName,
        };
    },
};

export default backupService;
