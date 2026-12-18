const WIDGET_ID = 'ft-top-reviewers';
const FILTER_KEY = 'reviewFilter';
const FILTERS = {
    all: 'all',
    common: 'common',
    piscine: 'piscine'
};

/** @type {{ scaleTeams: any[], projectKinds: Record<number, string>, login: string } | null} */
let cachedData = null;
let currentFilter = FILTERS.all;

async function getToken() {
    const data = await chrome.storage.local.get(['access_token', 'token_expiry']);
    if (data.access_token && data.token_expiry > Date.now()) return data.access_token;
    return null;
}

async function getStoredFilter() {
    const data = await chrome.storage.local.get([FILTER_KEY]);
    const value = data[FILTER_KEY];
    if (value === FILTERS.common || value === FILTERS.piscine || value === FILTERS.all) return value;
    return FILTERS.all;
}

async function setStoredFilter(filter) {
    currentFilter = filter;
    await chrome.storage.local.set({ [FILTER_KEY]: filter });
}

async function apiFetch(path, token) {
    const res = await fetch(`https://api.intra.42.fr${path}`, {
        headers: { Authorization: `Bearer ${token}` }
    });

    if (res.status === 401) throw new Error('Token expired - reconnect via extension');
    if (!res.ok) throw new Error(`API error ${res.status}: ${res.statusText}`);
    return res.json();
}

function delay(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function isPiscineSlug(slug) {
    if (!slug) return false;
    const s = String(slug).toLowerCase();
    if (s.includes('piscine-reloaded') || s.includes('piscine_reloaded')) return false;
    if (s.includes('42cursus') && s.includes('piscine')) return false;
    return s.startsWith('c-piscine')
        || s.startsWith('discovery-piscine')
        || /(^|\/)c-piscine(-|$)/.test(s)
        || /(^|\/)discovery-piscine(-|$)/.test(s);
}

function kindFromScaleTeam(st) {
    const path = (st.team?.project_gitlab_path || '').toLowerCase();
    if (isPiscineSlug(path) || path.includes('/c-piscine') || path.includes('/discovery-piscine')) {
        return FILTERS.piscine;
    }
    return FILTERS.common;
}

async function fetchPiscineCursusIds(token) {
    try {
        const cursus = await apiFetch('/v2/cursus?page[size]=100', token);
        return new Set(
            (cursus || [])
                .filter(c => c.kind === 'piscine')
                .map(c => c.id)
        );
    } catch {
        return new Set([9]);
    }
}

async function fetchProjectKinds(uid, token, piscineCursusIds) {
    const kinds = {};
    let page = 1;

    while (true) {
        const data = await apiFetch(
            `/v2/users/${uid}/projects_users?page[size]=100&page[number]=${page}`,
            token
        );
        if (!data || data.length === 0) break;

        for (const pu of data) {
            const pid = pu.project?.id;
            if (!pid) continue;

            const cursusIds = pu.cursus_ids || [];
            const fromCursus = cursusIds.some(id => piscineCursusIds.has(id));
            const fromSlug = isPiscineSlug(pu.project?.slug);
            kinds[pid] = (fromCursus || fromSlug) ? FILTERS.piscine : FILTERS.common;
        }

        page++;
        await delay(400);
    }

    return kinds;
}

async function fetchScaleTeams(uid, token, onProgress) {
    let all = [];
    let page = 1;

    while (true) {
        const data = await apiFetch(
            `/v2/users/${uid}/scale_teams/as_corrected?page[size]=100&page[number]=${page}&sort=-created_at`,
            token
        );

        if (!data || data.length === 0) break;
        all = all.concat(data);
        if (onProgress) onProgress(all.length);
        page++;
        await delay(500);
    }

    return all;
}

function getCorrectionKind(st, projectKinds) {
    const pid = st.team?.project_id;
    if (pid != null && projectKinds[pid]) return projectKinds[pid];
    return kindFromScaleTeam(st);
}

function computeTop(scaleTeams, projectKinds, filter) {
    const counts = {};
    let hidden = 0;
    let total = 0;

    for (const st of scaleTeams) {
        const kind = getCorrectionKind(st, projectKinds);
        if (filter !== FILTERS.all && kind !== filter) continue;

        total++;
        const c = st.corrector;
        if (!c) continue;
        if (typeof c === 'string') { hidden++; continue; }
        if (c.login) counts[c.login] = (counts[c.login] || 0) + 1;
    }

    return {
        total,
        hidden,
        top: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10),
        filter
    };
}

function injectStyles() {
    if (document.getElementById('ft-tr-styles')) return;
    const s = document.createElement('style');
    s.id = 'ft-tr-styles';
    s.textContent = `
        #${WIDGET_ID} {
        display: block !important;
        visibility: visible !important;
        opacity: 1 !important;
        background:rgb(29, 32, 40) !important;
        border: 1px solid rgb(40, 43, 51) !important;
        border-radius: 3px !important;
        padding: 16px 18px !important;
        margin: 10px 0 !important;
        font-family: "Lato", Arial, sans-serif !important;
        box-sizing: border-box !important;
        width: 100% !important;
        }
        #${WIDGET_ID} .ftr-title {
        font-size: 13px !important;
        font-weight: 700 !important;
        letter-spacing: 0.05em !important;
        text-transform: uppercase !important;
        color: #9b9bb4 !important;
        margin: 0 0 12px 0 !important;
        padding: 0 0 8px 0 !important;
        border-bottom: 1px solid #252540 !important;
        }
        #${WIDGET_ID} .ftr-filters {
        display: flex !important;
        gap: 4px !important;
        margin: 0 0 12px 0 !important;
        }
        #${WIDGET_ID} .ftr-filter {
        flex: 1 !important;
        padding: 5px 6px !important;
        font-family: "Lato", Arial, sans-serif !important;
        font-size: 10px !important;
        font-weight: 600 !important;
        letter-spacing: 0.03em !important;
        text-transform: uppercase !important;
        color: #666680 !important;
        background: transparent !important;
        border: 1px solid #252540 !important;
        border-radius: 2px !important;
        cursor: pointer !important;
        transition: color 0.15s, border-color 0.15s, background 0.15s !important;
        }
        #${WIDGET_ID} .ftr-filter:hover {
        color: #d0d0e8 !important;
        border-color: #444466 !important;
        }
        #${WIDGET_ID} .ftr-filter.active {
        color: #0d0f14 !important;
        background: #00babc !important;
        border-color: #00babc !important;
        }
        #${WIDGET_ID} .ftr-row {
        display: flex !important;
        align-items: center !important;
        gap: 10px !important;
        padding: 5px 0 !important;
        border-bottom: 1px solid rgba(255,255,255,0.04) !important;
        font-size: 13px !important;
        color: #d0d0e8 !important;
        }
        #${WIDGET_ID} .ftr-row:last-of-type { border-bottom: none !important; }
        #${WIDGET_ID} .ftr-rank {
        width: 18px !important;
        flex-shrink: 0 !important;
        font-size: 11px !important;
        font-weight: 700 !important;
        text-align: right !important;
        color: #444466 !important;
        }
        #${WIDGET_ID} .ftr-rank.top1 { color: #c9942a !important; }
        #${WIDGET_ID} .ftr-rank.top2 { color: #8a8a9a !important; }
        #${WIDGET_ID} .ftr-rank.top3 { color: #7a5030 !important; }
        #${WIDGET_ID} .ftr-login {
        flex: 1 !important;
        color: #d0d0e8 !important;
        text-decoration: none !important;
        font-weight: 500 !important;
        font-size: 13px !important;
        }
        #${WIDGET_ID} .ftr-login:hover { color: #00babc !important; text-decoration: underline !important; }
        #${WIDGET_ID} .ftr-bar-wrap {
        width: 60px !important;
        height: 3px !important;
        background: #252540 !important;
        border-radius: 2px !important;
        overflow: hidden !important;
        flex-shrink: 0 !important;
        }
        #${WIDGET_ID} .ftr-bar {
        height: 100% !important;
        background: #00babc !important;
        border-radius: 2px !important;
        opacity: 0.6 !important;
        }
        #${WIDGET_ID} .ftr-count {
        width: 28px !important;
        text-align: right !important;
        font-size: 13px !important;
        font-weight: 600 !important;
        color: #00babc !important;
        flex-shrink: 0 !important;
        }
        #${WIDGET_ID} .ftr-unit {
        font-size: 10px !important;
        color: #444466 !important;
        flex-shrink: 0 !important;
        width: 24px !important;
        }
        #${WIDGET_ID} .ftr-msg  { font-size: 12px !important; color: #666680 !important; margin: 4px 0 !important; }
        #${WIDGET_ID} .ftr-anon { font-size: 11px !important; color: #444466 !important; margin-top: 8px !important; padding-top: 6px !important; border-top: 1px solid #252540 !important; }
        #${WIDGET_ID} .ftr-err  { font-size: 12px !important; color: #cc4444 !important; margin: 4px 0 !important; }
    `;
    document.head.appendChild(s);
}

function getOrCreateWidget() {
    let w = document.getElementById(WIDGET_ID);
    if (w) { w.innerHTML = ''; return w; }

    w = document.createElement('div');
    w.id = WIDGET_ID;
    return w;
}

function setWidgetHTML(html) {
    const w = document.getElementById(WIDGET_ID);
    if (w) w.innerHTML = html;
}

function filtersHTML(active) {
    const options = [
        [FILTERS.all, 'Tous'],
        [FILTERS.common, 'Tronc commun'],
        [FILTERS.piscine, 'Piscine']
    ];

    return `
        <div class="ftr-filters" role="tablist" aria-label="Type de corrections">
            ${options.map(([value, label]) => `
                <button type="button" class="ftr-filter${active === value ? ' active' : ''}" data-filter="${value}">
                    ${label}
                </button>
            `).join('')}
        </div>
    `;
}

function bindFilterButtons() {
    const root = document.getElementById(WIDGET_ID);
    if (!root) return;

    root.querySelectorAll('.ftr-filter').forEach(btn => {
        btn.addEventListener('click', async () => {
            const filter = btn.getAttribute('data-filter');
            if (!filter || filter === currentFilter) return;

            await setStoredFilter(filter);
            root.querySelectorAll('.ftr-filter').forEach(el => {
                el.classList.toggle('active', el.getAttribute('data-filter') === filter);
            });

            if (cachedData) {
                renderResults(computeTop(cachedData.scaleTeams, cachedData.projectKinds, filter));
            }
        });
    });
}

function renderResults({ top, total, hidden, filter }) {
    const header = `<p class="ftr-title">Top Reviewers</p>` + filtersHTML(filter);
    const rankClass = ['top1', 'top2', 'top3'];

    if (top.length === 0) {
        const scope =
            filter === FILTERS.piscine ? 'en piscine'
            : filter === FILTERS.common ? 'en tronc commun'
            : '';
        const msg = hidden > 0
            ? `${total} evaluation${total > 1 ? 's' : ''}${scope ? ' ' + scope : ''} - anonymous reviewers`
            : `No evaluation found${scope ? ' ' + scope : ''}`;
        setWidgetHTML(header + `<p class="ftr-msg">${msg}</p>`);
        bindFilterButtons();
        return;
    }

    const maxCount = top[0][1];

    const rows = top.map(([login, count], i) => {
        const pct = Math.round((count / maxCount) * 100);
        return `
        <div class="ftr-row">
            <span class="ftr-rank ${rankClass[i] ?? ''}">${i + 1}</span>
            <a class="ftr-login" href="/users/${login}">${login}</a>
            <span class="ftr-bar-wrap"><span class="ftr-bar" style="width:${pct}%"></span></span>
            <span class="ftr-count">${count}</span>
            <span class="ftr-unit">corr.</span>
        </div>
        `;
    }).join('');

    const anonNote = hidden > 0
        ? `<p class="ftr-anon">${hidden} correction${hidden > 1 ? 's' : ''} anonyme${hidden > 1 ? 's' : ''} non comptabilisée${hidden > 1 ? 's' : ''}</p>`
        : '';

    setWidgetHTML(header + rows + anonNote);
    bindFilterButtons();
}

function insertWidget(widget) {
    const allCI = document.querySelectorAll('.container-inner-item');
    if (allCI.length > 0) {
        const last = allCI[allCI.length - 1];
        last.parentNode.insertBefore(widget, last.nextSibling);
        return true;
    }

    const main = document.querySelector('.main-block');
    if (main) { main.appendChild(widget); return true; }

    const mainEl = document.querySelector('main');
    if (mainEl) { mainEl.appendChild(widget); return true; }

    document.body.appendChild(widget);
    return true;
}

function waitForElement(selector, timeout = 5000) {
    return new Promise((resolve) => {
        if (document.querySelector(selector)) return resolve(document.querySelector(selector));

        const obs = new MutationObserver(() => {
            const el = document.querySelector(selector);
            if (el) { obs.disconnect(); resolve(el); }
        });
        obs.observe(document.body, { childList: true, subtree: true });
        setTimeout(() => { obs.disconnect(); resolve(null); }, timeout);
    });
}

async function run() {
    const match = window.location.pathname.match(/^\/users\/([^/?#]+)/);
    if (!match) return;
    const login = decodeURIComponent(match[1]);

    console.log(`[42TopReviewers] On the profile of "${login}"`);

    injectStyles();
    currentFilter = await getStoredFilter();

    await waitForElement('.container-inner-item');

    const widget = getOrCreateWidget();
    widget.innerHTML = `
        <p class="ftr-title">Top Reviewers</p>
        ${filtersHTML(currentFilter)}
        <p class="ftr-msg">Loading...</p>
    `;

    if (!document.getElementById(WIDGET_ID)) insertWidget(widget);
    bindFilterButtons();

    const token = await getToken();
    if (!token) {
        setWidgetHTML(`
        <p class="ftr-title">Top Reviewers</p>
        <p class="ftr-msg">Connect via the extension to see the ranking</p>
        `);
        return;
    }

    try {
        if (cachedData?.login === login) {
            renderResults(computeTop(cachedData.scaleTeams, cachedData.projectKinds, currentFilter));
            return;
        }

        const users = await apiFetch(`/v2/users?filter[login]=${encodeURIComponent(login)}`, token);
        if (!users || users.length === 0) throw new Error(`Login "${login}" not found`);
        const uid = users[0].id;

        setWidgetHTML(`
            <p class="ftr-title">Top Reviewers</p>
            ${filtersHTML(currentFilter)}
            <p class="ftr-msg">Loading projects...</p>
        `);
        bindFilterButtons();

        const piscineCursusIds = await fetchPiscineCursusIds(token);
        const projectKinds = await fetchProjectKinds(uid, token, piscineCursusIds);

        const scaleTeams = await fetchScaleTeams(uid, token, (loaded) => {
            setWidgetHTML(`
                <p class="ftr-title">Top Reviewers</p>
                ${filtersHTML(currentFilter)}
                <p class="ftr-msg">Loading - ${loaded} evaluations</p>
            `);
            bindFilterButtons();
        });

        cachedData = { scaleTeams, projectKinds, login };
        renderResults(computeTop(scaleTeams, projectKinds, currentFilter));
    } catch (err) {
        setWidgetHTML(`
            <p class="ftr-title">Top Reviewers</p>
            ${filtersHTML(currentFilter)}
            <p class="ftr-err">${err.message}</p>
        `);
        bindFilterButtons();
    }
}

run();

document.addEventListener('turbolinks:load', () => {
    cachedData = null;
    run();
});
document.addEventListener('turbo:load', () => {
    cachedData = null;
    run();
});
