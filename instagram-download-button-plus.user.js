// ==UserScript==
// @name                Instagram Download Button Plus
// @name:es             Descargador de Instagram Plus
// @namespace           instagram-download-button-plus
// @version             1.1.1
// @description         Download or open Instagram posts, reels, stories, highlights and HD profile pictures, with the exact upload date and time in the file name
// @description:es      Descarga o abre posts, reels, historias, destacadas y fotos de perfil HD, con fecha y hora exactas en el nombre del archivo
// @author              ZhiYu (original), modified version
// @match               https://www.instagram.com/*
// @icon                https://www.google.com/s2/favicons?sz=64&domain=instagram.com
// @grant               none
// @homepageURL         https://github.com/jasonlakez/instagram-download-button-plus
// @updateURL           https://raw.githubusercontent.com/jasonlakez/instagram-download-button-plus/main/instagram-download-button-plus.user.js
// @downloadURL         https://raw.githubusercontent.com/jasonlakez/instagram-download-button-plus/main/instagram-download-button-plus.user.js
// @license             MIT
// ==/UserScript==

// Based on "Instagram Download Button" 1.17.21 by ZhiYu (MIT)
// https://github.com/y252328/Instagram_Download_Button
// La consulta GraphQL de historias se basa en "IG Clean Downloader" de mandy321 (MIT)
// https://github.com/mandy321/ig-clean-downloader

(function () {
    'use strict';

    // =================
    // =   Opciones    =
    // =================
    // %id% usuario, %datetime% fecha y hora, %medianame% nombre original,
    // %postId% código del post, %mediaIndex% posición en el carrusel (desde 0)
    const postFilenameTemplate = '%id%-%datetime%-%medianame%';
    const storyFilenameTemplate = postFilenameTemplate;
    // %y% %m% %d% %H% %M% %S% (en la hora local de tu equipo)
    const datetimeTemplate = '%y%%m%%d%_%H%%M%%S%';
    const replaceJpegWithJpg = false;
    const prefetchOnHover = true;     // busca el enlace al pasar el mouse, para que el clic sea más rápido
    const delayBetweenDownloads = 600; // ms entre archivos en "descargar todo"

    const VERSION = '1.1.1';
    // si el script está instalado dos veces, funciona uno solo
    if (window.igdlPlusVersion) return;
    window.igdlPlusVersion = VERSION;
    const APP_ID_FALLBACK = '936619743392459';
    const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const CACHE_MS = 20 * 60 * 1000;
    const POST_PATH = /^\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/(?!audio\/)([\w-]{5,})/;
    const PROFILE_PATH = /^\/([\w.]+)\/?(?:(?:reels|tagged|saved|reposts)\/?)?$/;
    const NOT_PROFILES = new Set(['explore', 'reels', 'direct', 'accounts', 'stories', 'p', 'reel', 'tv', 'about', 'legal', 'web', 'your_activity', 'notifications']);

    const ICONS = {
        newtab: ['0 0 482.239 482.239', 'm465.016 0h-344.456c-9.52 0-17.223 7.703-17.223 17.223v86.114h-86.114c-9.52 0-17.223 7.703-17.223 17.223v344.456c0 9.52 7.703 17.223 17.223 17.223h344.456c9.52 0 17.223-7.703 17.223-17.223v-86.114h86.114c9.52 0 17.223-7.703 17.223-17.223v-344.456c0-9.52-7.703-17.223-17.223-17.223zm-120.56 447.793h-310.01v-310.01h310.011v310.01zm103.337-103.337h-68.891v-223.896c0-9.52-7.703-17.223-17.223-17.223h-223.896v-68.891h310.011v310.01z', 'Abrir en otra pestaña'],
        download: ['0 0 477.867 477.867', 'M443.733,307.2c-9.426,0-17.067,7.641-17.067,17.067v102.4c0,9.426-7.641,17.067-17.067,17.067H68.267 c-9.426,0-17.067-7.641-17.067-17.067v-102.4c0-9.426-7.641-17.067-17.067-17.067s-17.067,7.641-17.067,17.067v102.4 c0,28.277,22.923,51.2,51.2,51.2H409.6c28.277,0,51.2-22.923,51.2-51.2v-102.4C460.8,314.841,453.159,307.2,443.733,307.2z M335.947,295.134c-6.614-6.387-17.099-6.387-23.712,0L256,351.334V17.067C256,7.641,248.359,0,238.933,0 s-17.067,7.641-17.067,17.067v334.268l-56.201-56.201c-6.78-6.548-17.584-6.36-24.132,0.419c-6.388,6.614-6.388,17.099,0,23.713 l85.333,85.333c6.657,6.673,17.463,6.687,24.136,0.031c0.01-0.01,0.02-0.02,0.031-0.031l85.333-85.333 C342.915,312.486,342.727,301.682,335.947,295.134z', 'Descargar'],
        all: ['0 0 24 24', 'M7 1h14a2 2 0 0 1 2 2v14h-2V3H7V1zM3 5h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v14h14V7H3zm6 2h2v5h2.5L10 18l-3.5-4H9V9z', 'Descargar todo'],
        // solo en historias
        mentions: ['0 0 24 24', 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10h5v-2h-5c-4.34 0-8-3.66-8-8s3.66-8 8-8 8 3.66 8 8v1.43c0 .79-.71 1.57-1.5 1.57s-1.5-.78-1.5-1.57V12c0-2.76-2.24-5-5-5s-5 2.24-5 5 2.24 5 5 5c1.38 0 2.64-.56 3.54-1.47.65.89 1.77 1.47 2.96 1.47 1.97 0 3.5-1.6 3.5-3.57V12c0-5.52-4.48-10-10-10zm0 13c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3z', 'Ver menciones']
    };

    // =================
    // =    Página     =
    // =================
    function pageKind() {
        const path = location.pathname;
        if (path.startsWith('/stories/')) return 'story';
        if (POST_PATH.test(path)) return 'post';
        const m = path.match(PROFILE_PATH);
        return m && !NOT_PROFILES.has(m[1]) ? 'profile' : 'feed';
    }

    function codeFromHref(href) {
        try {
            const m = new URL(href, location.origin).pathname.match(POST_PATH);
            return m ? m[1] : null;
        } catch (e) {
            return null;
        }
    }

    function findPostCode(root) {
        const own = codeFromHref(location.pathname);
        if (own && root.tagName !== 'ARTICLE') return own;
        // el enlace que envuelve la fecha es el permalink del post
        for (const time of root.querySelectorAll('a[href] time')) {
            const code = codeFromHref(time.closest('a').getAttribute('href'));
            if (code) return code;
        }
        if (own) return own;
        for (const a of root.querySelectorAll('a[href]')) {
            const code = codeFromHref(a.getAttribute('href'));
            if (code) return code;
        }
        return null;
    }

    function area(el) {
        // superficie visible en pantalla
        const r = el.getBoundingClientRect();
        const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
        const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
        return w > 0 && h > 0 ? w * h : 0;
    }

    function biggest(els) {
        let best = null;
        let max = 0;
        for (const el of els) {
            const size = area(el);
            if (size > max) {
                max = size;
                best = el;
            }
        }
        return best;
    }

    // Instagram puede dejar el feed cargado y oculto detrás de la historia
    function shown(el) {
        if (!el.getClientRects().length) return false;
        return el.checkVisibility ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : getComputedStyle(el).visibility !== 'hidden';
    }

    // la tarjeta de la historia actual, sin las vistas previas de los costados
    function storyCard() {
        const media = biggest([...document.querySelectorAll('img, video')].filter(el => !el.closest('article') && shown(el)));
        let card = media;
        while (card && !card.querySelector('time')) card = card.parentElement;
        return card && card !== document.body ? card : null;
    }

    function baseName(url) {
        try {
            return new URL(url, location.origin).pathname.split('/').pop();
        } catch (e) {
            return '';
        }
    }

    // nombres de los archivos que se ven dentro de un elemento
    function visibleNames(root) {
        const names = new Set();
        for (const el of root.querySelectorAll('img, video')) {
            if (area(el) < 20000) continue;
            for (const url of [el.currentSrc, el.src, el.poster]) {
                if (url && /^https?:/.test(url)) names.add(baseName(url));
            }
        }
        return names;
    }

    function itemNames(item) {
        return [...(item.image_versions2?.candidates || []), ...(item.video_versions || [])].map(v => baseName(v.url));
    }

    // =================
    // =     API       =
    // =================
    const cache = new Map();

    function cached(key, load) {
        const hit = cache.get(key);
        if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;
        const promise = load();
        cache.set(key, { at: Date.now(), promise });
        promise.then(v => { if (!v) cache.delete(key); }, () => cache.delete(key));
        return promise;
    }

    let appId = null;
    function getAppId() {
        if (!appId) {
            for (const s of document.scripts) {
                const m = s.textContent.match(/"(?:X-IG-App-ID|APP_ID)":"(\d+)"/);
                if (m) {
                    appId = m[1];
                    break;
                }
            }
        }
        return appId || APP_ID_FALLBACK;
    }

    let lastStatus = 0;
    async function api(path) {
        const headers = { 'X-IG-App-ID': getAppId() };
        const csrf = document.cookie.match(/(?:^|; )csrftoken=([^;]+)/);
        if (csrf) headers['X-CSRFToken'] = csrf[1];
        const resp = await fetch('/api/v1/' + path, { headers, credentials: 'include' });
        lastStatus = resp.status;
        if (resp.status === 429) throw new Error('Instagram limitó los pedidos. Esperá unos minutos.');
        const data = resp.ok ? await resp.json().catch(() => null) : null;
        if (data) return data;
        // respaldo: el servidor que usa el script original
        return fetch('https://i.instagram.com/api/v1/' + path, { headers: { 'X-IG-App-ID': getAppId() }, credentials: 'include' })
            .then(r => (r.ok ? r.json() : null)).catch(() => null);
    }

    function codeToId(code) {
        const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
        // los posts privados agregan 28 caracteres al código
        const short = code.length > 28 ? code.slice(0, -28) : code;
        let id = 0n;
        for (const ch of short) id = id * 64n + BigInt(abc.indexOf(ch));
        return id.toString();
    }

    const hasMedia = item => Boolean(item && (item.carousel_media?.length || item.video_versions?.length || item.image_versions2?.candidates?.length));

    function mediaInfo(id) {
        return cached('media:' + id, async () => {
            const item = (await api(`media/${id}/info/`))?.items?.[0];
            return hasMedia(item) ? item : null;
        });
    }

    // respaldo: los datos que vienen dentro del HTML del post
    function mediaFromHtml(code) {
        return cached('html:' + code, async () => {
            const resp = await fetch(`/p/${code}/`, { credentials: 'include' });
            if (!resp.ok) return null;
            const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
            for (const s of doc.querySelectorAll('script[type="application/json"]')) {
                if (!s.textContent.includes(code)) continue;
                let stack;
                try {
                    stack = [JSON.parse(s.textContent)];
                } catch (e) {
                    continue;
                }
                while (stack.length) {
                    const node = stack.pop();
                    if (!node || typeof node !== 'object') continue;
                    if (node.code === code && hasMedia(node)) return node;
                    stack.push(...Object.values(node));
                }
            }
            return null;
        });
    }

    function userProfile(username) {
        return cached('user:' + username, async () =>
            (await api('users/web_profile_info/?username=' + encodeURIComponent(username)))?.data?.user || null);
    }

    const numericId = value => String(value ?? '').match(/^\d+$/)?.[0] || null;

    // identificador de un usuario dentro de cualquier objeto
    function idInData(data, username) {
        const stack = [data];
        const seen = new Set();
        while (stack.length && seen.size < 200000) {
            const node = stack.pop();
            if (!node || typeof node !== 'object' || seen.has(node)) continue;
            seen.add(node);
            if (node.username === username) {
                const id = numericId(node.pk) || numericId(node.pk_id) || numericId(node.id);
                if (id) return id;
            }
            stack.push(...Object.values(node));
        }
        return null;
    }

    function idInScripts(doc, username) {
        for (const s of doc.querySelectorAll('script[type="application/json"]')) {
            if (!s.textContent.includes(`"${username}"`)) continue;
            try {
                const id = idInData(JSON.parse(s.textContent), username);
                if (id) return id;
            } catch (e) { /* JSON incompleto */ }
        }
        return null;
    }

    // recorre los datos de React de la historia visible; visit devuelve true para cortar
    function walkStoryProps(visit) {
        const card = storyCard();
        const start = card && (biggest(card.querySelectorAll('img, video')) || card);
        const key = start && Object.keys(start).find(k => k.startsWith('__reactFiber$'));
        const seen = new Set();
        for (let fiber = key && start[key], i = 0; fiber && i < 100; fiber = fiber.return, i++) {
            const queue = [[fiber.memoizedProps, 0]];
            while (queue.length && seen.size < 20000) {
                const [node, depth] = queue.pop();
                if (!node || typeof node !== 'object' || node instanceof Node || seen.has(node)) continue;
                seen.add(node);
                if (visit(node)) return;
                if (depth < 5) {
                    for (const [k, v] of Object.entries(node)) {
                        if (k !== '_owner' && k !== 'stateNode') queue.push([v, depth + 1]);
                    }
                }
            }
        }
    }

    // el enlace de la imagen suele incluir el identificador de la historia
    function storyIdFromImage() {
        const img = biggest(storyCard()?.querySelectorAll('img') || []);
        try {
            const value = new URL(img.currentSrc || img.src).searchParams.get('ig_cache_key').split('.')[0];
            return atob(value.replace(/-/g, '+').replace(/_/g, '/')).match(/^\d{10,}/)?.[0] || null;
        } catch (e) {
            return null;
        }
    }

    async function findUserId(username, item) {
        const user = item?.user || item?.owner || {};
        const direct = numericId(user.pk) || numericId(user.pk_id) || numericId(user.id) || numericId(String(item?.id || '').split('_')[1]);
        if (direct) return { id: direct };
        let id = null;
        walkStoryProps(node => {
            if (node.username === username) id = numericId(node.pk) || numericId(node.pk_id) || numericId(node.id);
            return id;
        });
        id = id || idInScripts(document, username);
        if (id) return { id };
        const report = ['usuario: página no'];
        const sources = [
            ['perfil', async () => numericId((await userProfile(username))?.id)],
            ['búsqueda', async () => idInData(await api('web/search/topsearch/?context=blended&query=' + encodeURIComponent(username)), username)],
            ['html', async () => {
                const resp = await fetch(`/${encodeURIComponent(username)}/`, { credentials: 'include' });
                lastStatus = resp.status;
                const text = await resp.text();
                return text.match(/"profile_id":"(\d+)"/)?.[1] || text.match(/"profilePage_(\d+)"/)?.[1]
                    || idInScripts(new DOMParser().parseFromString(text, 'text/html'), username);
            }]
        ];
        for (const [name, load] of sources) {
            lastStatus = 0;
            try {
                id = await load();
            } catch (e) { /* queda en el informe */ }
            if (id) return { id };
            report.push(`${name} ${lastStatus || 'error'}`);
        }
        return { id: null, report: report.join(', ') };
    }

    // busca en cualquier respuesta un grupo de historias; key es el id o el usuario, y null acepta el primero
    function findReel(data, reelId) {
        const stack = [data];
        while (stack.length) {
            const node = stack.pop();
            if (!node || typeof node !== 'object') continue;
            if (Array.isArray(node.items) && node.items.some(hasMedia)) {
                const ids = [node.id, node.pk, node.user?.pk, node.user?.id, node.user?.username, node.items[0]?.user?.pk].map(String);
                if (!reelId || ids.includes(reelId)) return node;
            }
            stack.push(...Object.values(node));
        }
        return null;
    }

    function pageToken(name) {
        try {
            const token = window.require(name)?.token;
            if (token) return token;
        } catch (e) { /* sigue con el HTML */ }
        const pattern = new RegExp(`"${name}",\\[\\],\\{"token":"([^"]+)"`);
        for (const s of document.scripts) {
            const m = s.textContent.match(pattern);
            if (m) return m[1];
        }
        return '';
    }

    const STORY_QUERIES = {
        user: ['29170422829314651', 'PolarisStoriesV3ReelPageStandaloneQuery', id => ({ reel_ids_arr: [id] })],
        highlight: ['29299425373007309', 'PolarisStoriesV3HighlightsPageQuery', id => ({ initial_reel_id: id, reel_ids: [id], first: 999, last: 0 })]
    };

    function graphqlStories(reelId) {
        const [docId, name, variables] = STORY_QUERIES[reelId.startsWith('highlight:') ? 'highlight' : 'user'];
        const dtsg = pageToken('DTSGInitialData');
        const lsd = pageToken('LSD');
        const cookie = key => document.cookie.match(new RegExp(`(?:^|; )${key}=([^;]+)`))?.[1] || '';
        const body = new URLSearchParams({
            av: cookie('ds_user_id') || '0',
            __user: '0',
            __a: '1',
            __d: 'www',
            fb_dtsg: dtsg,
            jazoest: '2' + [...dtsg].reduce((sum, ch) => sum + ch.charCodeAt(0), 0),
            lsd,
            fb_api_caller_class: 'RelayModern',
            fb_api_req_friendly_name: name,
            server_timestamps: 'true',
            doc_id: docId,
            variables: JSON.stringify({ ...variables(reelId), __relay_internal__pv__PolarisCommunityNoteStoriesLabelEnabledrelayprovider: true })
        });
        return fetch('/graphql/query', {
            method: 'POST',
            credentials: 'include',
            headers: { 'X-IG-App-ID': getAppId(), 'X-CSRFToken': cookie('csrftoken'), 'X-FB-LSD': lsd, 'X-FB-Friendly-Name': name },
            body
        });
    }

    // último recurso: los identificadores que la propia página tiene en memoria
    function storyIdsFromPage(currentId) {
        const idOf = x => String(x?.pk || x?.id || x?.__id || '').match(/^\d{5,}/)?.[0];
        if (!currentId) return null;
        let best = null;
        walkStoryProps(node => {
            if (!Array.isArray(node) || !node.length) return false;
            const ids = node.map(idOf);
            if (ids.every(Boolean) && ids.includes(currentId) && ids.length > (best?.length || 0)) best = ids;
            return false;
        });
        return best;
    }

    // prueba varias fuentes, porque Instagram suele cambiar o limitar alguna
    async function loadTray(reelId, currentId, username) {
        const highlight = Boolean(reelId?.startsWith('highlight:'));
        const rest = { headers: { 'X-IG-App-ID': getAppId() }, credentials: 'include' };
        const query = 'feed/reels_media/?reel_ids=' + encodeURIComponent(reelId);
        const sources = !reelId ? [] : [
            ['api', () => fetch('/api/v1/' + query, rest)],
            ['graphql', () => graphqlStories(reelId)],
            ['i.api', () => fetch('https://i.instagram.com/api/v1/' + query, rest)]
        ];
        if (reelId && !highlight) sources.push(['user', () => fetch(`/api/v1/feed/user/${reelId}/story/`, rest)]);
        const report = [];
        // si se conoce la historia actual, la lista tiene que incluirla
        const valid = reel => reel && (!currentId || reel.items.some(i => String(i.pk || i.id).split('_')[0] === currentId));

        for (const [name, load] of sources) {
            try {
                const resp = await load();
                const text = (await resp.text()).replace(/^for \(;;\);/, '');
                // GraphQL puede responder un JSON por línea
                let data;
                try {
                    data = JSON.parse(text);
                } catch (e) {
                    data = text.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
                }
                const reel = findReel(data, reelId) || findReel(data, null);
                if (valid(reel)) return { reel };
                report.push(`${name} ${resp.status}${resp.ok ? ' sin lista' : ''}`);
            } catch (e) {
                report.push(`${name} error`);
            }
        }

        try {
            const resp = await fetch(location.pathname, { credentials: 'include' });
            const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
            for (const s of [...document.scripts, ...doc.scripts]) {
                if (s.type !== 'application/json' || !s.textContent.includes('"items"')) continue;
                let reel = null;
                try {
                    reel = findReel(JSON.parse(s.textContent), reelId || username);
                } catch (e) { /* JSON incompleto */ }
                if (valid(reel)) return { reel };
            }
            report.push(`html ${resp.status} sin lista`);
        } catch (e) {
            report.push('html error');
        }

        const ids = storyIdsFromPage(currentId || storyIdFromImage());
        if (ids) {
            const items = [];
            for (const id of ids) items.push(await mediaInfo(id).catch(() => null));
            if (items.every(Boolean)) return { reel: { items } };
            report.push(`página ${items.filter(Boolean).length}/${ids.length}`);
        } else {
            report.push('página sin lista');
        }
        return { reel: null, report: report.join(', ') };
    }

    async function storyTray(reelId, currentId, username) {
        const key = 'tray:' + (reelId || username);
        const result = await cached(key, () => loadTray(reelId, currentId, username));
        if (!result.reel) cache.delete(key);
        return result;
    }

    // =================
    // =    Medios     =
    // =================
    function bestUrl(item) {
        const list = item.video_versions?.length ? item.video_versions : item.image_versions2?.candidates || [];
        const size = v => (v.width || 0) * (v.height || 0);
        // si empatan, queda la primera, que es la que Instagram prefiere
        return list.reduce((a, b) => (!a || size(b) > size(a) ? b : a), null)?.url || null;
    }

    function domDate(root) {
        const value = root.querySelector('time[datetime]')?.getAttribute('datetime');
        return value ? new Date(value) : null;
    }

    function domUser(root) {
        for (const a of root.querySelectorAll('header a[href], a[href]')) {
            const m = a.getAttribute('href').match(/^\/([\w.]+)\/$/);
            if (m && !NOT_PROFILES.has(m[1])) return m[1];
        }
        return 'instagram';
    }

    // último recurso: lo que se ve en pantalla
    function domMedia(root) {
        const el = biggest(root.querySelectorAll('video, img'));
        if (!el) return null;
        if (el.tagName === 'IMG') return el.currentSrc || el.src;
        // los videos blob: no se pueden bajar, y bajar solo la portada sería engañoso
        const src = el.currentSrc || el.src;
        return src && !src.startsWith('blob:') ? src : null;
    }

    function activeSlide(root) {
        const first = root.querySelector('li[style*="translateX"]');
        if (!first) return null;
        let view = first.parentElement;
        while (view !== root && getComputedStyle(view).overflowX === 'visible') view = view.parentElement;
        const box = view.getBoundingClientRect();
        const center = box.left + box.width / 2;
        let best = null;
        let min = Infinity;
        for (const li of first.parentElement.children) {
            const r = li.getBoundingClientRect();
            if (r.width < 100) continue;
            const dist = Math.abs(r.left + r.width / 2 - center);
            if (dist < min) {
                min = dist;
                best = li;
            }
        }
        return best;
    }

    function carouselIndex(root, slides) {
        const li = activeSlide(root);
        if (li) {
            const names = visibleNames(li);
            const byName = slides.findIndex(s => itemNames(s).some(n => names.has(n)));
            if (byName >= 0) return byName;
        }
        // punto activo del indicador
        const dots = [...root.querySelectorAll('div._acnb')];
        const dot = dots.findIndex(d => d.classList.length === 2);
        if (dots.length === slides.length && dot >= 0) return dot;
        if (li) {
            const x = li.style.transform.match(/translateX\((-?[\d.]+)px\)/);
            const index = x ? Math.round(Math.abs(x[1]) / li.getBoundingClientRect().width) : -1;
            if (index >= 0 && index < slides.length) return index;
        }
        const param = parseInt(new URLSearchParams(location.search).get('img_index'), 10);
        if (param >= 1 && param <= slides.length) return param - 1;
        throw new Error('No pude saber qué foto del carrusel se ve. Probá con "Descargar todo".');
    }

    async function resolvePost(root, all) {
        const code = findPostCode(root);
        let item = null;
        if (code) item = await mediaInfo(codeToId(code)) || await mediaFromHtml(code);
        if (!item) {
            if (all) throw new Error('Instagram no devolvió los datos del post.');
            const url = domMedia(activeSlide(root) || root);
            if (!url) throw new Error('No encontré el archivo del post.');
            return [{ url, user: domUser(root), date: domDate(root), postId: code, index: 0 }];
        }
        const slides = item.carousel_media?.length ? item.carousel_media : [item];
        const entry = (slide, index) => ({
            url: bestUrl(slide),
            user: item.user?.username || item.owner?.username || domUser(root),
            date: item.taken_at ? new Date(item.taken_at * 1000) : domDate(root),
            postId: code,
            index
        });
        if (all) return slides.map(entry);
        const index = slides.length > 1 ? carouselIndex(root, slides) : 0;
        return [entry(slides[index], index)];
    }

    function currentStory(items, section) {
        if (items.length === 1) return items[0];
        let options = items;
        const date = domDate(section);
        if (date) {
            const sec = Math.floor(date.getTime() / 1000);
            const same = items.filter(i => Math.abs(i.taken_at - sec) <= 1);
            if (same.length === 1) return same[0];
            if (same.length) options = same;
        }
        const names = visibleNames(section);
        const byName = options.filter(i => itemNames(i).some(n => names.has(n)));
        if (byName.length === 1) return byName[0];
        // barra de progreso activa
        const bar = section.querySelector('div[style^="transform"]')?.parentElement;
        if (bar && bar.parentElement.children.length === items.length) {
            return items[[...bar.parentElement.children].indexOf(bar)];
        }
        return null;
    }

    async function resolveStory(section, all) {
        const [, who, id] = location.pathname.match(/^\/stories\/([^/]+)(?:\/(\d+))?/) || [];
        const highlight = who === 'highlights';
        // la primera historia puede abrir en /stories/usuario/ sin identificador
        const mediaId = highlight ? null : id || storyIdFromImage();
        let item = mediaId ? await mediaInfo(mediaId) : null;
        if (!id && item?.user?.username && item.user.username !== who) item = null;
        let reel = null;
        let report = '';
        if (all || !item) {
            const found = highlight ? { id: 'highlight:' + id } : await findUserId(who, item);
            const tray = await storyTray(found.id, highlight ? null : id, highlight ? null : who);
            reel = tray.reel;
            report = [found.report, tray.report].filter(Boolean).join(', ');
            if (reel && !item) item = currentStory(reel.items, section);
        }
        const user = reel?.user?.username || item?.user?.username || (highlight ? domUser(section) : who);
        const entry = (it, index) => ({ url: bestUrl(it), user, date: it.taken_at ? new Date(it.taken_at * 1000) : domDate(section), postId: it.code || it.pk, index });
        if (all) {
            if (!reel) throw new Error(`Instagram no devolvió la lista de historias (v${VERSION}: ${report}).`);
            return reel.items.filter(hasMedia).map(entry);
        }
        if (item) return [entry(item, 0)];
        const url = domMedia(section);
        if (!url) throw new Error('No encontré el archivo de la historia.');
        return [{ url, user, date: domDate(section), postId: id, index: 0 }];
    }

    // =================
    // =   Menciones   =
    // =================
    // Instagram manda las cuentas mencionadas aparte de la imagen, aunque la etiqueta
    // sea diminuta, esté tapada o quede fuera de la pantalla
    function mentionsOf(item) {
        const found = new Map();
        const add = (user, place) => {
            if (!user?.username) return;
            const size = v => (v === undefined || v === null ? null : Number(v));
            const [x, y, w, h] = [place?.x, place?.y, place?.width, place?.height].map(size);
            // x e y son el centro de la etiqueta; todo va de 0 a 1
            const outside = (x !== null && (x < 0 || x > 1)) || (y !== null && (y < 0 || y > 1));
            const tiny = (w !== null && w < 0.06) || (h !== null && h < 0.015);
            const hidden = Boolean(Number(place?.is_hidden)) || outside || tiny;
            const old = found.get(user.username);
            // si una de las etiquetas se ve bien, la cuenta no está escondida
            found.set(user.username, { username: user.username, name: user.full_name || old?.name || '', hidden: hidden && (!old || old.hidden) });
        };
        for (const m of item?.reel_mentions || []) add(m.user, m);
        for (const s of item?.story_bloks_stickers || []) add(s.bloks_sticker?.sticker_data?.ig_mention, s);
        return [...found.values()];
    }

    async function showMentions(btn) {
        if (btn.dataset.busy) return;
        btn.dataset.busy = '1';
        btn.style.opacity = '0.4';
        try {
            // la historia puede avanzar durante la espera: se anota cuál era
            const section = storyCard() || biggest(document.querySelectorAll('section')) || document.body;
            const [, who, id] = location.pathname.match(/^\/stories\/([^/]+)(?:\/(\d+))?/) || [];
            const highlight = who === 'highlights';
            const storyId = highlight ? null : id || storyIdFromImage();
            const pk = it => String(it?.pk || it?.id || '').split('_')[0];
            let item = storyId ? await mediaInfo(storyId) : null;
            if (!id && item?.user?.username && item.user.username !== who) item = null;
            let list = mentionsOf(item);
            if (!list.length) {
                // otra fuente, por si la primera no trae las menciones
                const found = highlight ? { id: 'highlight:' + id } : await findUserId(who, item);
                const { reel } = await storyTray(found.id, highlight ? null : id, highlight ? null : who);
                const same = reel && (item || storyId ? reel.items.find(i => pk(i) === (item ? pk(item) : storyId)) : currentStory(reel.items, section));
                list = mentionsOf(same);
                item = item || same;
            }
            if (!item) throw new Error('Instagram no devolvió los datos de esta historia.');
            showMentionList(list, item.user?.username || (highlight ? domUser(section) : who), item.taken_at);
        } catch (e) {
            console.error('[IG Download]', e);
            toast(e.message);
        } finally {
            delete btn.dataset.busy;
            btn.style.opacity = '';
        }
    }

    function showMentionList(list, owner, takenAt) {
        document.getElementById('igdlp-mentions')?.remove();
        const box = document.createElement('div');
        box.id = 'igdlp-mentions';
        box.style.cssText = `position:fixed;left:50%;transform:translateX(-50%);bottom:calc(${IS_IOS ? 90 : 24}px + env(safe-area-inset-bottom));z-index:2147483647;box-sizing:border-box;width:min(360px,calc(100vw - 32px));max-height:50vh;overflow:auto;padding:14px 16px;border-radius:14px;background:#262626;color:#fff;font:15px system-ui,sans-serif;box-shadow:0 4px 24px rgba(0,0,0,.5);`;
        // que tocar la lista no cambie de historia
        for (const type of ['click', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) box.addEventListener(type, e => e.stopPropagation());
        const line = (tag, text, style, parent = box) => {
            const el = document.createElement(tag);
            el.textContent = text;
            el.style.cssText = style;
            parent.append(el);
            return el;
        };
        const head = line('div', '', 'display:flex;align-items:center;justify-content:space-between;gap:12px;');
        const when = takenAt ? ', ' + new Date(takenAt * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
        line('div', `Menciones · @${owner}${when}`, 'font-weight:600;', head);
        const close = line('button', '✕', 'min-width:44px;min-height:44px;margin:-10px -12px -10px 0;border:0;background:none;color:#fff;font-size:17px;cursor:pointer;', head);
        close.type = 'button';
        close.setAttribute('aria-label', 'Cerrar');
        close.addEventListener('click', () => box.remove());
        if (!list.length) line('div', 'Instagram no informa menciones en esta historia.', 'margin-top:8px;color:#bbb;');
        for (const m of [...list].sort((a, b) => b.hidden - a.hidden)) {
            const a = line('a', '', 'display:block;padding:9px 0;border-top:1px solid #444;margin-top:8px;color:#fff;text-decoration:none;');
            a.href = `/${encodeURIComponent(m.username)}/`;
            a.target = '_blank';
            a.rel = 'noopener';
            line('div', '@' + m.username, 'font-weight:600;color:#6cb8ff;', a);
            const detail = [m.name, m.hidden ? 'posiblemente escondida' : ''].filter(Boolean).join(' · ');
            if (detail) line('div', detail, 'font-size:13px;color:#bbb;', a);
        }
        document.body.append(box);
    }

    async function resolveProfile() {
        const username = location.pathname.match(PROFILE_PATH)[1];
        const user = await userProfile(username).catch(() => null);
        let url = null;
        if (user?.id) {
            const full = await cached('hd:' + user.id, async () => (await api(`users/${user.id}/info/`))?.user || null).catch(() => null);
            url = full?.hd_profile_pic_url_info?.url;
        }
        url = url || user?.profile_pic_url_hd || document.querySelector('header img')?.src;
        if (!url) throw new Error('No encontré la foto de perfil.');
        return [{ url, name: username }];
    }

    function resolve(btn, all) {
        const kind = pageKind();
        const article = btn.closest('article');
        if (kind === 'story') return resolveStory(storyCard() || biggest(document.querySelectorAll('section')) || document.body, all);
        if (kind === 'profile' && !article) return resolveProfile();
        const root = article || btn.closest('main') || document.querySelector('[role="dialog"] article, main article, main') || document.body;
        return resolvePost(root, all);
    }

    // =================
    // =   Descarga    =
    // =================
    const pad = n => String(n).padStart(2, '0');

    function formatDate(d) {
        const parts = { y: d.getFullYear(), m: pad(d.getMonth() + 1), d: pad(d.getDate()), H: pad(d.getHours()), M: pad(d.getMinutes()), S: pad(d.getSeconds()) };
        return datetimeTemplate.replace(/%([ymdHMS])%/g, (_, k) => parts[k]);
    }

    function fileName(entry, isStory) {
        if (entry.name) return entry.name;
        const values = {
            id: entry.user,
            datetime: entry.date ? formatDate(entry.date) : 'sin-fecha',
            medianame: baseName(entry.url).replace(/\.[^.]+$/, ''),
            postId: entry.postId || '',
            mediaIndex: entry.index
        };
        return (isStory ? storyFilenameTemplate : postFilenameTemplate)
            .replace(/%(id|datetime|medianame|postId|mediaIndex)%/g, (_, k) => values[k])
            .replace(/[\\/:*?"<>|]/g, '_');
    }

    async function fetchBlob(url) {
        const get = async options => {
            const resp = await fetch(url, { mode: 'cors', credentials: 'omit', ...options });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            return resp.blob();
        };
        // los reintentos evitan una copia en caché sin permiso CORS y los cortes de red
        let error;
        for (const [cacheMode, wait] of [['default', 0], ['reload', 300], ['no-store', 1200]]) {
            if (wait) await sleep(wait);
            try {
                return await get({ cache: cacheMode });
            } catch (e) {
                error = e;
            }
        }
        throw error;
    }

    const sleep = ms => new Promise(done => setTimeout(done, ms));

    async function fetchFile(entry, isStory) {
        if (!entry.url) throw new Error('Instagram no devolvió el enlace del archivo.');
        const blob = await fetchBlob(entry.url);
        let ext = /^(image|video)\//.test(blob.type) ? blob.type.split('/')[1].split(';')[0] : baseName(entry.url).split('.').pop();
        if (replaceJpegWithJpg) ext = ext.replace('jpeg', 'jpg');
        return new File([blob], fileName(entry, isStory) + '.' + ext, { type: blob.type });
    }

    function saveFile(file) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }

    async function saveOneByOne(files) {
        for (let i = 0; i < files.length; i++) {
            if (i) await sleep(delayBetweenDownloads);
            saveFile(files[i]);
        }
    }

    // iPhone y iPad: el menú de compartir guarda todos juntos en Fotos o Archivos.
    // Safari exige un toque reciente, así que puede hacer falta un segundo botón.
    async function saveOnIOS(files) {
        const active = navigator.userActivation?.isActive;
        const canShare = navigator.canShare?.({ files });
        if (active && !canShare) return saveOneByOne(files);
        const share = async () => {
            if (!canShare) return false;
            try {
                await navigator.share({ files });
                return true;
            } catch (e) {
                if (e.name === 'AbortError') return true; // lo cerró la persona
                console.error('[IG Download]', e);
                return false;
            }
        };
        if (active && await share()) return;
        const panel = showPanel(`Guardar ${files.length} archivos`, async () => {
            const ok = await share();
            panel.remove();
            if (!ok) await saveOneByOne(files);
        });
    }

    function showPanel(label, onAccept) {
        document.getElementById('igdlp-panel')?.remove();
        const panel = document.createElement('div');
        panel.id = 'igdlp-panel';
        panel.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(90px + env(safe-area-inset-bottom));z-index:2147483647;display:flex;gap:8px;padding:12px;border-radius:14px;background:#262626;box-shadow:0 4px 24px rgba(0,0,0,.5);';
        // con la página en blanco, Safari achica todo: se agranda para compensarlo
        panel.style.zoom = Math.max(1, innerWidth / screen.width);
        const add = (text, style, action) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            b.style.cssText = 'min-height:44px;padding:0 14px;border:0;border-radius:10px;color:#fff;font:600 15px system-ui,sans-serif;' + style;
            b.addEventListener('click', e => {
                e.stopPropagation();
                action();
            });
            panel.append(b);
        };
        add(label, 'flex:1;background:#0095f6;', onAccept);
        add('Cancelar', 'background:#444;', () => panel.remove());
        document.body.append(panel);
        return panel;
    }

    async function run(btn) {
        if (btn.dataset.busy) return;
        const action = btn.dataset.action;
        const isStory = pageKind() === 'story';
        btn.dataset.busy = '1';
        btn.style.opacity = '0.4';
        // Safari bloquea las pestañas abiertas después de una espera, por eso se abre ya
        const tab = action === 'newtab' ? window.open('', '_blank') : null;
        try {
            const entries = await resolve(btn, action === 'all');
            if (action === 'newtab') {
                if (!entries[0].url) throw new Error('Instagram no devolvió el enlace del archivo.');
                if (!tab) throw new Error('Safari bloqueó la pestaña nueva.');
                tab.opener = null;
                tab.location.href = entries[0].url;
                return;
            }
            // primero se bajan todos y después se guardan: en Safari, guardar un archivo
            // puede cortar la bajada del siguiente
            const files = [];
            let error = null;
            for (const [i, entry] of entries.entries()) {
                if (entries.length > 1) toast(`Preparando ${i + 1} de ${entries.length}…`, '#262626');
                try {
                    files.push(await fetchFile(entry, isStory));
                } catch (e) {
                    if (entries.length === 1) throw e;
                    error = e;
                    console.error('[IG Download]', e);
                }
            }
            document.getElementById('igdlp-toast')?.remove();
            if (error) toast(`Fallaron ${entries.length - files.length} de ${entries.length} archivos (v${VERSION}: ${error.message}).`);
            if (IS_IOS && files.length > 1) await saveOnIOS(files);
            else await saveOneByOne(files);
            if (error) cache.clear();
        } catch (e) {
            tab?.close();
            cache.clear(); // el próximo intento pide enlaces nuevos
            console.error('[IG Download]', e);
            toast(e.message);
        } finally {
            delete btn.dataset.busy;
            btn.style.opacity = '';
        }
    }

    function toast(text, background = '#c62828') {
        document.getElementById('igdlp-toast')?.remove();
        const el = document.createElement('div');
        el.id = 'igdlp-toast';
        el.textContent = text;
        el.style.cssText = `position:fixed;bottom:calc(${IS_IOS ? 160 : 24}px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:2147483647;max-width:80vw;padding:10px 16px;border-radius:8px;background:${background};color:#fff;font:14px system-ui,sans-serif;`;
        document.body.append(el);
        setTimeout(() => el.remove(), 12000);
    }

    // =================
    // =    Botones    =
    // =================
    function createBar(color, floating) {
        const bar = document.createElement('span');
        bar.className = 'igdlp-bar' + (floating ? ' igdlp-floating' : '');
        bar.style.cssText = `display:inline-flex;align-items:center;gap:14px;z-index:999;color:${color};` + (floating
            ? 'position:fixed;top:16px;right:72px;z-index:99999;padding:9px 14px;border-radius:999px;background:rgba(0,0,0,.6);'
            : 'margin:0 0 0 14px;align-self:center;');
        // que un clic entre los íconos no active "Guardar"
        bar.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
        });
        for (const [action, [viewBox, path, title]] of Object.entries(ICONS)) {
            const btn = document.createElement('a');
            btn.dataset.action = action;
            btn.title = title;
            btn.setAttribute('role', 'button');
            btn.setAttribute('aria-label', title);
            btn.style.cssText = 'cursor:pointer;display:inline-flex;color:inherit;';
            btn.innerHTML = `<svg viewBox="${viewBox}" width="22" height="22" fill="currentColor"><path d="${path}"/></svg>`;
            btn.addEventListener('click', () => (action === 'mentions' ? showMentions(btn) : run(btn)));
            if (prefetchOnHover && matchMedia('(hover: hover)').matches && action !== 'all' && action !== 'mentions') {
                let timer;
                btn.addEventListener('mouseenter', () => {
                    timer = setTimeout(() => {
                        // también deja el enlace listo para copiarlo con clic derecho
                        resolve(btn, false).then(([entry]) => { if (entry.url) btn.href = entry.url; }).catch(() => { });
                    }, 200);
                });
                btn.addEventListener('mouseleave', () => clearTimeout(timer));
            }
            bar.append(btn);
        }
        return bar;
    }

    const SAVE_IN_ARTICLE = 'article *:not(li)>*>*>*>div:not([class])>div[role="button"]:not([style]):not([tabindex="-1"])';
    const SAVE_ICON = 'polygon[points="20 21 12 13.44 4 21 4 3 20 3 20 21"], path[d="M20 22a.999.999 0 0 1-.687-.273L12 14.815l-7.313 6.912A1 1 0 0 1 3 21V3a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1Z"]';

    // pone la barra en la fila de me gusta, comentar y compartir
    function placeInActions(root, color) {
        const middle = r => r.top + r.height / 2;
        const icons = [...root.querySelectorAll('svg')]
            .filter(el => !el.closest('header, li, .igdlp-bar') && shown(el))
            .map(el => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.width >= 18 && r.width <= 32 && r.height >= 18 && r.height <= 32);
        const rowOf = icon => icons.filter(o => Math.abs(middle(o.r) - middle(icon.r)) < 8).sort((a, b) => a.r.left - b.r.left);
        const save = icons.find(({ el }) => el.querySelector(SAVE_ICON));
        // sin el ícono Guardar, sirve la última fila con tres íconos o más
        const row = save ? rowOf(save) : icons.map(rowOf).filter(list => list.length >= 3).pop() || [];
        if (row.length >= 3) {
            const share = row[row.length - 2].el;
            let item = share;
            while (item.parentElement !== root && !row.some(o => o.el !== share && item.parentElement.contains(o.el))) item = item.parentElement;
            item.after(createBar(color));
            return true;
        }
        const spot = save?.el.closest('[role="button"]')
            || [...root.querySelectorAll(SAVE_IN_ARTICLE)].filter(el => !el.closest('header, li') && el.querySelector('svg') && !el.querySelector('img, canvas')).pop();
        spot?.append(createBar(color));
        return Boolean(spot);
    }

    function up(node, levels) {
        while (node && levels--) node = node.parentElement;
        return node;
    }

    // En historias la barra va suelta en la página, siempre debajo de los controles y a la
    // derecha. Se mide desde el control del extremo, que no cambia de lugar entre historias
    let storySpot = null;
    function measureStorySpot() {
        const card = storyCard();
        const time = card && [...card.querySelectorAll('time')].find(shown);
        if (!time) return null;
        const t = time.getBoundingClientRect();
        const middle = r => r.top + r.height / 2;
        const last = [...card.querySelectorAll('svg')].filter(shown).map(el => el.getBoundingClientRect())
            .filter(b => b.left >= t.right && Math.abs(middle(b) - middle(t)) < 24)
            .sort((a, b) => b.right - a.right)[0];
        return last ? { top: Math.round(middle(last) + 27), right: Math.round(innerWidth - last.right) } : null;
    }

    function placeStoryBar() {
        let bar = document.querySelector('.igdlp-floating');
        const isNew = !bar;
        if (isNew) {
            bar = createBar('white', true);
            document.body.append(bar);
        }
        const spot = measureStorySpot();
        // mientras Instagram anima el cambio de historia, la barra se queda donde estaba:
        // solo se mueve si dos medidas seguidas coinciden
        if (!spot) return;
        const same = (a, b) => a && Math.abs(a.top - b.top) <= 1 && Math.abs(a.right - b.right) <= 1;
        const placed = isNew ? null : { top: parseFloat(bar.style.top), right: parseFloat(bar.style.right) };
        if (same(placed, spot)) {
            storySpot = null;
        } else if (isNew || same(storySpot, spot)) {
            bar.style.top = spot.top + 'px';
            bar.style.right = spot.right + 'px';
            storySpot = null;
        } else {
            storySpot = spot;
            schedule();
        }
    }

    // las versiones hasta la 1.0.6 usan la clase igdl-bar: se ocultan para que no se mezclen
    const oldBars = document.createElement('style');
    oldBars.textContent = '.igdl-bar { display: none !important; }';
    document.head.append(oldBars);
    let warned = false;
    function warnOldVersion() {
        if (warned || !document.querySelector('.igdl-bar')) return;
        warned = true;
        toast('Hay una versión anterior de este script activa. Desactivala en Tampermonkey.');
    }

    let lastPath = location.pathname;
    let pathSince = Date.now();

    function scan() {
        if (lastPath !== location.pathname) {
            // entre historias la barra se conserva, para que no parpadee
            const keep = lastPath.startsWith('/stories/') && location.pathname.startsWith('/stories/');
            lastPath = location.pathname;
            pathSince = Date.now();
            document.querySelectorAll('.igdlp-bar').forEach(b => { if (!keep || !b.classList.contains('igdlp-floating')) b.remove(); });
            // reubica la barra cuando termina la animación entre historias
            for (const ms of [700, 1500]) setTimeout(schedule, ms);
        }
        warnOldVersion();
        const kind = pageKind();
        const rgb = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255];
        const transparent = rgb.length === 4 && Number(rgb[3]) === 0;
        const color = !transparent && rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 <= 150 ? 'white' : 'black';

        for (const article of kind === 'story' ? [] : document.querySelectorAll('article')) {
            if (article.querySelector('.igdlp-bar')) continue;
            placeInActions(article, color);
        }

        if (kind === 'story') {
            placeStoryBar();
        } else if (kind !== 'feed') {
            const scope = kind === 'post' ? (document.querySelector('[role="dialog"] article') || document) : document;
            const findInline = () => [...scope.querySelectorAll('.igdlp-bar:not(.igdlp-floating)')]
                .find(b => shown(b) && !(kind === 'profile' && b.closest('article')));
            if (!findInline() && scope === document) {
                if (kind === 'profile') {
                    const anchor = up(document.querySelector('header section svg circle'), 3);
                    if (anchor && !anchor.querySelector('.igdlp-bar')) anchor.append(createBar(color));
                } else if (!location.pathname.startsWith('/reels/')) {
                    const main = document.querySelector('main');
                    if (main && !main.querySelector('.igdlp-bar')) placeInActions(main, color);
                }
            }
            // si Instagram cambió el diseño, o en el visor de Reels, botones flotantes
            const inline = findInline();
            const floating = document.querySelector('.igdlp-floating');
            if (inline) {
                floating?.remove();
            } else if (!floating) {
                const wait = location.pathname.startsWith('/reels/') ? 0 : 2500 - (Date.now() - pathSince);
                if (wait <= 0) document.body.append(createBar('white', true));
                else setTimeout(schedule, wait);
            }
        }

        for (const bar of document.querySelectorAll('.igdlp-bar')) {
            const article = bar.closest('article');
            const root = article || (kind === 'post' ? bar.closest('main') || document.querySelector('main') : null);
            const many = (kind === 'story' && !article) || Boolean(root?.querySelector('li[style*="translateX"], div._acnb + div._acnb'));
            const btn = bar.querySelector('[data-action="all"]');
            const display = many ? 'inline-flex' : 'none';
            if (btn.style.display !== display) btn.style.display = display;
            const at = bar.querySelector('[data-action="mentions"]');
            const atDisplay = kind === 'story' && !article ? 'inline-flex' : 'none';
            if (at.style.display !== atDisplay) at.style.display = atDisplay;
        }
    }

    // revisa solo cuando la página cambia, como mucho cada 400 ms
    let pending = null;
    function schedule(ms = 400) {
        if (pending) return;
        pending = setTimeout(() => {
            pending = null;
            try {
                scan();
            } catch (e) {
                console.error('[IG Download]', e);
            }
        }, ms);
    }

    // =================
    // =    Atajos     =
    // =================
    // Option+K descargar, Option+I abrir, Option+Shift+K descargar todo, Option+J/L carrusel
    document.addEventListener('keydown', e => {
        if (!e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
        const open = document.querySelector('[role="dialog"] article');
        const root = pageKind() === 'story' ? document : open || biggest(document.querySelectorAll('article')) || document;
        const press = action => {
            const btn = (root.querySelector('.igdlp-bar') || document.querySelector('.igdlp-bar'))?.querySelector(`[data-action="${action}"]`);
            if (btn) {
                e.preventDefault();
                run(btn);
            }
        };
        if (e.code === 'KeyK') press(e.shiftKey ? 'all' : 'download');
        else if (e.code === 'KeyI') press('newtab');
        else if (e.code === 'KeyL') root.querySelector('._9zm2, button[aria-label="Next"], button[aria-label="Siguiente"]')?.click();
        else if (e.code === 'KeyJ') root.querySelector('._9zm0, button[aria-label="Go back"], button[aria-label="Volver"]')?.click();
    });

    new MutationObserver(() => schedule()).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('popstate', () => schedule());
    window.addEventListener('resize', () => schedule());
    schedule(0);
})();
