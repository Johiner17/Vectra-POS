import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { usePwaInstall } from '../contexts/PwaInstallContext';
import './PwaInstallBanner.css';

function getInstallHelp() {
    const userAgent = navigator.userAgent || '';
    if (/iphone|ipad|ipod/i.test(userAgent)) {
        return 'En Safari, toca Compartir y selecciona «Añadir a pantalla de inicio».';
    }
    if (/android/i.test(userAgent)) {
        return 'Abre el menú ⋮ del navegador y selecciona «Instalar aplicación».';
    }
    return 'Usa el icono Instalar de la barra de direcciones o el menú del navegador.';
}

export default function PwaInstallBanner() {
    const { installed, canPromptInstall, promptInstall } = usePwaInstall();
    const [dismissed, setDismissed] = useState(false);
    const [installing, setInstalling] = useState(false);

    if (installed || dismissed) return null;

    const handleInstall = async () => {
        if (!canPromptInstall) {
            toast(getInstallHelp(), { duration: 8000 });
            return;
        }

        setInstalling(true);
        try {
            const choice = await promptInstall();
            if (choice?.outcome === 'dismissed') {
                toast('Puedes instalar Vectra POS cuando quieras desde este botón.');
            }
        } catch (error) {
            console.error('No se pudo abrir la instalación de Vectra POS:', error);
            toast.error('No se pudo iniciar la instalación. Inténtalo desde el navegador.');
        } finally {
            setInstalling(false);
        }
    };

    return (
        <aside className="pwa-install-banner" aria-label="Instalar Vectra POS">
            <div className="pwa-install-banner__icon">
                <img src="/icons/icon-192.png" alt="" />
                <span aria-hidden="true"><Download size={15} /></span>
            </div>
            <div className="pwa-install-banner__copy">
                <strong>Instalar Vectra POS</strong>
                <span>Añade acceso directo a tu pantalla de inicio</span>
            </div>
            <button
                type="button"
                className="pwa-install-banner__action"
                onClick={handleInstall}
                disabled={installing}
            >
                <Download size={18} aria-hidden="true" />
                <span>{installing ? 'Abriendo...' : 'Instalar'}</span>
            </button>
            <button
                type="button"
                className="pwa-install-banner__dismiss"
                onClick={() => setDismissed(true)}
                aria-label="Cerrar aviso de instalación"
            >
                <X size={20} aria-hidden="true" />
            </button>
        </aside>
    );
}
