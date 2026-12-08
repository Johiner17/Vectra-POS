import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import './LaunchSplash.css';

const LOGO_SRC = '/icons/icon-512.png';
const DRAW_DURATION = 2650;
const FADE_START = 5000;
const CYCLE_DURATION = 5600;
const REDUCED_MOTION_DURATION = 900;

function isInstalledApp() {
    if (typeof window === 'undefined') return false;
    const standaloneDisplay = window.matchMedia?.('(display-mode: standalone)').matches;
    return standaloneDisplay || window.navigator.standalone === true;
}

function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function ease(value) {
    const clamped = Math.max(0, Math.min(1, value));
    return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
}

export default function LaunchSplash() {
    const [installed] = useState(isInstalledApp);
    const initialReducedMotion = prefersReducedMotion();
    const [reducedMotion, setReducedMotion] = useState(initialReducedMotion);
    const [active, setActive] = useState(installed);
    const [paused, setPaused] = useState(false);
    const [imageState, setImageState] = useState('loading');
    const [elapsed, setElapsed] = useState(initialReducedMotion ? FADE_START : 0);
    const [pageVisible, setPageVisible] = useState(
        () => typeof document === 'undefined' || document.visibilityState === 'visible'
    );
    const [inViewport, setInViewport] = useState(true);
    const elapsedRef = useRef(0);
    const sectionRef = useRef(null);

    useEffect(() => {
        if (!installed) return undefined;

        let settled = false;
        let cancelled = false;
        const image = new Image();
        const markReady = async () => {
            if (settled) return;
            settled = true;
            try {
                if (typeof image.decode === 'function') await image.decode();
                if (cancelled) return;
                setImageState('ready');
            } catch (error) {
                if (cancelled) return;
                console.error('No se pudo decodificar el logo de Vectra POS:', error);
                setImageState('error');
            }
        };
        const markFailed = () => {
            if (settled) return;
            settled = true;
            if (cancelled) return;
            console.error(`No se pudo cargar el logo de Vectra POS: ${LOGO_SRC}`);
            setImageState('error');
        };

        image.onload = markReady;
        image.onerror = markFailed;
        image.src = LOGO_SRC;
        if (image.complete && image.naturalWidth > 0) markReady();

        return () => {
            cancelled = true;
            image.onload = null;
            image.onerror = null;
        };
    }, [installed]);

    useEffect(() => {
        if (!installed) return undefined;
        const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const handleChange = (event) => {
            elapsedRef.current = 0;
            setElapsed(event.matches ? FADE_START : 0);
            setReducedMotion(event.matches);
        };

        mediaQuery.addEventListener?.('change', handleChange);
        if (!mediaQuery.addEventListener) mediaQuery.addListener(handleChange);
        return () => {
            mediaQuery.removeEventListener?.('change', handleChange);
            if (!mediaQuery.removeEventListener) mediaQuery.removeListener(handleChange);
        };
    }, [installed]);

    useEffect(() => {
        if (!installed) return undefined;
        const updateVisibility = () => setPageVisible(document.visibilityState === 'visible');
        const handlePageHide = () => setPageVisible(false);
        const handlePageShow = () => updateVisibility();

        document.addEventListener('visibilitychange', updateVisibility);
        window.addEventListener('pagehide', handlePageHide);
        window.addEventListener('pageshow', handlePageShow);
        return () => {
            document.removeEventListener('visibilitychange', updateVisibility);
            window.removeEventListener('pagehide', handlePageHide);
            window.removeEventListener('pageshow', handlePageShow);
        };
    }, [installed]);

    useEffect(() => {
        if (!installed || !sectionRef.current || !('IntersectionObserver' in window)) {
            return undefined;
        }
        const observer = new IntersectionObserver(([entry]) => {
            setInViewport(entry.isIntersecting);
        });
        observer.observe(sectionRef.current);
        return () => observer.disconnect();
    }, [installed]);

    useEffect(() => {
        if (!active || imageState === 'loading' || paused || !pageVisible || !inViewport) {
            return undefined;
        }

        let frameId;
        let lastFrameTime = null;
        const duration = reducedMotion ? REDUCED_MOTION_DURATION : CYCLE_DURATION;
        const animate = (timestamp) => {
            if (lastFrameTime !== null) elapsedRef.current += timestamp - lastFrameTime;
            lastFrameTime = timestamp;

            if (reducedMotion) {
                setElapsed(FADE_START);
            } else {
                setElapsed(elapsedRef.current % CYCLE_DURATION);
            }

            if (elapsedRef.current >= duration) {
                setActive(false);
                return;
            }
            frameId = window.requestAnimationFrame(animate);
        };

        frameId = window.requestAnimationFrame(animate);
        return () => {
            window.cancelAnimationFrame(frameId);
        };
    }, [active, imageState, inViewport, pageVisible, paused, reducedMotion]);

    if (!active || !installed) return null;

    const revealProgress = reducedMotion ? 1 : ease(elapsed / DRAW_DURATION);
    const opacity = reducedMotion
        ? 1
        : elapsed <= FADE_START
            ? 1
            : 1 - ease((elapsed - FADE_START) / (CYCLE_DURATION - FADE_START));

    const replay = () => {
        elapsedRef.current = 0;
        setElapsed(0);
        setPaused(false);
        setActive(true);
    };

    return (
        <section
            className="launch-splash"
            ref={sectionRef}
            role="region"
            aria-label="Animación de inicio de Vectra POS"
        >
            <div className="launch-splash__mark">
                {imageState === 'error' ? (
                    <div className="launch-splash__fallback" aria-label="Logotipo de Vectra POS">
                        <span>VECTRA</span>
                        <small>POS</small>
                    </div>
                ) : (
                    <img
                        className="launch-splash__image"
                        src={LOGO_SRC}
                        alt="Logotipo de Vectra POS"
                        draggable="false"
                        onError={() => setImageState('error')}
                        style={{
                            clipPath: `inset(0 ${100 - revealProgress * 100}% 0 0)`,
                            opacity,
                        }}
                    />
                )}
            </div>

            <div className="launch-splash__controls" aria-label="Controles de animación">
                <button
                    type="button"
                    onClick={() => setPaused((wasPaused) => !wasPaused)}
                    disabled={reducedMotion}
                    aria-label={paused ? 'Reproducir animación' : 'Pausar animación'}
                >
                    {paused ? <Play size={17} aria-hidden="true" /> : <Pause size={17} aria-hidden="true" />}
                    <span>{paused ? 'Reproducir' : 'Pausa'}</span>
                </button>
                <button
                    type="button"
                    onClick={replay}
                    disabled={reducedMotion}
                    aria-label="Repetir animación"
                >
                    <RotateCcw size={17} aria-hidden="true" />
                    <span>Repetir</span>
                </button>
            </div>
        </section>
    );
}
