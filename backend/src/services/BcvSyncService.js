/**
 * Sincroniza y conserva la última tasa oficial publicada por DolarApi.
 * La fecha de vigencia puede ser un día hábil futuro.
 */
const dbManager = require('../database/database');

class BcvSyncService {
    constructor() {
        this.syncInterval = null;
        this.isSyncing = false;
        this.lastStatus = null;
        this.lastAttempt = null;
        this.lastSuccess = null;
    }

    async fetchRate() {
        const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial/ultimo', {
            signal: AbortSignal.timeout(8000)
        });
        if (!res.ok) throw new Error(`DolarApi HTTP ${res.status}`);

        const data = await res.json();
        const tasa = Number(data?.promedio);
        const fechaActualizacion = data?.fechaActualizacion;
        const fecha = typeof fechaActualizacion === 'string'
            ? fechaActualizacion.slice(0, 10)
            : '';

        if (
            !Number.isFinite(tasa) ||
            tasa <= 0 ||
            !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
            !Number.isFinite(Date.parse(fechaActualizacion))
        ) {
            throw new Error('Respuesta inválida de DolarApi /oficial/ultimo');
        }

        return {
            tasa,
            fecha,
            fuente: 'DolarApi.com (BCV - última publicada)'
        };
    }

    async sync() {
        if (this.isSyncing) return;
        this.isSyncing = true;
        this.lastAttempt = new Date();

        try {
            const result = await this.fetchRate();
            const db = await dbManager.getDb();
            const existing = await db.get(
                'SELECT id FROM tasas_bcv WHERE fecha = ?',
                [result.fecha]
            );

            if (existing) {
                await db.run(
                    'UPDATE tasas_bcv SET tasa = ?, fuente = ? WHERE fecha = ?',
                    [result.tasa, result.fuente, result.fecha]
                );
            } else {
                await db.run(
                    'INSERT INTO tasas_bcv (fecha, tasa, fuente) VALUES (?, ?, ?)',
                    [result.fecha, result.tasa, result.fuente]
                );
            }

            this.lastStatus = 'success';
            this.lastSuccess = new Date();
            console.log(`💱 Última tasa BCV publicada: ${result.tasa} Bs/USD, vigencia ${result.fecha}`);
        } catch (error) {
            this.lastStatus = 'error';
            console.error('❌ Error sincronizando la última tasa BCV publicada:', error.message);
        } finally {
            this.isSyncing = false;
        }
    }

    start() {
        console.log('🔄 Iniciando sincronización de la última tasa BCV publicada...');
        setTimeout(() => this.sync(), 5000);

        const SIX_HOURS = 6 * 60 * 60 * 1000;
        this.syncInterval = setInterval(() => this.sync(), SIX_HOURS);
    }

    stop() {
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
            this.syncInterval = null;
        }
    }

    getStatus() {
        return {
            lastStatus: this.lastStatus,
            lastAttempt: this.lastAttempt,
            lastSuccess: this.lastSuccess,
            isSyncing: this.isSyncing
        };
    }
}

module.exports = new BcvSyncService();
