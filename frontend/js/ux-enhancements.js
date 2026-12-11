// frontend/js/ux-enhancements.js
// Potenziamenti UX: Toast, Centro Notifiche, Command Palette (Ctrl+K), Densità, Tema Chiaro, Tooltip e Stati Critici

(function () {
    'use strict';

    // --- 1. STILI DINAMICI (Toast, Skeleton, Tema Chiaro, Contrasto, Densità, Tooltip) ---
    const style = document.createElement('style');
    style.id = 'dna-ux-styles';
    style.textContent = `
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
        body.theme-light .bg-\\[\\#0f111a\\],
        body.theme-light .bg-\\[\\#141722\\],
        body.theme-light .bg-\\[\\#141722\\]\\/80,
        body.theme-light .bg-\\[\\#141722\\]\\/70 {
            background-color: #f8fafc !important;
            color: #0f172a !important;
        }
        body.theme-light .bg-\\[\\#181b26\\],
        body.theme-light .bg-\\[\\#1f2333\\] {
            background-color: #ffffff !important;
            color: #0f172a !important;
            border-color: #cbd5e1 !important;
        }
        body.theme-light .border-\\[\\#2a2e3f\\],
        body.theme-light .border-\\[\\#2a2e3f\\]\\/60,
        body.theme-light .border-\\[\\#2a2e3f\\]\\/70 {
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

    // --- 2. SISTEMA TOAST + CENTRO NOTIFICHE ---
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

    // Sostituisce window.alert con i Toast non bloccanti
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

    // --- 3. COMMAND PALETTE GLOBALE (Ctrl+K / Cmd+K) ---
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
                run: () => {
                    if (window.settingsState && window.settingsState.quick) {
                        safeCall('applyThemeMode', !window.settingsState.quick.darkTheme);
                    } else {
                        document.body.classList.toggle('theme-light');
                    }
                }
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

    // --- 4. MICRO-INTERAZIONI: TOOLTIP HELP & STATI CRITICI PULSANTI ---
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
                el.classList.add('animate-pulse');
            } else {
                el.classList.remove('animate-pulse');
            }
        });
    }

    // --- 5. FIX AUTOMATICI ALL'AVVIO ---
    function initUXFixes() {
        if (window.DEFAULT_SETTINGS_STATE && Array.isArray(window.DEFAULT_SETTINGS_STATE.services)) {
            const gem = window.DEFAULT_SETTINGS_STATE.services.find(s => s.key === 'gemini');
            if (gem) gem.icon = 'fa-solid fa-wand-magic-sparkles';
        }
        if (window.settingsState && Array.isArray(window.settingsState.services)) {
            const gem = window.settingsState.services.find(s => s.key === 'gemini');
            if (gem) gem.icon = 'fa-solid fa-wand-magic-sparkles';
        }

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

        updateBellBadge();
        enhanceTooltipsAndCriticalBadges();
        setTimeout(() => { updateBellBadge(); enhanceTooltipsAndCriticalBadges(); }, 800);
        setTimeout(() => { updateBellBadge(); enhanceTooltipsAndCriticalBadges(); }, 2000);
        setTimeout(() => { updateBellBadge(); enhanceTooltipsAndCriticalBadges(); }, 4000);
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
})();(function () {
    'use strict';

    const ACCENT_PALETTES = {
        blue:    { hex: '#2563eb', hover: '#1d4ed8', soft: 'rgba(37, 99, 235, 0.18)', text: '#60a5fa' },
        indigo:  { hex: '#4f46e5', hover: '#4338ca', soft: 'rgba(79, 70, 229, 0.18)', text: '#818cf8' },
        emerald: { hex: '#059669', hover: '#047857', soft: 'rgba(5, 150, 105, 0.18)', text: '#34d399' },
        purple:  { hex: '#9333ea', hover: '#7e22ce', soft: 'rgba(147, 51, 234, 0.18)', text: '#c084fc' }
    };

    const accentStyle = document.createElement('style');
    accentStyle.id = 'dna-accent-theme-override';
    accentStyle.textContent = `
        :root {
            --dna-accent: #2563eb;
            --dna-accent-hover: #1d4ed8;
            --dna-accent-soft: rgba(37, 99, 235, 0.18);
            --dna-accent-text: #60a5fa;
        }

        /* Applica il colore primario scelto */
        .bg-blue-600 { background-color: var(--dna-accent) !important; }
        .hover\\:bg-blue-700:hover { background-color: var(--dna-accent-hover) !important; }
        .text-blue-400 { color: var(--dna-accent-text) !important; }
        .border-blue-500\\/40,
        .border-blue-500\\/30 { border-color: var(--dna-accent) !important; }
        .bg-blue-600\\/20 { background-color: var(--dna-accent-soft) !important; }

        /* Tema chiaro completo */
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
    `;
    if (!document.getElementById('dna-accent-theme-override')) {
        document.head.appendChild(accentStyle);
    }

    window.dnaApplyAccentColor = function (colorName) {
        const key = ACCENT_PALETTES[colorName] ? colorName : 'blue';
        const p = ACCENT_PALETTES[key];
        const root = document.documentElement;
        root.style.setProperty('--dna-accent', p.hex);
        root.style.setProperty('--dna-accent-hover', p.hover);
        root.style.setProperty('--dna-accent-soft', p.soft);
        root.style.setProperty('--dna-accent-text', p.text);

        if (window.settingsState && window.settingsState.appearance) {
            window.settingsState.appearance.accentColor = key;
        }
        try {
            localStorage.setItem('dna_hub_accent', key);
        } catch (e) {}

        if (typeof window.renderSettingsContent === 'function') {
            window.renderSettingsContent();
        }
        if (typeof window.showToast === 'function') {
            window.showToast(`Colore primario impostato su ${key}`, 'info');
        }
    };

    window.dnaSetThemeFromUI = function (isDark) {
        if (typeof window.applyThemeMode === 'function') {
            window.applyThemeMode(Boolean(isDark));
        } else {
            document.body.classList.toggle('theme-light', !isDark);
            document.documentElement.classList.toggle('dark', Boolean(isDark));
            try {
                localStorage.setItem('dna_hub_theme', isDark ? 'dark' : 'light');
            } catch (e) {}
        }
        if (typeof window.renderSettingsKpis === 'function') window.renderSettingsKpis();
        if (typeof window.renderSettingsContent === 'function') window.renderSettingsContent();
    };

    // Ripristina accent salvato all'avvio
    try {
        const savedAccent = localStorage.getItem('dna_hub_accent');
        if (savedAccent && ACCENT_PALETTES[savedAccent]) {
            window.dnaApplyAccentColor(savedAccent);
        }
    } catch (e) {}
})();