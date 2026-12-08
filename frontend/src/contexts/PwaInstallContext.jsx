import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const PwaInstallContext = createContext(null);

export function isPwaInstalled() {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
}

export function PwaInstallProvider({ children }) {
    const [installed, setInstalled] = useState(isPwaInstalled);
    const [installPrompt, setInstallPrompt] = useState(null);

    useEffect(() => {
        const handleBeforeInstallPrompt = (event) => {
            event.preventDefault();
            if (!isPwaInstalled()) setInstallPrompt(event);
        };
        const handleAppInstalled = () => {
            setInstalled(true);
            setInstallPrompt(null);
        };
        const handleDisplayModeChange = () => setInstalled(isPwaInstalled());
        const displayMode = window.matchMedia('(display-mode: standalone)');

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);
        displayMode.addEventListener?.('change', handleDisplayModeChange);
        if (!displayMode.addEventListener) displayMode.addListener(handleDisplayModeChange);

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
            displayMode.removeEventListener?.('change', handleDisplayModeChange);
            if (!displayMode.removeEventListener) displayMode.removeListener(handleDisplayModeChange);
        };
    }, []);

    const promptInstall = useCallback(async () => {
        if (!installPrompt) return { outcome: 'unavailable' };

        const promptEvent = installPrompt;
        setInstallPrompt(null);
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') setInstalled(true);
        return choice;
    }, [installPrompt]);

    const value = useMemo(() => ({
        installed,
        canPromptInstall: Boolean(installPrompt),
        promptInstall,
    }), [installed, installPrompt, promptInstall]);

    return (
        <PwaInstallContext.Provider value={value}>
            {children}
        </PwaInstallContext.Provider>
    );
}

export function usePwaInstall() {
    const context = useContext(PwaInstallContext);
    if (!context) {
        throw new Error('usePwaInstall debe usarse dentro de PwaInstallProvider.');
    }
    return context;
}
