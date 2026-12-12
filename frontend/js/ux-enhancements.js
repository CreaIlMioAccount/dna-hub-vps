
let __lastAppliedThemeSig = "";
function __dnaSyncThemeAndAccent(themeMode, accentKey) {
    const mode = themeMode === "light" ? "light" : "dark";
    const acc = accentKey || activeAccentKey || "gold";
    const sig = mode + "|" + acc;
    if (sig === __lastAppliedThemeSig && document.documentElement.getAttribute("data-theme") === mode) {
        return;
    }
    __lastAppliedThemeSig = sig;
    document.documentElement.setAttribute("data-theme", mode);
    if (window.settingsState && window.settingsState.appearance) {
        window.settingsState.appearance.theme = mode;
        window.settingsState.appearance.accentColor = acc;
    }
    if (typeof window.pushThemeToIframe === "function") {
        try { window.pushThemeToIframe(); } catch (e) {}
    }
    const iframe = document.getElementById("dna-web-iframe");
    if (iframe && iframe.contentWindow) {
        try {
            iframe.contentWindow.postMessage({ type: "dna-hub-theme", theme: mode, accent: acc }, "*");
        } catch (e) {}
    }
}

// frontend/js/ux-enhancements.js
// Potenziamenti UX: Toast, Centro Notifiche, Command Palette (Ctrl+K), Densità,
// Tema Chiaro/Scuro, Colore Primario (Default Gold), Logo Dinamico, Tooltip, Stati Critici e Pulsanti Info ("i" SVG)

(function () {
    'use strict';

    const DEFAULT_ACCENT_COLOR = 'gold';

    const ACCENT_PALETTES = {
        gold: {
            hex: '#eab308',
            hover: '#ca8a04',
            soft: 'rgba(234, 179, 8, 0.16)',
            softStrong: 'rgba(234, 179, 8, 0.26)',
            text: '#facc15',
            border: 'rgba(250, 204, 21, 0.50)',
            ring: 'rgba(250, 204, 21, 0.45)',
            onAccent: '#0f172a',
            glow: 'rgba(234, 179, 8, 0.28)'
        },
        blue: {
            hex: '#2563eb',
            hover: '#1d4ed8',
            soft: 'rgba(37, 99, 235, 0.16)',
            softStrong: 'rgba(37, 99, 235, 0.25)',
            text: '#60a5fa',
            border: 'rgba(96, 165, 250, 0.45)',
            ring: 'rgba(59, 130, 246, 0.40)',
            onAccent: '#ffffff',
            glow: 'rgba(37, 99, 235, 0.25)'
        },
        indigo: {
            hex: '#4f46e5',
            hover: '#4338ca',
            soft: 'rgba(79, 70, 229, 0.16)',
            softStrong: 'rgba(79, 70, 229, 0.25)',
            text: '#818cf8',
            border: 'rgba(129, 140, 248, 0.45)',
            ring: 'rgba(99, 102, 241, 0.40)',
            onAccent: '#ffffff',
            glow: 'rgba(79, 70, 229, 0.25)'
        },
        emerald: {
            hex: '#059669',
            hover: '#047857',
            soft: 'rgba(5, 150, 105, 0.16)',
            softStrong: 'rgba(5, 150, 105, 0.25)',
            text: '#34d399',
            border: 'rgba(52, 211, 153, 0.45)',
            ring: 'rgba(16, 185, 129, 0.40)',
            onAccent: '#ffffff',
            glow: 'rgba(5, 150, 105, 0.25)'
        },
        purple: {
            hex: '#9333ea',
            hover: '#7e22ce',
            soft: 'rgba(147, 51, 234, 0.16)',
            softStrong: 'rgba(147, 51, 234, 0.25)',
            text: '#c084fc',
            border: 'rgba(192, 132, 252, 0.45)',
            ring: 'rgba(168, 85, 247, 0.40)',
            onAccent: '#ffffff',
            glow: 'rgba(147, 51, 234, 0.25)'
        }
    };

    const LOGO_THEMES = {
        gold: {
            a0: '#fef08a', a1: '#facc15', a2: '#d97706',
            b0: '#fde68a', b1: '#eab308', b2: '#b45309',
            t0: '#fde047', t1: '#f59e0b',
            rung: '#fde047',
            nodes: ['#fef08a', '#fde68a', '#f59e0b', '#eab308']
        },
        blue: {
            a0: '#38bdf8', a1: '#3b82f6', a2: '#2563eb',
            b0: '#93c5fd', b1: '#3b82f6', b2: '#1d4ed8',
            t0: '#60a5fa', t1: '#38bdf8',
            rung: '#93c5fd',
            nodes: ['#38bdf8', '#93c5fd', '#60a5fa', '#2563eb']
        },
        indigo: {
            a0: '#a5b4fc', a1: '#6366f1', a2: '#4338ca',
            b0: '#c7d2fe', b1: '#818cf8', b2: '#3730a3',
            t0: '#818cf8', t1: '#a5b4fc',
            rung: '#a5b4fc',
            nodes: ['#a5b4fc', '#c7d2fe', '#818cf8', '#4f46e5']
        },
        emerald: {
            a0: '#6ee7b7', a1: '#10b981', a2: '#047857',
            b0: '#a7f3d0', b1: '#34d399', b2: '#065f46',
            t0: '#34d399', t1: '#6ee7b7',
            rung: '#6ee7b7',
            nodes: ['#6ee7b7', '#a7f3d0', '#10b981', '#059669']
        },
        purple: {
            a0: '#e9d5ff', a1: '#a855f7', a2: '#7e22ce',
            b0: '#f3e8ff', b1: '#c084fc', b2: '#6b21a8',
            t0: '#c084fc', t1: '#e9d5ff',
            rung: '#d8b4fe',
            nodes: ['#e9d5ff', '#f3e8ff', '#a855f7', '#9333ea']
        }
    };

    // --- 1. STILI DINAMICI ---
    const style = document.createElement('style');
    style.id = 'dna-ux-styles';
    style.textContent = `
        :root {
            --dna-accent: #eab308;
            --dna-accent-hover: #ca8a04;
            --dna-accent-soft: rgba(234, 179, 8, 0.16);
            --dna-accent-soft-strong: rgba(234, 179, 8, 0.26);
            --dna-accent-text: #facc15;
            --dna-accent-border: rgba(250, 204, 21, 0.50);
            --dna-accent-ring: rgba(250, 204, 21, 0.45);
            --dna-on-accent: #0f172a;
            --dna-accent-glow: rgba(234, 179, 8, 0.28);
        }

        /* Sfondi pieni primari + leggibilità testo */
        .bg-blue-600,
        .bg-blue-500 {
            background-color: var(--dna-accent) !important;
            color: var(--dna-on-accent) !important;
        }
        .bg-blue-600 i,
        .bg-blue-500 i,
        .bg-blue-600 span,
        .bg-blue-500 span {
            color: var(--dna-on-accent) !important;
        }
        .hover\\:bg-blue-700:hover,
        .hover\\:bg-blue-600:hover,
        .hover\\:bg-blue-500:hover {
            background-color: var(--dna-accent-hover) !important;
            color: var(--dna-on-accent) !important;
        }

        /* Sfondi trasparenti / soft */
        .bg-blue-600\\/10,
        .bg-blue-500\\/10,
        .bg-blue-600\\/15,
        .bg-blue-500\\/15,
        .bg-blue-600\\/20,
        .bg-blue-500\\/20 {
            background-color: var(--dna-accent-soft) !important;
        }
        .bg-blue-600\\/25,
        .bg-blue-600\\/30,
        .bg-blue-500\\/30,
        .hover\\:bg-blue-600\\/20:hover,
        .hover\\:bg-blue-600\\/25:hover {
            background-color: var(--dna-accent-soft-strong) !important;
        }

        /* Testi e bordi primari */
        .text-blue-400,
        .text-blue-300,
        .text-blue-500,
        .hover\\:text-blue-400:hover {
            color: var(--dna-accent-text) !important;
        }
        .border-blue-500,
        .border-blue-400,
        .border-blue-500\\/20,
        .border-blue-500\\/25,
        .border-blue-500\\/30,
        .border-blue-500\\/40,
        .border-blue-500\\/50 {
            border-color: var(--dna-accent-border) !important;
        }
        .ring-blue-500,
        .ring-blue-500\\/40,
        .ring-blue-500\\/50 {
            --tw-ring-color: var(--dna-accent-ring) !important;
        }

        /* Stato attivo esplicito del selettore Colore Primario */
        [data-dna-accent-swatch].is-active-accent {
            border-color: var(--dna-accent-text) !important;
            background-color: var(--dna-accent-soft-strong) !important;
            color: var(--dna-accent-text) !important;
            box-shadow: 0 0 0 1px var(--dna-accent-border), 0 8px 20px -6px var(--dna-accent-glow);
            font-weight: 600;
        }

        /* Contrasto migliorato per testi secondari (WCAG AA) */
        .text-slate-400 { color: #a8b5c8 !important; }
        .text-slate-500 { color: #8c9bb0 !important; }

        /* Skeleton Loader */
        @keyframes dnaShimmer {
            0% { background-position: -400px 0; }
            100% { background-position: 400px 0; }
        }
        .dna-skeleton {
            background: linear-gradient(90deg, #1b2030 25%, #262d42 50%, #1b2030 75%);
            background-size: 800px 100%;
            animation: dnaShimmer 1.4s infinite linear;
            border-radius: 6px;
        }

        /* Densità Compact */
        body.density-compact table td,
        body.density-compact table th {
            padding-top: 0.35rem !important;
            padding-bottom: 0.35rem !important;
            font-size: 11px !important;
        }

        /* Tema Chiaro (.theme-light) */
        body.theme-light {
            background-color: #f1f5f9 !important;
            color: #0f172a !important;
        }
        body.theme-light aside,
        body.theme-light header,
        body.theme-light section,
        body.theme-light main > div {
            color: #0f172a;
        }
        body.theme-light [class*="bg-[#0f111a]"],
        body.theme-light [class*="bg-[#141722]"] {
            background-color: #f8fafc !important;
            color: #0f172a !important;
        }
        body.theme-light [class*="bg-[#181b26]"],
        body.theme-light [class*="bg-[#1f2333]"] {
            background-color: #ffffff !important;
            color: #0f172a !important;
            border-color: #cbd5e1 !important;
        }
        body.theme-light [class*="border-[#2a2e3f]"] {
            border-color: #cbd5e1 !important;
        }
        body.theme-light .text-white,
        body.theme-light .text-slate-200,
        body.theme-light .text-slate-300 {
            color: #0f172a !important;
        }
        body.theme-light .text-slate-400,
        body.theme-light .text-slate-500 {
            color: #475569 !important;
        }
        body.theme-light input,
        body.theme-light select,
        body.theme-light textarea {
            background-color: #ffffff !important;
            color: #0f172a !important;
            border-color: #94a3b8 !important;
        }

        /* Leggibilità Centro Notifiche, Command Palette, Modal e Toast in Tema Chiaro */
        body.theme-light #dna-notif-drawer,
        body.theme-light #dna-cmd-palette > div,
        body.theme-light #dna-info-modal > div {
            background-color: #ffffff !important;
            color: #0f172a !important;
            border-color: #cbd5e1 !important;
        }
        body.theme-light #dna-notif-drawer [class*="bg-[#1f2436]"],
        body.theme-light #dna-notif-drawer [class*="bg-[#141722]"] {
            background-color: #f1f5f9 !important;
            border-color: #94a3b8 !important;
            color: #0f172a !important;
            opacity: 1 !important;
        }
        body.theme-light #dna-notif-drawer .text-slate-200,
        body.theme-light #dna-cmd-palette .text-slate-200,
        body.theme-light #dna-info-modal .text-slate-200,
        body.theme-light #dna-info-modal .text-slate-300 {
            color: #0f172a !important;
        }
        body.theme-light #dna-notif-drawer .text-slate-400,
        body.theme-light #dna-cmd-palette .text-slate-400,
        body.theme-light #dna-info-modal .text-slate-400 {
            color: #475569 !important;
        }
        body.theme-light #dna-cmd-input {
            color: #0f172a !important;
            background-color: transparent !important;
        }
        body.theme-light #dna-toast-container > div {
            background-color: #ffffff !important;
            color: #0f172a !important;
            border-color: #94a3b8 !important;
        }

        /* Tooltip Help */
        .dna-help-tip {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 15px;
            height: 15px;
            border-radius: 9999px;
            background: rgba(148, 163, 184, 0.16);
            color: #cbd5e1;
            font-size: 10px;
            font-weight: 700;
            cursor: help;
            margin-left: 5px;
            vertical-align: middle;
        }
        .dna-help-tip:hover::after {
            content: attr(data-tip);
            position: absolute;
            bottom: 135%;
            left: 50%;
            transform: translateX(-50%);
            background: #0b0e17;
            color: #f8fafc;
            border: 1px solid #334155;
            padding: 7px 10px;
            border-radius: 8px;
            font-size: 11px;
            font-weight: 400;
            line-height: 1.35;
            white-space: normal;
            width: 230px;
            z-index: 9999;
            box-shadow: 0 10px 25px rgba(0,0,0,0.5);
            pointer-events: none;
        }

        /* Pulsante Info "i" minuscola circolare SVG */
        .dna-info-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 18px;
            height: 18px;
            margin-left: 7px;
            padding: 0;
            border-radius: 9999px;
            border: 1px solid var(--dna-accent-border);
            background: var(--dna-accent-soft);
            color: var(--dna-accent-text);
            cursor: pointer;
            vertical-align: middle;
            flex-shrink: 0;
            transition: transform 0.15s ease, background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .dna-info-btn:hover {
            transform: scale(1.12);
            border-color: var(--dna-accent-text);
            background: var(--dna-accent-soft-strong);
            color: #ffffff;
        }
        .dna-info-btn svg {
            width: 12px;
            height: 12px;
            display: block;
        }
    `;
    if (!document.getElementById('dna-ux-styles')) {
        document.head.appendChild(style);
    }

    // --- Helper di sicurezza ---
    function safeEscapeHtml(str) {
        if (typeof window.escapeHtml === 'function') return window.escapeHtml(str);
        return String(str ?? '').replace(/[&<>"']/g, m => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        })[m]);
    }

    function safeCall(fnName, ...args) {
        if (typeof window[fnName] === 'function') {
            try {
                return window[fnName](...args);
            } catch (err) {
                console.warn(`[DNA UX] Errore chiamando ${fnName}:`, err);
            }
        } else {
            console.warn(`[DNA UX] Funzione non disponibile: ${fnName}`);
        }
    }

    // --- Helper per Logo Dinamico, Tema e Colore Primario ---
    let activeAccentKey = DEFAULT_ACCENT_COLOR;

    function setStops(gradId, colors) {
        const stops = document.querySelectorAll(`#${gradId} stop`);
        stops.forEach((stop, idx) => {
            if (colors[idx]) stop.setAttribute('stop-color', colors[idx]);
        });
    }

    function findBrandLogo() {
        const byId = document.getElementById('dna-brand-logo');
        if (byId) return byId;

        const asideLogo = document.querySelector('aside svg');
        if (asideLogo && (asideLogo.textContent || '').toLowerCase().includes('dna')) {
            asideLogo.id = 'dna-brand-logo';
            return asideLogo;
        }
        return null;
    }

    function syncBrandLogoTheme(colorName = activeAccentKey) {
        const key = LOGO_THEMES[colorName] ? colorName : DEFAULT_ACCENT_COLOR;
        const theme = LOGO_THEMES[key];
        const logo = findBrandLogo();
        if (!logo) return;

        setStops('dnaLogoGradA', [theme.a0, theme.a1, theme.a2]);
        setStops('dnaLogoGradB', [theme.b0, theme.b1, theme.b2]);
        setStops('dnaLogoTextGrad', [theme.t0, theme.t1]);

        logo.querySelectorAll('.dna-logo-rung, line').forEach(rung => {
            rung.setAttribute('stroke', theme.rung);
        });

        const nodes = logo.querySelectorAll('.dna-logo-node, circle');
        nodes.forEach((node, idx) => {
            if (theme.nodes[idx]) node.setAttribute('fill', theme.nodes[idx]);
        });

        const isLight = document.body.classList.contains('theme-light');
        const wordmark = logo.querySelector('.dna-logo-wordmark') || logo.querySelector('text');
        const subtitle = logo.querySelector('.dna-logo-subtitle') || logo.querySelectorAll('text')[1];

        if (wordmark) {
            wordmark.setAttribute('fill', isLight ? '#0f172a' : '#f8fafc');
            const tspan = wordmark.querySelector('tspan');
            if (tspan) tspan.setAttribute('fill', theme.t0);
        }
        if (subtitle) {
            subtitle.setAttribute('fill', isLight ? '#475569' : '#94a3b8');
        }
    }

    function applyPaletteToRoot(colorName) {
        const key = ACCENT_PALETTES[colorName] ? colorName : DEFAULT_ACCENT_COLOR;
        const p = ACCENT_PALETTES[key];
        const root = document.documentElement;
        activeAccentKey = key;

        root.setAttribute('data-dna-accent', key);
        root.style.setProperty('--dna-accent', p.hex);
        root.style.setProperty('--dna-accent-hover', p.hover);
        root.style.setProperty('--dna-accent-soft', p.soft);
        root.style.setProperty('--dna-accent-soft-strong', p.softStrong);
        root.style.setProperty('--dna-accent-text', p.text);
        root.style.setProperty('--dna-accent-border', p.border);
        root.style.setProperty('--dna-accent-ring', p.ring);
        root.style.setProperty('--dna-on-accent', p.onAccent);
        root.style.setProperty('--dna-accent-glow', p.glow);

        if (window.settingsState) {
            if (window.settingsState.appearance) {
                window.settingsState.appearance.accentColor = key;
            }
            if (window.settingsState.quick) {
                window.settingsState.quick.accentColor = key;
            }
        }
        if (window.DEFAULT_SETTINGS_STATE) {
            if (window.DEFAULT_SETTINGS_STATE.appearance) {
                window.DEFAULT_SETTINGS_STATE.appearance.accentColor = key;
            }
            if (window.DEFAULT_SETTINGS_STATE.quick) {
                window.DEFAULT_SETTINGS_STATE.quick.accentColor = key;
            }
        }

        syncAccentButtonsUI(key);
        syncBrandLogoTheme(key);
        return key;
    }

    function syncAccentButtonsUI(currentKey = activeAccentKey) {
        const presetNames = Object.keys(ACCENT_PALETTES);
        const buttons = Array.from(document.querySelectorAll('button')).filter(btn => {
            if (btn.closest('#dna-cmd-palette, #dna-info-modal, #dna-notif-drawer')) return false;
            const label = (btn.textContent || '').trim().toLowerCase();
            return presetNames.includes(label);
        });
        if (buttons.length < 2) return;

        const firstBtn = buttons[0];
        const container = firstBtn.parentElement;
        if (!container) return;

        let goldBtn = container.querySelector('[data-dna-accent-swatch="gold"]');
        if (!goldBtn) {
            goldBtn = firstBtn.cloneNode(true);
            goldBtn.textContent = 'gold';
            goldBtn.type = 'button';
            container.insertBefore(goldBtn, firstBtn);
        }

        const allSwatches = Array.from(container.querySelectorAll('button')).filter(btn =>
            presetNames.includes((btn.textContent || '').trim().toLowerCase())
        );

        allSwatches.forEach(btn => {
            const name = (btn.textContent || '').trim().toLowerCase();
            const palette = ACCENT_PALETTES[name];
            btn.setAttribute('data-dna-accent-swatch', name);
            btn.setAttribute('aria-pressed', String(name === currentKey));

            if (!btn.dataset.dnaSwatchBound) {
                btn.dataset.dnaSwatchBound = '1';
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    window.dnaApplyAccentColor(name);
                });
            }

            let dot = btn.querySelector('.dna-swatch-dot');
            if (!dot && palette) {
                dot = document.createElement('span');
                dot.className = 'dna-swatch-dot inline-block w-2 h-2 rounded-full mr-1.5 align-middle shrink-0';
                dot.style.backgroundColor = palette.text;
                btn.prepend(dot);
            }

            btn.classList.toggle('is-active-accent', name === currentKey);
        });
    }

    function applyThemeState(isDark) {
        const dark = Boolean(isDark);
        document.body.classList.toggle('theme-light', !dark);
        document.body.classList.toggle('dark', dark);
        document.documentElement.classList.toggle('theme-light', !dark);
        document.documentElement.classList.toggle('dark', dark);

        try {
            localStorage.setItem('dna_hub_theme', dark ? 'dark' : 'light');
        } catch (e) {}

        if (window.settingsState) {
            if (window.settingsState.quick) window.settingsState.quick.darkTheme = dark;
            if (window.settingsState.appearance) window.settingsState.appearance.darkTheme = dark;
        }

        syncBrandLogoTheme(activeAccentKey);
        __dnaSyncThemeAndAccent(dark ? 'dark' : 'light', activeAccentKey);
        if (typeof window.renderSettingsKpis === 'function') {
            try { window.renderSettingsKpis(); } catch (e) {}
        }
        if (typeof window.renderSettingsContent === 'function') {
            try { window.renderSettingsContent(); } catch (e) {}
        }
        setTimeout(() => {
            syncAccentButtonsUI(activeAccentKey);
            syncBrandLogoTheme(activeAccentKey);
        }, 0);
    }

    function forceToggleTheme() {
        const isLightNow =
            document.body.classList.contains('theme-light') ||
            document.documentElement.classList.contains('theme-light');
        const nextDark = isLightNow;
        applyThemeState(nextDark);
        if (typeof window.showToast === 'function') {
            window.showToast(`Tema impostato su: ${nextDark ? 'Scuro' : 'Chiaro'}`, 'info');
        }
    }

    window.dnaApplyAccentColor = function (colorName) {
        const key = applyPaletteToRoot(colorName);
        try {
            localStorage.setItem('dna_hub_accent', key);
        } catch (e) {}

        if (typeof window.renderSettingsContent === 'function') {
            window.renderSettingsContent();
            setTimeout(() => {
                syncAccentButtonsUI(key);
                syncBrandLogoTheme(key);
            }, 0);
        }
        if (typeof window.showToast === 'function') {
            window.showToast(`Colore primario impostato su ${key}`, 'info');
        }
    };

    window.dnaSetThemeFromUI = function (isDark) {
        applyThemeState(Boolean(isDark));
    };

    window.dnaToggleThemeQuick = forceToggleTheme;

    document.addEventListener('click', function (e) {
        const btn = e.target.closest('#dna-theme-toggle-btn, [aria-label="Alterna tema Chiaro o Scuro"], button[onclick*="dnaToggleThemeQuick"]');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        forceToggleTheme();
    }, true);

    // Ripristina tema salvato o imposta predefinito
    try {
        const savedTheme = localStorage.getItem('dna_hub_theme');
        if (savedTheme === 'light') {
            applyThemeState(false);
        } else if (savedTheme === 'dark') {
            applyThemeState(true);
        }
    } catch (e) {}

    // Imposta "gold" come predefinito o ripristina quello salvato
    let initialAccent = DEFAULT_ACCENT_COLOR;
    try {
        const savedAccent = localStorage.getItem('dna_hub_accent');
        if (savedAccent && ACCENT_PALETTES[savedAccent]) {
            initialAccent = savedAccent;
        } else {
            localStorage.setItem('dna_hub_accent', DEFAULT_ACCENT_COLOR);
        }
    } catch (e) {}
    applyPaletteToRoot(initialAccent);

    // --- 2. SVG ICONA "i" MINUSCOLA CIRCOLARE + CATALOGO INFORMAZIONI ---
    function createInfoIconSvg() {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 20 20');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('aria-hidden', 'true');

        const dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('cx', '11.4');
        dot.setAttribute('cy', '5.2');
        dot.setAttribute('r', '1.35');
        dot.setAttribute('fill', 'currentColor');

        const stem = document.createElementNS(ns, 'path');
        stem.setAttribute('d', 'M8.3 8.8L11.2 8.2L9.7 14.1C9.55 14.7 9.75 15 10.2 15C10.65 15 11.15 14.65 11.55 14.1');
        stem.setAttribute('stroke', 'currentColor');
        stem.setAttribute('stroke-width', '1.85');
        stem.setAttribute('stroke-linecap', 'round');
        stem.setAttribute('stroke-linejoin', 'round');

        svg.appendChild(dot);
        svg.appendChild(stem);
        return svg;
    }

    const INFO_CATALOG = [
        {
            match: 'progetti',
            title: 'Sezione Progetti',
            summary: 'Elenca siti, portali e applicazioni gestiti sul VPS con stato, dominio, stack tecnologico e ultimo deploy.',
            details: [
                'Online: il progetto è attivo e raggiungibile.',
                'In sviluppo: fase di configurazione o aggiornamento.',
                'In pausa: attività temporaneamente sospesa.'
            ],
            tip: 'Clicca su una riga per aprire la scheda laterale con percorso, database, SSL e azioni rapide.'
        },
        {
            match: 'vps manager',
            title: 'VPS Manager',
            summary: 'Controllo diretto del server virtuale: risorse in tempo reale, file manager, editor, terminale e azioni rapide.',
            details: [
                'File Manager & Editor: sfoglia e modifica file sul server.',
                'Terminale VPS: esegue comandi shell direttamente sul server.',
                'Azioni rapide: riavvio VPS, pulizia cache, backup e aggiornamenti.'
            ],
            tip: 'Fai attenzione quando riavvii il server o esegui comandi su percorsi in produzione.'
        },
        {
            match: 'servizi',
            title: 'Gestione Servizi',
            summary: 'Monitora i servizi di sistema e i componenti applicativi che sostengono l\'infrastruttura.',
            details: [
                'Nginx: web server e reverse proxy che gestisce porte 80/443 e instrada i domini.',
                'Node.js / PostgreSQL: runtime applicativo e database relazionale principale.',
                'Redis / PM2 / Certbot: cache in memoria, gestione processi e certificati SSL Let\'s Encrypt.'
            ],
            tip: 'Se un servizio è "Non Attivo", verifica configurazione e log prima di riavviarlo.'
        },
        {
            match: 'dna knowledge',
            title: 'DNA Knowledge',
            summary: 'Base documentale interna per procedure operative, risoluzione problemi, decisioni tecniche e note.',
            details: [
                'Procedure & Guide: passaggi ripetibili per configurazioni o deploy.',
                'Problemi e Soluzioni: storico di errori già risolti.',
                'Decisioni: scelte architetturali e tecniche documentate.'
            ],
            tip: 'Usa ricerca e filtri per progetto o tag per individuare rapidamente la documentazione.'
        },
        {
            match: 'utenti e accessi',
            title: 'Utenti e Accessi',
            summary: 'Gestisce account, ruoli e permessi granulari per modulo.',
            details: [
                'Super Admin / Admin: accesso completo alle funzionalità di gestione.',
                'Collaboratore / Cliente: permessi mirati per modulo (Visualizza, Crea, Modifica, Elimina).'
            ],
            tip: 'Verifica periodicamente gli utenti attivi e i permessi assegnati a ciascun modulo.'
        },
        {
            match: 'impostazioni',
            title: 'Impostazioni DNA Hub',
            summary: 'Configura profilo, tema scuro/chiaro, colore primario, integrazioni, sicurezza e backup.',
            details: [
                'Aspetto e Tema: imposta modalità scura o chiara e colore primario.',
                'Integrazioni: stato di connessione con GitHub, Supabase, Aruba Cloud, OpenAI, Gemini e DeepSeek.'
            ],
            tip: 'Premi "Salva modifiche" per rendere persistenti le modifiche nella configurazione.'
        },
        {
            match: 'nginx',
            title: 'Servizio Nginx',
            summary: 'Web server e reverse proxy che riceve il traffico HTTP/HTTPS e lo inoltra ai servizi o alle cartelle configurate.',
            details: [
                'Errori come 502/504 o domini non raggiungibili richiedono spesso un controllo su Nginx o sul servizio a valle.',
                'Ricaricare la configurazione applica le modifiche ai virtual host senza interrompere le connessioni attive.'
            ],
            tip: 'Controlla sempre la configurazione del virtual host prima di ricaricare Nginx.'
        },
        {
            match: 'postgresql',
            title: 'Servizio PostgreSQL',
            summary: 'Database relazionale principale per dati strutturati, utenti e registri applicativi.',
            details: [
                'Eventuali interruzioni o saturazione di disco/RAM possono bloccare lettura e scrittura dei dati.'
            ],
            tip: 'Esegui un backup prima di applicare migrazioni o aggiornamenti critici.'
        },
        {
            match: 'redis',
            title: 'Servizio Redis',
            summary: 'Store in memoria ad alta velocità per cache, sessioni e dati temporanei.',
            details: [
                'Alleggerisce il database e riduce i tempi di risposta dell\'applicazione.'
            ],
            tip: 'Utile per accelerare query o dati consultati di frequente.'
        },
        {
            match: 'pm2',
            title: 'Servizio PM2',
            summary: 'Process manager per applicazioni Node.js con riavvio automatico e monitoraggio processi.',
            details: [
                'Permette di verificare stato, riavvii e log dei processi gestiti.'
            ],
            tip: 'Controllalo dopo un aggiornamento o deploy di un servizio Node.js.'
        },
        {
            match: 'certbot',
            title: 'Servizio Certbot (SSL)',
            summary: 'Gestisce i certificati TLS/SSL (Let\'s Encrypt) per le connessioni HTTPS.',
            details: [
                'Mantiene attivi i certificati per i domini configurati e gestisce i rinnovi.'
            ],
            tip: 'Verifica certificato e configurazione Nginx in caso di avvisi HTTPS.'
        },
        {
            match: 'github',
            title: 'Integrazione GitHub',
            summary: 'Collega repository di codice, commit e flussi di lavoro legati ai progetti.',
            details: [
                'Consente di tenere traccia del repository associato a ciascun progetto.'
            ],
            tip: 'Verifica l\'allineamento tra branch/commit e versione distribuita.'
        },
        {
            match: 'supabase',
            title: 'Integrazione Supabase',
            summary: 'Piattaforma backend basata su PostgreSQL con database, auth e API.',
            details: [
                'Utilizzata per progetti che delegano dati o autenticazione a Supabase.'
            ],
            tip: 'Controlla stato di connessione e credenziali quando modifichi l\'integrazione.'
        },
        {
            match: 'aruba cloud',
            title: 'Integrazione Aruba Cloud',
            summary: 'Provider cloud di riferimento per l\'infrastruttura e le risorse del VPS.',
            details: [
                'Aiuta a collegare la gestione operativa del pannello alle risorse cloud.'
            ],
            tip: 'Controlla risorse e scadenze sul pannello del provider prima di interventi infrastrutturali.'
        },
        {
            match: 'openai',
            title: 'Integrazione OpenAI (ChatGPT)',
            summary: 'Connettore ai modelli OpenAI per funzionalità AI e automazioni.',
            details: [
                'Mostra se l\'integrazione è attiva o disabilitata nella configurazione di DNA Hub.'
            ],
            tip: 'Salva le impostazioni dopo aver cambiato lo stato del connettore.'
        },
        {
            match: 'gemini',
            title: 'Integrazione Google Gemini',
            summary: 'Connettore ai modelli Google Gemini per assistenza, analisi e funzionalità AI.',
            details: [
                'Indica la disponibilità del servizio all\'interno delle integrazioni del pannello.'
            ],
            tip: 'Puoi attivare o scollegare il servizio dalla sezione Integrazioni.'
        },
        {
            match: 'deepseek',
            title: 'Integrazione DeepSeek',
            summary: 'Connettore ai modelli DeepSeek per codice, testo e flussi automatizzati.',
            details: [
                'Evidenzia se il servizio risulta collegato o non collegato.'
            ],
            tip: 'Clicca su Collega / Collegato per aggiornare lo stato.'
        }
    ];

    function findInfoEntry(rawText) {
        const text = String(rawText || '').trim().toLowerCase();
        if (!text) return null;
        return INFO_CATALOG.find(item => text.includes(item.match)) || null;
    }

    function openInfoModal(info, fallbackTitle = 'Informazioni') {
        let modal = document.getElementById('dna-info-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'dna-info-modal';
            modal.className = 'fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4';
            modal.innerHTML = `
                <div class="bg-[#181b26] border border-[#2a2e3f] rounded-2xl w-full max-w-lg p-6 text-slate-200 shadow-2xl space-y-4">
                    <div class="flex items-start justify-between gap-3 border-b border-[#2a2e3f] pb-3">
                        <div class="flex items-center gap-2.5">
                            <span id="dna-info-modal-icon" class="w-7 h-7 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center shrink-0"></span>
                            <h3 id="dna-info-modal-title" class="text-base font-bold text-white"></h3>
                        </div>
                        <button type="button" id="dna-info-modal-close" aria-label="Chiudi" class="text-slate-400 hover:text-white text-lg leading-none">✕</button>
                    </div>
                    <p id="dna-info-modal-summary" class="text-xs text-slate-200 leading-relaxed"></p>
                    <ul id="dna-info-modal-details" class="space-y-1.5 text-xs text-slate-300 list-disc pl-5"></ul>
                    <div id="dna-info-modal-tip" class="bg-[#0f111a] border border-blue-500/25 rounded-xl p-3 text-[11px] text-blue-300 leading-relaxed"></div>
                </div>
            `;
            document.body.appendChild(modal);

            const iconHolder = document.getElementById('dna-info-modal-icon');
            if (iconHolder && !iconHolder.querySelector('svg')) {
                iconHolder.appendChild(createInfoIconSvg());
            }

            document.getElementById('dna-info-modal-close').onclick = () => modal.classList.add('hidden');
            modal.addEventListener('click', (e) => {
                if (e.target === modal) modal.classList.add('hidden');
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
                    modal.classList.add('hidden');
                }
            });
        }

        const data = info || {
            title: fallbackTitle,
            summary: 'Questo blocco mostra dati e controlli operativi di DNA Hub.',
            details: ['Clicca sugli elementi o sui pulsanti dedicati per visualizzare dettagli o eseguire azioni.'],
            tip: 'Usa Ctrl+K (o Cmd+K) per cercare rapidamente sezioni, progetti, servizi o comandi.'
        };

        document.getElementById('dna-info-modal-title').textContent = data.title || fallbackTitle;
        document.getElementById('dna-info-modal-summary').textContent = data.summary || '';

        const detailsEl = document.getElementById('dna-info-modal-details');
        const list = Array.isArray(data.details) && data.details.length ? data.details : [];
        detailsEl.innerHTML = list.map(d => `<li>${safeEscapeHtml(d)}</li>`).join('');
        detailsEl.classList.toggle('hidden', list.length === 0);

        const tipEl = document.getElementById('dna-info-modal-tip');
        tipEl.textContent = data.tip ? `Nota operativa: ${data.tip}` : '';
        tipEl.classList.toggle('hidden', !data.tip);

        modal.classList.remove('hidden');
    }

    function attachInfoButtons() {
        document.querySelectorAll('h1, h2, h3').forEach(heading => {
            if (heading.dataset.dnaInfoAttached) return;
            if (heading.closest('#dna-info-modal, #dna-cmd-palette, #dna-notif-drawer')) return;

            const text = (heading.textContent || '').trim();
            if (!text || text.length < 2) return;

            const matched = findInfoEntry(text);
            const isSectionOrCard = heading.tagName === 'H1' || heading.tagName === 'H2' || Boolean(matched);
            if (!isSectionOrCard) return;

            heading.dataset.dnaInfoAttached = '1';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dna-info-btn';
            btn.title = `Info su ${text}`;
            btn.setAttribute('aria-label', `Informazioni su ${text}`);
            btn.appendChild(createInfoIconSvg());
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                openInfoModal(matched, text);
            });
            heading.appendChild(btn);
        });

        document.querySelectorAll('[class*="rounded-xl"], [class*="rounded-lg"]').forEach(card => {
            if (card.dataset.dnaCardInfoAttached) return;
            if (card.closest('#dna-info-modal, #dna-cmd-palette, #dna-notif-drawer')) return;
            if (card.querySelector(':scope > .dna-info-btn, :scope > div .dna-info-btn')) return;

            const firstLine = (card.textContent || '').trim();
            const matched = findInfoEntry(firstLine);
            if (!matched) return;

            if (card.querySelector('h1 .dna-info-btn, h2 .dna-info-btn, h3 .dna-info-btn')) return;

            const targetRow = card.querySelector('.font-bold, .font-semibold') || card;
            if (!targetRow || targetRow.querySelector('.dna-info-btn')) return;

            card.dataset.dnaCardInfoAttached = '1';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dna-info-btn';
            btn.title = `Info su ${matched.title}`;
            btn.setAttribute('aria-label', `Informazioni su ${matched.title}`);
            btn.appendChild(createInfoIconSvg());
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                openInfoModal(matched, matched.title);
            });
            targetRow.appendChild(btn);
        });
    }

    // --- 3. SISTEMA TOAST + CENTRO NOTIFICHE ---
    const NOTIF_STORAGE_KEY = 'dna_hub_notifications_v1';
    let notifications = [];
    try {
        notifications = JSON.parse(localStorage.getItem(NOTIF_STORAGE_KEY) || '[]');
        if (!Array.isArray(notifications)) notifications = [];
    } catch (e) {
        notifications = [];
    }

    function saveNotifications() {
        try {
            localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(notifications.slice(0, 40)));
        } catch (e) {}
        updateBellBadge();
    }

    if (!notifications.length) {
        notifications = [
            {
                id: 1,
                text: 'Dashboard DNA Hub inizializzata e connessa al VPS.',
                type: 'info',
                time: 'Adesso',
                read: false
            },
            {
                id: 2,
                text: 'Suggerimento: premi Ctrl+K (o Cmd+K) per aprire la Command Palette.',
                type: 'success',
                time: 'Adesso',
                read: false
            }
        ];
        saveNotifications();
    }

    window.showToast = function (message, type = 'info') {
        let container = document.getElementById('dna-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'dna-toast-container';
            container.className = 'fixed bottom-5 right-5 z-[9999] flex flex-col gap-2 max-w-sm w-full pointer-events-none';
            document.body.appendChild(container);
        }

        const rawMsg = String(message ?? '');
        const cleanMsg = rawMsg.replace(/^[✅❌⚠️ℹ️]\s*/, '');
        const detectedType = rawMsg.startsWith('❌') ? 'error'
            : rawMsg.startsWith('⚠️') ? 'warning'
            : rawMsg.startsWith('✅') ? 'success'
            : type;

        const styles = {
            success: 'border-emerald-500/50 bg-[#141c24] text-emerald-200',
            error: 'border-red-500/50 bg-[#22151b] text-red-200',
            warning: 'border-amber-500/50 bg-[#221d14] text-amber-200',
            info: 'border-blue-500/50 bg-[#151b28] text-slate-100'
        };
        const icons = {
            success: 'fa-circle-check text-emerald-400',
            error: 'fa-circle-xmark text-red-400',
            warning: 'fa-triangle-exclamation text-amber-400',
            info: 'fa-circle-info text-blue-400'
        };

        const toast = document.createElement('div');
        toast.className = `pointer-events-auto border rounded-xl px-4 py-3 shadow-2xl flex items-start gap-3 text-xs transition-all duration-300 ${styles[detectedType] || styles.info}`;
        toast.innerHTML = `
            <i class="fa-solid ${icons[detectedType] || icons.info} mt-0.5 text-sm shrink-0"></i>
            <div class="flex-1 leading-relaxed">${safeEscapeHtml(cleanMsg)}</div>
            <button type="button" aria-label="Chiudi notifica" class="text-slate-400 hover:text-white text-xs ml-2">✕</button>
        `;
        toast.querySelector('button').onclick = () => toast.remove();
        container.appendChild(toast);

        notifications.unshift({
            id: Date.now() + Math.random(),
            text: cleanMsg,
            type: detectedType,
            time: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
            read: false
        });
        saveNotifications();

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 4200);
    };

    window.alert = function (msg) {
        window.showToast(msg);
    };

    function updateBellBadge() {
        const bellIcon = document.querySelector('#header-container .fa-bell, header .fa-bell, .fa-bell');
        if (!bellIcon) return;
        const bellBtn = bellIcon.closest('button, a, [role="button"]');
        if (!bellBtn) return;

        bellBtn.style.position = 'relative';
        let badge = bellBtn.querySelector('.dna-bell-badge');
        const unread = notifications.filter(n => !n.read).length;

        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'dna-bell-badge absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center';
            bellBtn.appendChild(badge);
        }
        badge.textContent = unread > 9 ? '9+' : String(unread);
        badge.classList.toggle('hidden', unread === 0);

        if (!bellBtn.dataset.notifBound) {
            bellBtn.dataset.notifBound = '1';
            bellBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleNotificationDrawer();
            });
        }
    }

    function toggleNotificationDrawer() {
        let drawer = document.getElementById('dna-notif-drawer');
        if (drawer) {
            drawer.remove();
            return;
        }
        drawer = document.createElement('div');
        drawer.id = 'dna-notif-drawer';
        drawer.className = 'fixed top-16 right-6 z-[9998] w-80 sm:w-96 bg-[#181b26] border border-[#2a2e3f] rounded-xl shadow-2xl p-4 text-xs';
        drawer.innerHTML = `
            <div class="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#2a2e3f]">
                <span class="font-bold text-white flex items-center gap-2">
                    <i class="fa-regular fa-bell text-blue-400"></i> Centro Notifiche
                </span>
                <div class="flex items-center gap-2">
                    <button type="button" id="dna-notif-readall" class="text-[11px] text-blue-400 hover:underline">Segna tutte lette</button>
                    <button type="button" id="dna-notif-clear" class="text-[11px] text-slate-400 hover:text-red-400">Svuota</button>
                </div>
            </div>
            <div class="max-h-72 overflow-y-auto space-y-2">
                ${notifications.length ? notifications.map(n => `
                    <div class="p-2.5 rounded-lg border ${n.read ? 'bg-[#141722]/60 border-[#2a2e3f]/40 opacity-75' : 'bg-[#1f2436] border-blue-500/30'} flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <div class="text-slate-200 leading-snug">${safeEscapeHtml(n.text)}</div>
                            <div class="text-[10px] text-slate-400 mt-1">${safeEscapeHtml(n.time)}</div>
                        </div>
                        ${!n.read ? `<span class="w-2 h-2 rounded-full bg-blue-400 mt-1 shrink-0"></span>` : ''}
                    </div>
                `).join('') : '<div class="text-center text-slate-400 py-6">Nessuna notifica recente.</div>'}
            </div>
        `;
        document.body.appendChild(drawer);

        document.getElementById('dna-notif-readall').onclick = () => {
            notifications.forEach(n => { n.read = true; });
            saveNotifications();
            drawer.remove();
            toggleNotificationDrawer();
        };
        document.getElementById('dna-notif-clear').onclick = () => {
            notifications = [];
            saveNotifications();
            drawer.remove();
        };
        setTimeout(() => {
            document.addEventListener('click', function outsideClose(ev) {
                if (drawer && !drawer.contains(ev.target)) {
                    drawer.remove();
                    document.removeEventListener('click', outsideClose);
                }
            });
        }, 0);
    }

    // --- 4. COMMAND PALETTE GLOBALE (Ctrl+K / Cmd+K) ---
    function openCommandPalette() {
        let overlay = document.getElementById('dna-cmd-palette');
        if (overlay) {
            overlay.remove();
            return;
        }

        const actions = [
            { label: 'Vai a Progetti', group: 'Navigazione', icon: 'fa-folder-tree', run: () => safeCall('handleNavClick', 'projects') },
            { label: 'Vai a VPS Manager', group: 'Navigazione', icon: 'fa-server', run: () => safeCall('handleNavClick', 'vps') },
            { label: 'Vai a Servizi', group: 'Navigazione', icon: 'fa-gears', run: () => safeCall('handleNavClick', 'services') },
            { label: 'Vai a DNA Knowledge', group: 'Navigazione', icon: 'fa-brain', run: () => safeCall('handleNavClick', 'knowledge') },
            { label: 'Vai a Utenti e Accessi', group: 'Navigazione', icon: 'fa-users-gear', run: () => safeCall('handleNavClick', 'users') },
            { label: 'Vai a Impostazioni', group: 'Navigazione', icon: 'fa-gear', run: () => safeCall('handleNavClick', 'settings') },
            { label: 'Crea Nuovo Progetto', group: 'Azioni Rapide', icon: 'fa-plus', run: () => safeCall('openProjectModal') },
            { label: 'Crea Nuovo Contenuto Knowledge', group: 'Azioni Rapide', icon: 'fa-file-circle-plus', run: () => safeCall('openKnowledgeModal') },
            { label: 'Aggiungi Nuovo Utente', group: 'Azioni Rapide', icon: 'fa-user-plus', run: () => safeCall('openUserModal') },
            { label: 'Apri Processi VPS', group: 'VPS', icon: 'fa-microchip', run: () => safeCall('openVpsProcessesModal') },
            { label: 'Apri Monitoraggio VPS', group: 'VPS', icon: 'fa-chart-line', run: () => safeCall('openVpsMonitoringModal') },
            {
                label: 'Alterna Tema Chiaro / Scuro',
                group: 'Interfaccia',
                icon: 'fa-circle-half-stroke',
                run: () => forceToggleTheme()
            },
            {
                label: 'Alterna Densità Tabella (Comfort / Compact)',
                group: 'Interfaccia',
                icon: 'fa-table-list',
                run: () => window.toggleTableDensity()
            }
        ];

        if (Array.isArray(window.allProjects)) {
            window.allProjects.forEach(p => {
                actions.push({
                    label: `Progetto: ${p.name} (${p.client || ''})`,
                    group: 'Progetti',
                    icon: 'fa-globe',
                    run: () => {
                        safeCall('scrollToStackedSection', 'vps-section-projects');
                        safeCall('showProjectDetail', p);
                    }
                });
            });
        }
        if (Array.isArray(window.allServices)) {
            window.allServices.forEach(s => {
                actions.push({
                    label: `Servizio: ${s.name} (${s.status})`,
                    group: 'Servizi',
                    icon: 'fa-server',
                    run: () => {
                        safeCall('scrollToStackedSection', 'vps-section-services');
                        safeCall('selectService', s.id);
                    }
                });
            });
        }

        overlay = document.createElement('div');
        overlay.id = 'dna-cmd-palette';
        overlay.className = 'fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-start justify-center pt-20 p-4';
        overlay.innerHTML = `
            <div class="bg-[#181b26] border border-[#2a2e3f] rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
                <div class="flex items-center gap-3 px-4 py-3 border-b border-[#2a2e3f]">
                    <i class="fa-solid fa-magnifying-glass text-blue-400 text-sm"></i>
                    <input id="dna-cmd-input" type="text" autocomplete="off"
                        placeholder="Cerca sezione, progetto, servizio o comando..."
                        class="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500">
                    <kbd class="text-[10px] px-1.5 py-0.5 rounded bg-[#0f111a] border border-[#2a2e3f] text-slate-400">ESC</kbd>
                </div>
                <div id="dna-cmd-results" class="max-h-80 overflow-y-auto p-2 space-y-1 text-xs"></div>
            </div>
        `;
        document.body.appendChild(overlay);

        const input = document.getElementById('dna-cmd-input');
        const resultsEl = document.getElementById('dna-cmd-results');
        let currentMatches = [];
        let activeIndex = 0;

        function highlightActive() {
            const buttons = resultsEl.querySelectorAll('button');
            buttons.forEach((btn, idx) => {
                btn.classList.toggle('bg-blue-600/25', idx === activeIndex);
                btn.classList.toggle('text-white', idx === activeIndex);
            });
        }

        function renderList(filter = '') {
            const q = filter.trim().toLowerCase();
            currentMatches = actions
                .filter(a => !q || a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q))
                .slice(0, 14);
            activeIndex = 0;

            if (!currentMatches.length) {
                resultsEl.innerHTML = `<div class="text-center text-slate-400 py-6">Nessun comando trovato.</div>`;
                return;
            }
            resultsEl.innerHTML = currentMatches.map((item, idx) => `
                <button type="button" data-idx="${idx}"
                    class="w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-blue-600/20 text-left text-slate-200 transition-colors">
                    <span class="flex items-center gap-2.5">
                        <i class="fa-solid ${item.icon} text-blue-400 w-4 text-center"></i>
                        <span>${safeEscapeHtml(item.label)}</span>
                    </span>
                    <span class="text-[10px] text-slate-400 bg-[#0f111a] px-2 py-0.5 rounded">${safeEscapeHtml(item.group)}</span>
                </button>
            `).join('');

            resultsEl.querySelectorAll('button').forEach((btn, i) => {
                btn.onclick = () => {
                    const chosen = currentMatches[i];
                    overlay.remove();
                    if (chosen) chosen.run();
                };
            });
            highlightActive();
        }

        renderList('');
        input.focus();
        input.addEventListener('input', () => renderList(input.value));
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                overlay.remove();
            } else if (e.key === 'ArrowDown' && currentMatches.length) {
                e.preventDefault();
                activeIndex = (activeIndex + 1) % currentMatches.length;
                highlightActive();
            } else if (e.key === 'ArrowUp' && currentMatches.length) {
                e.preventDefault();
                activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
                highlightActive();
            } else if (e.key === 'Enter' && currentMatches.length) {
                e.preventDefault();
                const chosen = currentMatches[activeIndex] || currentMatches[0];
                overlay.remove();
                if (chosen) chosen.run();
            }
        });
    }

    window.toggleTableDensity = function () {
        const isCompact = document.body.classList.toggle('density-compact');
        window.showToast(`Densità tabelle impostata su: ${isCompact ? 'Compact' : 'Comfort'}`, 'info');
    };

    // --- 5. MICRO-INTERAZIONI: TOOLTIP HELP, STATI CRITICI & CONTESTO HEADER ---
    function syncHeaderContext() {
        // GUARDIA SUPREMA: se siamo in DNA WEB, non toccare assolutamente il breadcrumb
        if (window.__dnaWebActiveSection) {
            return;
        }

        const sectionEl = document.getElementById('dna-header-section');
        const badgeEl = document.getElementById('dna-header-badge');
        const clockEl = document.getElementById('dna-header-clock');

        if (clockEl) {
            clockEl.textContent = new Date().toLocaleTimeString('it-IT', {
                hour: '2-digit',
                minute: '2-digit'
            });
        }

        if (!sectionEl) return;
        
        const hash = (window.location.hash || '').replace(/^#/, '').toLowerCase();
        
        let current = { label: 'Control Room', badge: 'Produzione' };

        if (hash.includes('settings')) current = { label: 'Impostazioni', badge: 'Configurazione' };
        else if (hash.includes('projects')) current = { label: 'Progetti', badge: 'Applicazioni' };
        else if (hash.includes('services')) current = { label: 'Servizi', badge: 'Sistema' };
        else if (hash.includes('knowledge')) current = { label: 'DNA Knowledge', badge: 'Documentazione' };
        else if (hash.includes('users')) current = { label: 'Utenti e Accessi', badge: 'Permessi' };
        else if (hash.includes('vps')) current = { label: 'VPS Manager', badge: 'Infrastruttura' };

        sectionEl.textContent = current.label;
        if (badgeEl) badgeEl.textContent = current.badge;
    }

    function enhanceTooltipsAndCriticalBadges() {
        const tipMap = [
            { match: 'cpu', tip: 'Percentuale di utilizzo del processore del VPS nell\'istante attuale.' },
            { match: 'ram', tip: 'Memoria volatile occupata dai processi attivi rispetto alla RAM totale.' },
            { match: 'disco', tip: 'Spazio di archiviazione utilizzato sul volume principale del server.' },
            { match: 'uptime', tip: 'Tempo trascorso dall\'ultimo riavvio del server o del servizio.' }
        ];

        document.querySelectorAll('span, div, label').forEach(el => {
            if (el.children.length > 0 || el.dataset.dnaTipAdded) return;
            const txt = (el.textContent || '').trim().toLowerCase();
            const found = tipMap.find(item => txt === item.match || txt.startsWith(item.match + ' '));
            if (found) {
                el.dataset.dnaTipAdded = '1';
                const tipEl = document.createElement('span');
                tipEl.className = 'dna-help-tip';
                tipEl.setAttribute('data-tip', found.tip);
                tipEl.textContent = '?';
                el.appendChild(tipEl);
            }
        });

        document.querySelectorAll('span').forEach(el => {
            const txt = (el.textContent || '').trim().toLowerCase();
            if (txt.includes('non attivo') || txt.includes('offline') || txt.includes('errore')) {
                // animate-pulse disattivato
            } else {
                el.classList.remove('animate-pulse');
            }
        });
    }

    // --- 6. FIX AUTOMATICI ALL'AVVIO E AGGIORNAMENTO DINAMICO ---
    function runUiEnhancementsPass() {
        syncHeaderContext();
        updateBellBadge();
        enhanceTooltipsAndCriticalBadges();
        attachInfoButtons();
        syncAccentButtonsUI(activeAccentKey);
        syncBrandLogoTheme(activeAccentKey);
    }

    function initUXFixes() {
        if (window.DEFAULT_SETTINGS_STATE && Array.isArray(window.DEFAULT_SETTINGS_STATE.services)) {
            const gem = window.DEFAULT_SETTINGS_STATE.services.find(s => s.key === 'gemini');
            if (gem) gem.icon = 'fa-solid fa-wand-magic-sparkles';
        }
        if (window.settingsState && Array.isArray(window.settingsState.services)) {
            const gem = window.settingsState.services.find(s => s.key === 'gemini');
            if (gem) gem.icon = 'fa-solid fa-wand-magic-sparkles';
        }

        applyPaletteToRoot(initialAccent);

        document.querySelectorAll('input[type="text"], input[type="search"]').forEach(inp => {
            if ((inp.placeholder || '').toLowerCase().includes('cerca')) {
                inp.setAttribute('autocomplete', 'off');
            }
        });

        if (!document.getElementById('dna-top-btn')) {
            const topBtn = document.createElement('button');
            topBtn.id = 'dna-top-btn';
            topBtn.type = 'button';
            topBtn.title = "Torna all'inizio";
            topBtn.className = 'fixed bottom-5 left-5 z-40 w-9 h-9 rounded-full bg-[#1f2333] hover:bg-blue-600 border border-[#2a2e3f] text-slate-200 hover:text-white shadow-lg flex items-center justify-center transition-colors';
            topBtn.innerHTML = '<i class="fa-solid fa-arrow-up text-xs"></i>';
            topBtn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
            document.body.appendChild(topBtn);
        }

        runUiEnhancementsPass();
        setTimeout(runUiEnhancementsPass, 800);
        setTimeout(runUiEnhancementsPass, 2000);
        setTimeout(runUiEnhancementsPass, 4000);

        window.addEventListener('hashchange', syncHeaderContext);

        const observer = new MutationObserver(() => {
            clearTimeout(window.__dnaInfoDebounce);
            window.__dnaInfoDebounce = setTimeout(runUiEnhancementsPass, 800);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initUXFixes);
    } else {
        initUXFixes();
    }

    // Scorciatoia globale Cmd+K / Ctrl+K
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            e.stopImmediatePropagation();
            openCommandPalette();
        }
    }, true);

    window.dnaOpenCommandPalette = openCommandPalette;
    window.dnaUpdateBellBadge = updateBellBadge;
    window.dnaOpenInfoModal = openInfoModal;
    window.dnaSyncBrandLogoTheme = syncBrandLogoTheme;
})();

