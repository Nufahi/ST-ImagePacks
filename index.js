/*
 * Image Packs for SillyTavern
 * ---------------------------------------------------------------------------
 * Reusable image libraries ("packs") that can be pushed into ANY image file
 * input on the page — the native Gallery, Avatar Gallery, notsosillynotsoimages
 * reference slots, persona/character avatar uploads, backgrounds, and so on.
 *
 * How it works
 *   1. You load files (or a whole folder) into a pack once. Images live in
 *      IndexedDB as Blobs, so settings.json never gets bloated.
 *   2. The extension watches the DOM for <input type="file"> elements that
 *      accept images and attaches a small badge to the thing you'd click to
 *      change that picture — the thumbnail, the avatar, the upload button.
 *      Fields that only *might* be images, and containers that aren't really
 *      clickable, are left alone: a badge in a random corner is worse than no
 *      badge at all.
 *   3. Clicking that button opens the picker. Selected images are converted
 *      back into File objects, stuffed into the input via DataTransfer and a
 *      synthetic `change`/`input` event is dispatched — exactly as if you had
 *      picked them through the OS file dialog. No other extension needs to be
 *      patched or even know we exist.
 *
 * Local by default. Optional backups go to the current SillyTavern account.
 */

(function () {
    'use strict';

    const MODULE_NAME = 'ST-ImagePacks';
    const EXT_PATH = `scripts/extensions/third-party/${MODULE_NAME}`;
    const SETTINGS_KEY = 'imagePacks';
    const LOG = `[${MODULE_NAME}]`;

    /* ============================================================
     * I18N — same lightweight layer used across my other extensions.
     * Strings live in i18n/<lang>.json; language follows ST's UI locale.
     * ============================================================ */
    const I18N_FALLBACK = 'en';
    const I18N_SUPPORTED = ['en', 'ru'];
    let I18N_LANG = I18N_FALLBACK;
    let I18N_STRINGS = {};
    let I18N_FALLBACK_STRINGS = {};

    function i18nDetectLang() {
        const candidates = [];
        try {
            const c = ctx();
            if (c) {
                if (typeof c.getCurrentLocale === 'function') candidates.push(c.getCurrentLocale());
                candidates.push(c?.powerUserSettings?.locale);
                candidates.push(c?.accountStorage?.getItem?.('language'));
            }
        } catch (e) { /* ignore */ }
        try { candidates.push(localStorage.getItem('language')); } catch (e) { /* ignore */ }
        try { candidates.push(navigator.language || navigator.userLanguage); } catch (e) { /* ignore */ }

        for (const raw of candidates) {
            if (typeof raw !== 'string' || !raw) continue;
            const lang = raw.toLowerCase().split(/[-_]/)[0];
            if (I18N_SUPPORTED.includes(lang)) return lang;
        }
        return I18N_FALLBACK;
    }

    async function i18nLoad() {
        I18N_LANG = i18nDetectLang();
        try {
            const res = await fetch(`/${EXT_PATH}/i18n/${I18N_FALLBACK}.json`);
            if (res.ok) I18N_FALLBACK_STRINGS = await res.json();
        } catch (e) {
            console.warn(`${LOG} i18n: failed to load fallback`, e);
        }
        if (I18N_LANG === I18N_FALLBACK) {
            I18N_STRINGS = I18N_FALLBACK_STRINGS;
            return;
        }
        try {
            const res = await fetch(`/${EXT_PATH}/i18n/${I18N_LANG}.json`);
            if (res.ok) {
                I18N_STRINGS = await res.json();
            } else {
                I18N_STRINGS = I18N_FALLBACK_STRINGS;
                I18N_LANG = I18N_FALLBACK;
            }
        } catch (e) {
            console.warn(`${LOG} i18n: failed to load ${I18N_LANG}`, e);
            I18N_STRINGS = I18N_FALLBACK_STRINGS;
            I18N_LANG = I18N_FALLBACK;
        }
    }

    /** Translate a key with {{var}} substitution. Falls back to EN, then key. */
    function t(key, params) {
        let str = I18N_STRINGS[key];
        if (str === undefined) str = I18N_FALLBACK_STRINGS[key];
        if (str === undefined) return key;
        if (!params) return str;
        return str.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in params ? String(params[k]) : m));
    }

    /** Locale-aware "N image(s)". */
    function tImages(n) {
        if (I18N_LANG === 'ru') {
            const m10 = n % 10, m100 = n % 100;
            if (m10 === 1 && m100 !== 11) return t('count.images.one', { count: n });
            if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return t('count.images.few', { count: n });
            return t('count.images.many', { count: n });
        }
        return t(n === 1 ? 'count.images.one' : 'count.images.many', { count: n });
    }

    /* ============================================================
     * Brand mark (inline SVG)
     *
     * Font Awesome is deliberately not used for the extension's own face: the
     * glyph set differs between the icon packs ST themes ship with, and the
     * drawer header ends up wearing a different picture than the buttons. The
     * mark is a solid silhouette painted with `currentColor`, so it inherits
     * the theme's text colour instead of fighting it, and cut-outs are holes
     * in the same path resolved by `fill-rule="evenodd"`.
     * ============================================================ */
    const SVG_NS = 'http://www.w3.org/2000/svg';

    /** Two stacked photos — the Image Packs mark. */
    const MARK_PATHS = [
        // Sheet peeking out behind: an L of the top and right edges only, so it
        // reads as a second photo in the stack. Outer radius = inner radius +
        // sheet thickness (1.2 + 1.7), both arcs sharing a centre at
        // (19.2, 5.1), which is what keeps the corner an even thickness.
        'M8 2.2 H19.2 A2.9 2.9 0 0 1 22.1 5.1 V16.2 H20.4 V5.1'
        + ' A1.2 1.2 0 0 0 19.2 3.9 H8 Z',
        // Front photo, with the sun and the mountains punched out.
        'M5.2 4.2 H17.2 A2.2 2.2 0 0 1 19.4 6.4 V19 A2.2 2.2 0 0 1 17.2 21.2'
        + ' H5.2 A2.2 2.2 0 0 1 3 19 V6.4 A2.2 2.2 0 0 1 5.2 4.2 Z'
        + ' M12 8.8 A1.4 1.4 0 1 0 14.8 8.8 A1.4 1.4 0 1 0 12 8.8 Z'
        + ' M5.4 19.2 L9.8 12.6 L12.4 16.5 L13.9 14.4 L17.4 19.2 Z',
    ];

    /**
     * @param {string} [className]
     * @returns {SVGSVGElement} the Image Packs mark.
     */
    function packIcon(className = 'ipk-icon') {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'currentColor');
        svg.setAttribute('fill-rule', 'evenodd');
        svg.setAttribute('clip-rule', 'evenodd');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        if (className) svg.setAttribute('class', className);
        for (const d of MARK_PATHS) {
            const path = document.createElementNS(SVG_NS, 'path');
            path.setAttribute('d', d);
            svg.appendChild(path);
        }
        return svg;
    }

    /** Fill every `[data-ipk-icon]` placeholder in a subtree — used by markup
     *  built from a template string, which cannot carry a live node. */
    function paintIcons(root) {
        for (const slot of root.querySelectorAll('[data-ipk-icon]')) {
            slot.replaceChildren(packIcon());
        }
    }

    /* ============================================================
     * ST context / settings
     * ============================================================ */
    function ctx() {
        try { return window.SillyTavern?.getContext?.() ?? null; } catch (e) { return null; }
    }

    const DEFAULTS = {
        enabled: true,
        showButtons: true,     // attach 📚 next to file inputs
        // How the hook buttons become visible:
        //   'auto'   — hover on desktop, reveal-mode on touch (default)
        //   'always' — always visible everywhere
        //   'tap'    — reveal-mode everywhere, even with a mouse
        revealMode: 'auto',
        fabPos: null,          // { x, y } of the floating reveal button
        maxSide: 1536,         // downscale longest side on import (0 = keep original)
        jpegQuality: 0.9,
        lastPackId: '',
        rememberLastPack: true,
        serverBackup: false,
    };

    function settings() {
        const c = ctx();
        const root = c?.extensionSettings ?? window.extension_settings;
        if (!root) return { ...DEFAULTS };
        if (!root[SETTINGS_KEY]) root[SETTINGS_KEY] = {};
        const s = root[SETTINGS_KEY];
        for (const [k, v] of Object.entries(DEFAULTS)) {
            if (s[k] === undefined) s[k] = v;
        }
        return s;
    }

    function saveSettings() {
        try { ctx()?.saveSettingsDebounced?.(); } catch (e) { /* ignore */ }
    }

    /* ============================================================
     * IndexedDB
     *   packs  : { id, name, created, updated, order }
     *   images : { id, packId, name, type, size, w, h, added, blob }
     * Blobs are stored directly — far cheaper than base64 and they convert
     * back into File objects for free.
     * ============================================================ */
    const DB_NAME = 'st_image_packs_db';
    const DB_VERSION = 1;
    const STORE_PACKS = 'packs';
    const STORE_IMAGES = 'images';
    let _dbPromise = null;

    function db() {
        if (_dbPromise) return _dbPromise;
        _dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains(STORE_PACKS)) {
                    d.createObjectStore(STORE_PACKS, { keyPath: 'id' });
                }
                if (!d.objectStoreNames.contains(STORE_IMAGES)) {
                    const os = d.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
                    os.createIndex('packId', 'packId', { unique: false });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        return _dbPromise;
    }

    function tx(store, mode) {
        return db().then((d) => d.transaction(store, mode).objectStore(store));
    }

    function reqPromise(request) {
        return new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async function dbGetAllPacks() {
        const os = await tx(STORE_PACKS, 'readonly');
        const all = await reqPromise(os.getAll()) || [];
        return all.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.created ?? 0) - (b.created ?? 0));
    }

    async function dbGetPack(id) {
        const os = await tx(STORE_PACKS, 'readonly');
        return (await reqPromise(os.get(id))) || null;
    }

    async function dbPutPack(pack) {
        const os = await tx(STORE_PACKS, 'readwrite');
        os.transaction.oncomplete = scheduleBackup;
        await reqPromise(os.put(pack));
        return pack;
    }

    async function dbDeletePack(id) {
        const imgs = await dbGetImages(id);
        const d = await db();
        await new Promise((resolve, reject) => {
            const t2 = d.transaction([STORE_PACKS, STORE_IMAGES], 'readwrite');
            t2.objectStore(STORE_PACKS).delete(id);
            const io = t2.objectStore(STORE_IMAGES);
            for (const im of imgs) io.delete(im.id);
            t2.oncomplete = () => resolve();
            t2.onerror = () => reject(t2.error);
        });
        scheduleBackup();
    }

    async function dbGetImages(packId) {
        const os = await tx(STORE_IMAGES, 'readonly');
        const idx = os.index('packId');
        const all = await reqPromise(idx.getAll(packId)) || [];
        return all.sort((a, b) => (a.added ?? 0) - (b.added ?? 0));
    }

    async function dbGetImage(id) {
        const os = await tx(STORE_IMAGES, 'readonly');
        return (await reqPromise(os.get(id))) || null;
    }

    async function dbPutImages(records) {
        const d = await db();
        await new Promise((resolve, reject) => {
            const t2 = d.transaction(STORE_IMAGES, 'readwrite');
            const os = t2.objectStore(STORE_IMAGES);
            for (const r of records) os.put(r);
            t2.oncomplete = () => resolve();
            t2.onerror = () => reject(t2.error);
        });
        scheduleBackup();
    }

    // IPK1: magic, little-endian JSON byte length, UTF-8 metadata, then raw blobs.
    // Keep the images out of JSON so large libraries don't need base64 copies.
    async function createBackup() {
        const d = await db();
        const snapshot = d.transaction([STORE_PACKS, STORE_IMAGES], 'readonly');
        const [packs, records] = await Promise.all([
            reqPromise(snapshot.objectStore(STORE_PACKS).getAll()),
            reqPromise(snapshot.objectStore(STORE_IMAGES).getAll()),
        ]);
        if (!packs.length) return null;
        const images = records.map(({ blob, ...meta }) => ({ ...meta, size: blob.size }));
        const metadata = new TextEncoder().encode(JSON.stringify({ packs, images }));
        const length = new DataView(new ArrayBuffer(4));
        length.setUint32(0, metadata.length, true);
        return new Blob(['IPK1', length, metadata, ...records.map(r => r.blob)], { type: 'application/octet-stream' });
    }

    async function downloadBackup() {
        const archive = await createBackup();
        if (!archive) return toast(t('backup.empty'), 'warning');
        const link = document.createElement('a');
        link.download = `ImagePacks-${new Date().toISOString().replace(/[:.]/g, '-')}.ipk`;
        link.href = URL.createObjectURL(archive);
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }

    async function readBackup(file, preserveIds = false) {
        const header = new DataView(await file.slice(0, 8).arrayBuffer());
        if (header.getUint32(0) !== 0x49504b31) throw new Error('Invalid IPK header');
        let offset = 8 + header.getUint32(4, true);
        if (offset > file.size) throw new Error('Missing metadata');
        const { packs, images } = JSON.parse(await file.slice(8, offset).text());
        if (!Array.isArray(packs) || !packs.length || !Array.isArray(images)) throw new Error('Invalid library');
        const ids = new Map();
        const restoredPacks = packs.map(({ id, name, created, updated, order }) => {
            if (typeof id !== 'string' || ids.has(id) || typeof name !== 'string' ||
                ![created, updated, order].every(Number.isFinite)) throw new Error('Invalid pack');
            ids.set(id, preserveIds ? id : uid('pack'));
            return { id: ids.get(id), name, created, updated, order };
        });
        const records = images.map(({ id, packId, name, type, size, w, h, added }) => {
            if (preserveIds && typeof id !== 'string') throw new Error('Invalid image ID');
            if (!ids.has(packId) || typeof name !== 'string' || typeof type !== 'string' ||
                !/^image\/[\w.+-]+$/i.test(type) || ![w, h, added].every(Number.isFinite) ||
                !Number.isSafeInteger(size) || size < 0 || offset + size > file.size) throw new Error('Invalid image');
            const blob = file.slice(offset, offset + size, type);
            offset += size;
            return { id: preserveIds ? id : uid('img'), packId: ids.get(packId), name, type, size, w, h, added, blob };
        });
        if (offset !== file.size) throw new Error('Invalid archive size');
        return { packs: restoredPacks, records };
    }

    async function restoreBackup(file) {
        const { packs, records } = await readBackup(file);
        const counts = { packs: packs.length, images: records.length };
        if (!await confirmDialog(t('backup.confirm', counts))) return;
        await insertBackup(packs, records);
        scheduleBackup();
        toast(t('backup.done', counts), 'success');
    }

    async function insertBackup(packs, records) {
        const d = await db();
        // Commit both stores together, including on quota or ID collision errors.
        await new Promise((resolve, reject) => {
            const transaction = d.transaction([STORE_PACKS, STORE_IMAGES], 'readwrite');
            transaction.oncomplete = () => resolve();
            transaction.onabort = () => reject(transaction.error);
            try {
                const ps = transaction.objectStore(STORE_PACKS);
                const imgs = transaction.objectStore(STORE_IMAGES);
                for (const pack of packs) ps.add(pack);
                for (const record of records) imgs.add(record);
            } catch (error) {
                transaction.abort();
                reject(error);
            }
        });
    }

    const serverName = 'ST-ImagePacks.ipk';
    const serverPath = `/user/files/${serverName}`;
    const versionKey = 'ipk.serverETag';
    const dirtyKey = 'ipk.pendingBackup';
    let serverVersion;
    let backupTimer;
    let backupQueue = Promise.resolve();
    let backupStatus = 'server.off';

    function showBackupStatus(key) {
        backupStatus = key;
        const label = document.getElementById('ipk_server_status');
        if (label) label.textContent = t(key);
    }

    async function remoteVersion() {
        const res = await fetch(serverPath, { method: 'HEAD', cache: 'no-store', redirect: 'error' });
        if (res.status === 404) return null;
        const tag = res.headers.get('etag');
        if (!res.ok || !tag) throw new Error('Cannot verify server backup');
        return tag;
    }

    function rememberVersion(tag, revision) {
        localStorage.setItem(versionKey, tag);
        serverVersion = tag;
        if (revision !== localStorage.getItem(dirtyKey)) return;
        localStorage.removeItem(dirtyKey);
        showBackupStatus('server.saved');
    }

    async function syncBackup(allowReplace) {
        if (!settings().serverBackup) return showBackupStatus('server.off');
        showBackupStatus('server.busy');
        const tag = await remoteVersion();
        const revision = localStorage.getItem(dirtyKey);
        if (!(await dbGetAllPacks()).length) {
            if (!tag) return showBackupStatus('server.empty');
            const res = await fetch(serverPath, { cache: 'no-store', redirect: 'error' });
            if (!res.ok || res.headers.get('etag') !== tag) throw new Error('Backup changed');
            const { packs, records } = await readBackup(await res.blob(), true);
            if (!settings().serverBackup) return;
            await insertBackup(packs, records);
            rememberVersion(tag, revision);
            toast(t('backup.done', { packs: packs.length, images: records.length }), 'success');
            return;
        }

        // A different browser or tab may have updated the server copy.
        if (tag && tag !== (serverVersion ?? localStorage.getItem(versionKey))) {
            if (!allowReplace || !window.confirm(t('server.replace'))) {
                showBackupStatus('server.conflict');
                toast(t('server.conflict'), 'warning');
                return;
            }
        } else if (tag && !revision && !allowReplace) {
            serverVersion = tag;
            return showBackupStatus('server.saved');
        }
        const archive = await createBackup();
        if (!archive) return;
        await readBackup(archive, true);
        const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(archive);
        });
        if (!settings().serverBackup) return;
        if (await remoteVersion() !== tag) throw new Error('Backup changed');
        const res = await fetch('/api/files/upload', {
            method: 'POST', headers: ctx().getRequestHeaders(), redirect: 'error',
            body: JSON.stringify({ name: serverName, data }),
        });
        if (!res.ok || !(await res.json()).path) throw new Error('Backup upload failed');
        const saved = await remoteVersion();
        if (!saved) throw new Error('Missing backup after upload');
        rememberVersion(saved, revision);
    }

    function queueBackup(allowReplace = false) {
        clearTimeout(backupTimer);
        backupQueue = backupQueue.then(() => syncBackup(allowReplace)).catch(error => {
            console.error(`${LOG} server backup failed`, error);
            showBackupStatus('server.error');
            toast(t('server.error'), 'error');
        });
        return backupQueue;
    }

    function scheduleBackup() {
        localStorage.setItem(dirtyKey, uid('change'));
        if (!settings().serverBackup) return;
        clearTimeout(backupTimer);
        showBackupStatus('server.busy');
        backupTimer = setTimeout(() => queueBackup(), 1000);
    }

    async function dbDeleteImages(ids) {
        const d = await db();
        await new Promise((resolve, reject) => {
            const t2 = d.transaction(STORE_IMAGES, 'readwrite');
            const os = t2.objectStore(STORE_IMAGES);
            for (const id of ids) os.delete(id);
            t2.oncomplete = () => resolve();
            t2.onerror = () => reject(t2.error);
        });
        scheduleBackup();
    }

    /* ============================================================
     * Helpers
     * ============================================================ */
    const uid = (p) => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        }[c]));
    }

    function humanSize(bytes) {
        const b = Number(bytes) || 0;
        if (b < 1024) return `${b} B`;
        if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
        return `${(b / 1024 / 1024).toFixed(1)} MB`;
    }

    function toast(msg, type) {
        try {
            const fn = window.toastr?.[type || 'info'];
            if (fn) { fn(msg, t('app')); return; }
        } catch (e) { /* ignore */ }
        console.log(`${LOG} ${msg}`);
    }

    function loadImageEl(src) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('decode failed'));
            img.src = src;
        });
    }

    /** Downscale a File to `maxSide` if needed. Keeps transparency for PNG/WebP,
     *  re-encodes photos as JPEG. Returns { blob, type, w, h }. GIFs are never
     *  touched (canvas would kill the animation). */
    async function processFile(file, maxSide, quality) {
        const type = file.type || 'image/png';
        const url = URL.createObjectURL(file);
        try {
            const img = await loadImageEl(url);
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            const longest = Math.max(w, h);
            if (!maxSide || longest <= maxSide || type === 'image/gif' || type === 'image/svg+xml') {
                return { blob: file, type, w, h };
            }
            const scale = maxSide / longest;
            const nw = Math.max(1, Math.round(w * scale));
            const nh = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = nw;
            canvas.height = nh;
            const g = canvas.getContext('2d');
            g.drawImage(img, 0, 0, nw, nh);
            // Preserve alpha where the source could have it.
            const outType = (type === 'image/png' || type === 'image/webp') ? type : 'image/jpeg';
            const blob = await new Promise((res) => canvas.toBlob(res, outType, quality));
            if (!blob) return { blob: file, type, w, h };
            return { blob, type: outType, w: nw, h: nh };
        } catch (e) {
            // Not decodable as an image by the browser — store as-is.
            return { blob: file, type, w: 0, h: 0 };
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    /** One worker per import, with a main-thread fallback for older webviews. */
    function importProcessor() {
        let worker = null;
        try {
            if (window.Worker && window.OffscreenCanvas && window.createImageBitmap) {
                worker = new Worker(`/${EXT_PATH}/import-worker.js`);
            }
        } catch (e) { /* CSP or unsupported worker: use the fallback below. */ }
        return {
            async process(file, maxSide, quality) {
                if (worker) {
                    try {
                        const result = await new Promise((resolve, reject) => {
                            worker.onmessage = (event) => resolve(event.data);
                            worker.onerror = (event) => {
                                event.preventDefault();
                                reject(new Error('Image worker unavailable'));
                            };
                            worker.postMessage({ file, maxSide, quality });
                        });
                        if (result) return result;
                    } catch (e) {
                        worker.terminate();
                        worker = null;
                    }
                }
                return processFile(file, maxSide, quality);
            },
            close() { worker?.terminate(); worker = null; },
        };
    }

    /** Blob -> File with a sane name/extension so receivers see a normal upload. */
    function blobToFile(record) {
        const type = record.type || record.blob?.type || 'image/png';
        let name = record.name || 'image';
        if (!/\.[a-z0-9]{2,5}$/i.test(name)) {
            const ext = ({
                'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
                'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif',
            })[type] || 'png';
            name = `${name}.${ext}`;
        }
        try {
            return new File([record.blob], name, { type, lastModified: Date.now() });
        } catch (e) {
            // Very old webviews: File constructor missing. Fake enough of it.
            const b = record.blob;
            b.name = name;
            b.lastModified = Date.now();
            return b;
        }
    }

    /* ============================================================
     * Object URL cache — thumbnails are recreated a lot while browsing, so
     * keep one URL per image id and revoke them when the modal closes.
     * ============================================================ */
    const urlCache = new Map();

    function objectUrl(record) {
        if (urlCache.has(record.id)) return urlCache.get(record.id);
        const u = URL.createObjectURL(record.blob);
        urlCache.set(record.id, u);
        return u;
    }

    function releaseUrls() {
        for (const u of urlCache.values()) {
            try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ }
        }
        urlCache.clear();
    }

    function releaseUrl(id) {
        const url = urlCache.get(id);
        if (url) URL.revokeObjectURL(url);
        urlCache.delete(id);
    }

    // DOM work must stay on the UI thread. Give it small, cancellable idle
    // slices instead of competing with chat rendering in one long task.
    function idleTask(callback) {
        if (window.requestIdleCallback) {
            const id = window.requestIdleCallback(callback, { timeout: 500 });
            return () => window.cancelIdleCallback(id);
        }
        const id = setTimeout(callback, 16);
        return () => clearTimeout(id);
    }

    /* ============================================================
     * THE CORE TRICK — push our stored images into a real <input type="file">.
     *
     * DataTransfer lets us build a synthetic FileList. Assigning it to
     * input.files is allowed in every modern browser and is indistinguishable
     * from a user picking files, so any extension listening for `change`
     * (avatargallery, notsosillynotsoimages, ST's own gallery, ...) just works.
     *
     * `append` keeps whatever the input already held, for multi-file inputs.
     * ============================================================ */
    function pushFilesToInput(input, files, append) {
        if (!input || !files.length) return false;
        let list = files;
        if (append && input.files && input.files.length) {
            list = [...Array.from(input.files), ...files];
        }
        // A single-file input can only ever hold one file — take the first.
        if (!input.multiple && list.length > 1) list = [list[0]];

        try {
            const dt = new DataTransfer();
            for (const f of list) dt.items.add(f);
            input.files = dt.files;
        } catch (e) {
            console.error(`${LOG} DataTransfer failed`, e);
            toast(t('err.datatransfer'), 'error');
            return false;
        }

        // Fire the events a real pick would produce. jQuery-bound handlers
        // (ST uses plenty) listen on the same native events, so one dispatch
        // covers both worlds.
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }

    /* ============================================================
     * File input discovery
     * ============================================================ */
    const BTN_CLASS = 'ipk_hook_btn';
    const HOOKED_ATTR = 'data-ipk-hooked';

    /** Words that mark a field as image-ish when `accept` is missing. */
    const IMAGE_HINT_RE = /(image|img|picture|photo|avatar|portrait|sprite|thumb|thumbnail|gallery|background|\bbg\b|banner|cover|wallpaper|icon|logo|emoji|sticker|expression|reference|upload_?pic|pic\b)/i;
    /** ...and words that mark it as something else entirely. */
    const NON_IMAGE_HINT_RE = /(json|yaml|yml|csv|txt|zip|preset|lorebook|worldinfo|world_?info|world-?book|settings|theme|backup|import_?chat|chat_?import|jsonl|audio|voice|sound|video|font|\.st\b|script|regex|persona_?import)/i;

    /** Does this input want images?
     *
     *  `accept` decides when it's there. When it isn't — plenty of extensions
     *  omit it — we do NOT assume images: a bare `<input type="file">` is just
     *  as likely to be a character card, a preset or a lorebook import, and
     *  hanging our button on those is exactly the "why is this here?" bug. In
     *  that case the surrounding names have to actually say "image". */
    function isImageInput(input) {
        if (!(input instanceof HTMLInputElement)) return false;
        if (input.type !== 'file') return false;
        // Our own manager has file inputs too; badging them would be silly.
        if (input.id?.startsWith('ipk_') || input.closest('.ipk_modal, #chat')) return false;
        // A folder picker can't take a DataTransfer file list meaningfully.
        if (input.hasAttribute('webkitdirectory')) return false;

        const accept = (input.getAttribute('accept') || '').toLowerCase().trim();
        if (accept) {
            // An importer that takes .json AND .png is a character-card field,
            // not a picture slot — the PNG there is a container, and dropping a
            // pack image into it just produces a broken card.
            if (/\.(json|charx|yaml|yml|zip|jsonl)\b/.test(accept)) return false;
            if (accept.includes('image/')) return true;
            if (/\.(png|jpe?g|webp|gif|avif|bmp)\b/.test(accept)) return true;
            return false;
        }

        // No accept — judge by the words around the field.
        const text = [
            input.id, input.name, input.className,
            input.getAttribute('aria-label'), input.title,
            input.closest('label')?.textContent,
            input.parentElement?.id, input.parentElement?.className,
            input.parentElement?.parentElement?.id,
        ].filter((v) => typeof v === 'string').join(' ').slice(0, 400);

        if (NON_IMAGE_HINT_RE.test(text)) return false;
        return IMAGE_HINT_RE.test(text);
    }

    /* ------------------------------------------------------------
     * Anchor picking
     *
     * The button must land on the thing the user would click to change the
     * picture — a thumbnail, an avatar, an "upload" button — and nowhere else.
     * An anchor therefore has to be:
     *   · on screen (a hidden panel gets no button, and gets retried later),
     *   · big enough to hold a 22px badge without covering everything,
     *   · small enough to be one slot rather than a whole panel or a
     *     page-sized drop zone,
     *   · clickable in the first place (a <label>, a button, or anything the
     *     host styled with cursor:pointer).
     * If nothing in the input's immediate ancestry qualifies, we hook nothing.
     * That's deliberate: a stray badge in the corner of a random <div> is
     * worse than no badge at all.
     * ------------------------------------------------------------ */
    const ANCHOR_MIN_SIDE = 22;      // px — smaller than the badge itself
    const ANCHOR_MAX_VIEWPORT = 0.4; // share of the viewport a slot may cover
    const ANCHOR_CLIMB = 4;          // ancestors to consider above the input

    function rectOf(el) {
        try { return el.getBoundingClientRect(); } catch (e) { return null; }
    }

    /** On screen and actually painted? */
    function isVisible(el) {
        if (!(el instanceof Element) || !el.isConnected) return false;
        const r = rectOf(el);
        if (!r || r.width < 1 || r.height < 1) return false;
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
    }

    /**
     * Is there a folded-away container between the field and this candidate?
     *
     * The input itself being hidden means nothing — that's the normal shape,
     * the host opens it from script. What matters is a hidden element BETWEEN
     * the input and the candidate anchor, because that means the slot is not on
     * screen while the candidate is: they are two different things, and the
     * badge would land on whatever the candidate happens to be.
     *
     * This is exactly how the badge ended up on the wallpaper icon in the top
     * bar. ST keeps the background upload inside a drawer:
     *
     *     #logo_block.drawer          ← closed, its box IS the top bar icon
     *     ├── .drawer-toggle          ← the wallpaper button you see
     *     └── #Backgrounds  display:none
     *             └── <input type="file" accept="image/*">
     *
     * Climbing past `#Backgrounds` finds `#logo_block`, which is visible, is
     * icon-sized and reads as clickable — so it passed every test and got the
     * badge, while the actual upload slot was still folded away. Now the hidden
     * drawer content is a hard boundary, and the field is picked up by a later
     * scan once the drawer is really open.
     */
    function hiddenBetween(input, candidate) {
        let p = input.parentElement;
        while (p && p !== candidate && p !== document.body) {
            const cs = getComputedStyle(p);
            if (cs.display === 'none' || cs.visibility === 'hidden') return true;
            p = p.parentElement;
        }
        return false;
    }

    /** One upload slot, not a panel and not the page. */
    function isSaneSize(el) {
        const r = rectOf(el);
        if (!r) return false;
        if (r.width < ANCHOR_MIN_SIDE || r.height < ANCHOR_MIN_SIDE) return false;
        const viewport = (window.innerWidth || 1) * (window.innerHeight || 1);
        return (r.width * r.height) <= viewport * ANCHOR_MAX_VIEWPORT;
    }

    /** Names hosts give to the thing you click to change a picture. */
    const CLICKABLE_HINT_RE = /(\bbutton\b|_button|btn|upload|drop|avatar|thumb|preview|image|img|slot|tile|card|gallery|picture|photo)/i;

    /** Would a user read this element as "click me"? */
    function looksClickable(el) {
        if (!(el instanceof Element)) return false;
        const tag = el.tagName;
        if (tag === 'LABEL' || tag === 'BUTTON' || tag === 'A') return true;
        if (el.getAttribute('role') === 'button') return true;
        if (el.hasAttribute('onclick')) return true;
        // A slot that shows the current picture is the natural place to change it.
        if (el.querySelector(':scope > img')) return true;
        const names = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`;
        if (CLICKABLE_HINT_RE.test(names)) return true;
        try { return getComputedStyle(el).cursor === 'pointer'; } catch (e) { return false; }
    }

    /** Elements that can't hold a child badge — an <img> accepts appendChild in
     *  the DOM but never renders it. */
    const VOID_ANCHOR_RE = /^(IMG|INPUT|CANVAS|VIDEO|IFRAME|SVG|BR|HR|TEXTAREA|SELECT)$/;

    /* ST's own furniture: the handle you click to open a panel, and the panel
     * element itself. Neither is ever an upload slot — they're the lid, not the
     * box — even though a closed drawer measures exactly like a nice little
     * clickable tile, which is precisely what fooled the old code.
     *
     * Only the handle is matched by ancestry (nothing inside a toggle is a
     * slot). The wrappers are matched on the element itself, never on
     * ancestors: the genuine background and avatar slots live INSIDE
     * `.drawer-content` under `#top-settings-holder`, so excluding those by
     * ancestry would throw out every field worth hooking. */
    const CHROME_ANCESTRY = '.drawer-toggle, .drawer-icon, #leftNavDrawerIcon, #rightNavDrawerIcon';
    const CHROME_SELF = '#top-bar, #top-settings-holder, #sheld, #form_sheld, .drawer, .drawer-content';

    function isChrome(el) {
        try {
            return !!el.closest(CHROME_ANCESTRY) || el.matches(CHROME_SELF);
        } catch (e) { return false; }
    }

    function isUsableAnchor(el) {
        return el instanceof Element
            && el !== document.body
            && el !== document.documentElement
            && !VOID_ANCHOR_RE.test(el.tagName)
            && !isChrome(el)
            && isVisible(el)
            && getComputedStyle(el).pointerEvents !== 'none'
            && isSaneSize(el)
            && looksClickable(el);
    }

    /**
     * The visible element the user actually clicks, or null when the field has
     * no sensible place to put a button.
     * @returns {Element|null}
     */
    function anchorFor(input) {
        const candidates = [];

        // Some hosts put a hidden input beside a preview, a decorative icon
        // and a hover-only upload overlay (notsosilly's beta does this now).
        // Badge the preview wrapper first: the icon may ignore pointer events,
        // and nesting our button in the overlay makes it disappear on mouseout.
        const parent = input.parentElement;
        if (parent?.querySelector(':scope > img, :scope > canvas')) candidates.push(parent);

        const label = input.closest('label');
        if (label) candidates.push(label);
        if (input.id) {
            try {
                const forLabel = document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
                if (forLabel) candidates.push(forLabel);
            } catch (e) { /* malformed id */ }
        }
        // A rendered (not hidden) file input can be badged through its wrapper.
        if (isVisible(input) && input.parentElement) candidates.push(input.parentElement);

        // The very common ST shape is a hidden input sitting next to the
        // preview it fills (`avatar_upload_file` beside `avatar_load_preview`).
        // The sibling is what the user clicks, so it gets first refusal before
        // any container does.
        for (const sib of input.parentElement?.children || []) {
            if (sib !== input) candidates.push(sib);
        }

        // Then walk a little way up: hosts commonly hide the input inside the
        // thumbnail div that carries the click handler.
        let el = input.parentElement;
        for (let i = 0; el && i < ANCHOR_CLIMB; i++, el = el.parentElement) {
            candidates.push(el);
        }

        for (const c of candidates) {
            // A candidate on the far side of a folded-away container is not
            // this field's slot, whatever it looks like.
            if (hiddenBetween(input, c)) continue;
            if (isUsableAnchor(c)) return c;
        }
        return null;
    }

    /* ------------------------------------------------------------
     * Slot grouping
     *
     * A single upload "slot" often owns several file inputs — notsosilly, for
     * example, has one behind the Upload button and another behind the
     * thumbnail overlay, both pointing at the same reference image. Hooking
     * every input gives you two identical buttons for one field, which is just
     * clutter. So inputs are grouped by their nearest shared container and the
     * group gets exactly ONE button, mounted on whichever anchor is physically
     * largest (the thumbnail beats the little button — bigger target, and it's
     * where you'd naturally tap to change the picture).
     * ------------------------------------------------------------ */
    const GROUP_ATTR = 'data-ipk-slot';
    const GROUP_MAX_DEPTH = 5;
    const GROUP_MAX_INPUTS = 4;   // above this it's a panel, not a slot

    function imageInputsIn(el) {
        return Array.from(el.querySelectorAll('input[type="file"]')).filter(isImageInput);
    }

    /**
     * A grid of slots is NOT one slot.
     *
     * Merging only makes sense when several inputs drive the SAME picture (the
     * "Upload" button and the thumbnail overlay of one reference card). It is
     * flat-out wrong when the container is a row/grid of independent cards —
     * notsosillynotsoimages 3.x lays its references out exactly like that:
     *
     *     .iig-refs-row.iig-refs-main       ← 2 inputs: {{char}} and {{user}}
     *     ├── .iig-ref-slot[data-ref-type=char] → label → input[type=file]
     *     └── .iig-ref-slot[data-ref-type=user] → label → input[type=file]
     *     .iig-refs-row.iig-refs-npcs       ← 4 inputs: NPC 1..4
     *
     * Climbing from the char input finds the row, sees two image inputs, calls
     * it "one slot" and mounts a single button — so only {{char}} and only one
     * NPC ever got a badge. The tell is that the inputs sit in *different*
     * child subtrees of the container: two separate cards, two separate
     * pictures, two buttons needed.
     *
     * @returns {boolean} true when `el` merges genuinely distinct slots.
     */
    function mergesDistinctSlots(el, inputs) {
        // Which direct child of `el` does each input live under?
        const branches = new Set();
        for (const i of inputs) {
            let b = i;
            while (b.parentElement && b.parentElement !== el) b = b.parentElement;
            if (b.parentElement === el) branches.add(b);
        }
        // All in one branch → we haven't reached a divider yet, keep climbing.
        if (branches.size < 2) return false;

        // Two branches that EACH own a preview of their own are two pictures,
        // so they are two slots. One preview plus a bare "Upload" button is
        // the single-slot shape this grouping exists for, and stays merged.
        let withPreview = 0;
        const shapes = new Set();
        for (const b of branches) {
            if (b.querySelector('img, canvas, [style*="background-image"]')) withPreview++;
            const cls = typeof b.className === 'string' ? b.className.trim() : '';
            shapes.add(`${b.tagName}.${cls}`);
        }
        if (withPreview >= 2) return true;
        // Three or more identical siblings is a repeated card template — a
        // grid, never one slot. Two is left alone: at that size the far more
        // common shape really is upload-button + thumbnail of one field.
        if (shapes.size === 1 && branches.size >= 3) return true;
        return false;
    }

    /** Nearest ancestor that looks like one upload slot, or null if the input
     *  stands alone. */
    function slotContainerFor(input) {
        let el = input.parentElement;
        let depth = 0;
        while (el && el !== document.body && depth < GROUP_MAX_DEPTH) {
            const found = imageInputsIn(el);
            if (found.length > 1) {
                // Too many inputs means we've climbed past the slot into the
                // whole panel — don't merge unrelated fields into one button.
                if (found.length > GROUP_MAX_INPUTS) return null;
                // A row/grid of independent cards is not a slot either: each
                // card keeps its own button.
                if (mergesDistinctSlots(el, found)) return null;
                return el;
            }
            el = el.parentElement;
            depth++;
        }
        return null;
    }

    function visibleArea(el) {
        if (!el) return 0;
        const r = el.getBoundingClientRect();
        return r.width * r.height;
    }

    /** Pick the anchor with the largest on-screen area — that's the thumbnail
     *  rather than the small "upload" button. Inputs with no usable anchor are
     *  skipped entirely rather than falling back to "some parent". */
    function bestAnchor(inputs) {
        let best = null;
        let bestArea = -1;
        for (const i of inputs) {
            const a = anchorFor(i);
            if (!a) continue;
            const area = visibleArea(a);
            if (area > bestArea) { bestArea = area; best = { anchor: a, input: i }; }
        }
        return best;
    }

    /** @returns {boolean} whether a button was actually mounted. */
    function hookInput(input, forcedAnchor) {
        if (!settings().showButtons) return false;
        if (input.getAttribute(HOOKED_ATTR) === '1') return false;

        const anchor = forcedAnchor || anchorFor(input);
        // No sane place for the badge — leave the field alone. A later scan
        // retries it, which matters for panels that are still hidden now.
        if (!isUsableAnchor(anchor)) return false;
        input.setAttribute(HOOKED_ATTR, '1');
        // Don't double up if this anchor already carries a button — the field
        // is covered either way, so this counts as hooked.
        const existing = anchor.querySelector(`:scope > .${BTN_CLASS}`);
        if (existing) {
            input.__ipkButton = existing;
            return true;
        }

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `${BTN_CLASS} interactable`;
        btn.title = t('hook.title');
        btn.setAttribute('aria-label', t('hook.title'));
        btn.appendChild(packIcon('ipk-icon'));

        btn.addEventListener('click', (e) => {
            // Critical: the anchor is usually a <label> that opens the OS file
            // dialog on click. Stop the event dead so our picker opens instead.
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            // Reveal mode is a one-shot: once you've picked a field, get the
            // buttons out of the way again.
            if (isRevealed()) setRevealed(false);
            openPicker(input);
        });
        // Labels also react to mousedown/touch in some browsers.
        for (const evt of ['mousedown', 'pointerdown', 'touchstart']) {
            btn.addEventListener(evt, (e) => { e.stopPropagation(); }, { passive: true });
        }

        // Anchors are often not positioned; make them so the button can sit in
        // the corner without disturbing the host layout.
        const pos = getComputedStyle(anchor).position;
        if (pos === 'static') anchor.classList.add('ipk_anchor_rel');
        anchor.classList.add('ipk_anchor');
        anchor.appendChild(btn);
        input.__ipkButton = btn;
        return true;
    }

    /* Retrying a skipped field.
     *
     * A field can be legitimately unhookable *right now*: the panel holding it
     * is collapsed, or the browser hasn't laid it out yet, so it measures 0x0
     * and fails the anchor checks. A short, bounded retry catches those. The
     * budget is only refilled when a genuinely new unhooked field turns up —
     * otherwise the chat's constant re-rendering would refill it forever and
     * leave a 900ms timer running for the rest of the session over a field
     * that will never qualify. */
    const RETRY_LIMIT = 6;
    let retryTimer = null;
    let retriesLeft = RETRY_LIMIT;
    let lastPending = 0;
    const knownInputs = new Set();

    function collectInputs(root) {
        if (root instanceof HTMLInputElement && root.type === 'file' && !root.closest('.ipk_modal, #chat')) knownInputs.add(root);
        for (const input of root.querySelectorAll?.('input[type="file"]') || []) {
            if (!input.closest('.ipk_modal, #chat')) knownInputs.add(input);
        }
    }

    function scheduleRetry() {
        if (retryTimer || retriesLeft <= 0) return;
        retriesLeft--;
        retryTimer = setTimeout(() => {
            retryTimer = null;
            rescanSoon(0);
        }, 900);
    }

    function scanInputs(root) {
        if (!settings().enabled || !settings().showButtons || document.hidden) return;
        collectInputs(root);
        rescanSoon(0);
    }

    function* scanInputSteps() {
        // Discovery is incremental. Ordinary chat mutations never trigger a
        // document-wide query; grouping still sees the live slot subtree.
        const inputs = [];
        for (const input of knownInputs) {
            if (!input.isConnected) {
                input.__ipkButton?.remove();
                input.__ipkButton = null;
                input.removeAttribute(HOOKED_ATTR);
                knownInputs.delete(input);
            } else if (isImageInput(input)) inputs.push(input);
            yield;
        }
        if (!inputs.length) return;

        // Hosts re-render their panels and can drop our button while keeping
        // the input alive. Un-mark those so they get hooked again below.
        for (const i of inputs) {
            if (i.getAttribute(HOOKED_ATTR) !== '1') continue;
            const btn = i.__ipkButton;
            if (!btn || !btn.isConnected) {
                i.__ipkButton = null;
                i.removeAttribute(HOOKED_ATTR);
            }
            yield;
        }

        // Bucket inputs by their shared slot container. Ungrouped inputs get
        // their own bucket keyed by the element itself.
        const groups = new Map();
        let pending = 0;
        for (const i of inputs) {
            if (i.getAttribute(HOOKED_ATTR) === '1') continue;
            pending++;
            let key;
            try { key = slotContainerFor(i) || i; } catch (e) { key = i; }
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(i);
            yield;
        }
        // More unhooked fields than last time means the page really did change.
        if (pending > lastPending) retriesLeft = RETRY_LIMIT;
        lastPending = pending;

        let skipped = 0;
        for (const [key, list] of groups) {
            yield;
            if (!list.every((input) => input.isConnected)) continue;
            try {
                // Slot already has a button from an earlier pass — just mark
                // the newcomers as handled so they don't grow their own.
                const existing = key instanceof Element && key.querySelector(`.${BTN_CLASS}`);
                if (existing) {
                    for (const i of list) {
                        i.setAttribute(HOOKED_ATTR, '1');
                        i.__ipkButton = existing;
                    }
                    continue;
                }
                const pick = bestAnchor(list);
                // Nothing in this slot offers a clickable, visible target —
                // most often because the panel is still collapsed. Leave the
                // inputs unmarked so a later pass can pick them up.
                if (!pick) { skipped++; continue; }

                if (key instanceof Element && list.length > 1) {
                    key.setAttribute(GROUP_ATTR, '1');
                }
                if (!hookInput(pick.input, pick.anchor)) { skipped++; continue; }
                // Everything else in the slot is covered by that one button.
                // They share the reference so a re-render that kills the button
                // un-marks the whole group, not just the one input.
                for (const i of list) {
                    i.setAttribute(HOOKED_ATTR, '1');
                    i.__ipkButton = pick.input.__ipkButton;
                }
            } catch (e) {
                console.warn(`${LOG} hook failed`, e);
            }
        }

        // Panels are frequently laid out a frame or two after they're inserted,
        // and drawers open with no DOM mutation at all — a fresh scan then sees
        // sizes it couldn't measure before. Retry a bounded number of times so
        // late-arriving slots still get their button, without a permanent timer.
        if (skipped) scheduleRetry();
    }

    function removeAllButtons() {
        document.querySelectorAll(`.${BTN_CLASS}`).forEach((b) => b.remove());
        document.querySelectorAll(`[${HOOKED_ATTR}]`).forEach((i) => {
            i.removeAttribute(HOOKED_ATTR);
            i.__ipkButton = null;
        });
        document.querySelectorAll(`[${GROUP_ATTR}]`).forEach((i) => i.removeAttribute(GROUP_ATTR));
        document.querySelectorAll('.ipk_anchor').forEach((a) => a.classList.remove('ipk_anchor', 'ipk_anchor_rel'));
        lastPending = 0;
    }

    /* ============================================================
     * Reveal mode (mobile-friendly)
     *
     * Sprinkling always-visible buttons over every file field is fine with a
     * mouse but awful on a phone: they cover the host UI and get hit by
     * accident. So on touch devices the buttons stay hidden until you switch
     * the extension into "reveal mode" with the floating button. While reveal
     * mode is on, every hooked field shows a big, easy-to-hit target; tapping
     * one opens the picker and reveal mode turns itself back off.
     * ============================================================ */
    const REVEAL_CLASS = 'ipk_reveal_on';
    let fab = null;
    let fabController = null;
    let cancelFabPress = null;

    function removeFab() {
        cancelFabPress?.();
        cancelFabPress = null;
        fabController?.abort();
        fabController = null;
        fab?.remove();
        fab = null;
    }

    const isTouchDevice = () => window.matchMedia?.('(hover: none)')?.matches
        || 'ontouchstart' in window
        || navigator.maxTouchPoints > 0;

    /** Do buttons need an explicit reveal tap, or are they hover-discoverable? */
    function usesReveal() {
        const mode = settings().revealMode;
        if (mode === 'always') return false;
        if (mode === 'tap') return true;
        return isTouchDevice();
    }

    function isRevealed() {
        return document.body.classList.contains(REVEAL_CLASS);
    }

    function setRevealed(on) {
        document.body.classList.toggle(REVEAL_CLASS, !!on);
        fab?.classList.toggle('ipk_fab_active', !!on);
        if (on) {
            // Freshly opened panels may have appeared since the last scan.
            scanInputs(document);
            toast(t('toast.revealOn'), 'info');
        }
    }

    function toggleReveal() {
        setRevealed(!isRevealed());
    }

    /** Floating button: single tap toggles reveal mode, long-press (or a tap
     *  while revealed) opens the manager. Draggable so it can be moved out of
     *  the way of whatever it happens to cover. */
    function ensureFab() {
        if (!usesReveal() || !settings().enabled || !settings().showButtons) {
            removeFab();
            return;
        }
        if (fab && document.body.contains(fab)) return;

        removeFab();
        fabController = new AbortController();
        const signal = fabController.signal;

        fab = document.createElement('div');
        fab.id = 'ipk_fab';
        fab.className = 'ipk_fab';
        fab.title = t('fab.title');
        fab.appendChild(packIcon('ipk-icon'));
        // Same reasoning as the modal: a tap on the floating button must not
        // read as "the user clicked the page" and fold an open drawer. Only
        // `click` is swallowed — the drag below finishes on a document-level
        // mouseup/touchend, so stopping those here would strand the fab
        // mid-drag.
        fab.addEventListener('click', (e) => { e.stopPropagation(); });
        document.body.appendChild(fab);
        restoreFabPos();

        let startX = 0, startY = 0, moved = false, dragging = false, longPress = null;
        cancelFabPress = () => {
            clearTimeout(longPress);
            dragging = false;
            moved = false;
        };

        const onDown = (e) => {
            const p = e.touches?.[0] || e;
            startX = p.clientX;
            startY = p.clientY;
            moved = false;
            dragging = true;
            fab.classList.add('ipk_fab_drag');
            longPress = setTimeout(() => {
                if (moved) return;
                dragging = false;
                fab.classList.remove('ipk_fab_drag');
                navigator.vibrate?.(15);
                openManager();
            }, 600);
        };

        const onMove = (e) => {
            if (!dragging) return;
            const p = e.touches?.[0] || e;
            const dx = p.clientX - startX;
            const dy = p.clientY - startY;
            if (!moved && Math.hypot(dx, dy) < 8) return;
            moved = true;
            clearTimeout(longPress);
            e.preventDefault();
            const r = fab.getBoundingClientRect();
            placeFab(r.left + dx, r.top + dy);
            startX = p.clientX;
            startY = p.clientY;
        };

        const onUp = () => {
            if (!dragging && !moved) return;
            clearTimeout(longPress);
            fab.classList.remove('ipk_fab_drag');
            if (dragging && !moved) toggleReveal();
            if (moved) saveFabPos();
            dragging = false;
            moved = false;
        };

        fab.addEventListener('mousedown', onDown);
        fab.addEventListener('touchstart', (e) => {
            // Suppress compatibility mouse events: otherwise a tap toggles
            // reveal on at touchend and straight back off at mouseup.
            e.preventDefault();
            onDown(e);
        }, { passive: false });
        document.addEventListener('mousemove', onMove, { signal });
        document.addEventListener('touchmove', onMove, { passive: false, signal });
        document.addEventListener('mouseup', onUp, { signal });
        document.addEventListener('touchend', onUp, { signal });
        document.addEventListener('touchcancel', () => {
            cancelFabPress?.();
            fab?.classList.remove('ipk_fab_drag');
        }, { signal });
        fab.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    function placeFab(x, y) {
        if (!fab) return;
        const w = fab.offsetWidth || 44;
        const h = fab.offsetHeight || 44;
        const nx = Math.max(4, Math.min(window.innerWidth - w - 4, x));
        const ny = Math.max(4, Math.min(window.innerHeight - h - 4, y));
        fab.style.left = `${nx}px`;
        fab.style.top = `${ny}px`;
        fab.style.right = 'auto';
        fab.style.bottom = 'auto';
    }

    function saveFabPos() {
        if (!fab) return;
        const r = fab.getBoundingClientRect();
        settings().fabPos = { x: Math.round(r.left), y: Math.round(r.top) };
        saveSettings();
    }

    function restoreFabPos() {
        const p = settings().fabPos;
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) placeFab(p.x, p.y);
    }

    function applyRevealClasses() {
        document.body.classList.toggle('ipk_reveal_mode', usesReveal());
        if (!usesReveal()) document.body.classList.remove(REVEAL_CLASS);
        ensureFab();
    }

    let observer = null;
    let scanTimer = null;
    let watcherController = null;
    let cancelScan = null;
    let scanIterator = null;
    let scanAgain = false;

    function cancelScanning() {
        clearTimeout(scanTimer);
        scanTimer = null;
        cancelScan?.();
        cancelScan = null;
        scanIterator = null;
        scanAgain = false;
        clearTimeout(retryTimer);
        retryTimer = null;
    }

    function runScanSlice() {
        cancelScan = null;
        if (document.hidden || !settings().enabled || !settings().showButtons) {
            cancelScanning();
            return;
        }
        scanIterator ??= scanInputSteps();
        const end = performance.now() + 6;
        do {
            if (scanIterator.next().done) {
                scanIterator = null;
                if (scanAgain) {
                    scanAgain = false;
                    rescanSoon(0);
                }
                return;
            }
        } while (performance.now() < end);
        cancelScan = idleTask(runScanSlice);
    }

    function rescanSoon(delay = 250) {
        if (document.hidden || !settings().enabled || !settings().showButtons) return;
        clearTimeout(scanTimer);
        scanTimer = setTimeout(() => {
            scanTimer = null;
            if (scanIterator) { scanAgain = true; return; }
            if (!cancelScan) cancelScan = idleTask(runScanSlice);
        }, delay);
    }

    /* Panels that unfold without touching the DOM.
     *
     * A collapsed <details> (notsosillynotsoimages puts every section in one)
     * and ST's own inline-drawer both keep their content in the tree and just
     * stop rendering it, so the MutationObserver never fires and the slots
     * inside never get a button until something unrelated re-renders. Opening
     * one does fire `toggle`, and drawers are opened by a click on their
     * header — both are cheap to listen for, and the scan is debounced and
     * bails out immediately when there's nothing new. */
    function watchPanelOpens() {
        if (watcherController) return;
        watcherController = new AbortController();
        const signal = watcherController.signal;
        // `toggle` doesn't bubble; capture catches it for every <details>.
        document.addEventListener('toggle', (e) => {
            if (e.target instanceof Element && e.target.tagName === 'DETAILS' && e.target.open) {
                retriesLeft = RETRY_LIMIT;
                rescanSoon(120);
            }
        }, { capture: true, signal });
        document.addEventListener('click', (e) => {
            const t = e.target;
            if (!(t instanceof Element)) return;
            if (t.closest('summary, .inline-drawer-toggle, .drawer-toggle, .inline-drawer-header')) {
                retriesLeft = RETRY_LIMIT;
                rescanSoon(150);
            }
        }, { capture: true, signal });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) cancelScanning();
            else scanInputs(document);
        }, { signal });
    }

    function startObserver() {
        watchPanelOpens();
        if (observer) return;
        observer = new MutationObserver((records) => {
            if (document.hidden) return;
            let dirty = false;
            for (const r of records) {
                // Chat streaming and our own UI cannot introduce upload slots.
                if (r.target instanceof Element && r.target.closest('#chat, .ipk_modal, #ipk_settings, #ipk_fab, .ipk_hook_btn')) continue;
                for (const n of r.addedNodes) {
                    if (!(n instanceof Element) || n.matches('.ipk_hook_btn, .ipk_modal, #ipk_settings, #ipk_fab, #chat')) continue;
                    if (n.matches('input[type="file"]') || n.querySelector('input[type="file"]')) {
                        collectInputs(n);
                        dirty = true;
                    }
                }
                for (const n of r.removedNodes) {
                    if (!(n instanceof Element)) continue;
                    if (n.matches(`input[type="file"], .${BTN_CLASS}`) || n.querySelector(`input[type="file"], .${BTN_CLASS}`)) dirty = true;
                }
            }
            if (!dirty) return;
            rescanSoon();
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }

    function stopObserver() {
        observer?.disconnect();
        observer = null;
        watcherController?.abort();
        watcherController = null;
        cancelScanning();
        knownInputs.clear();
    }

    /* ============================================================
     * State
     * ============================================================ */
    const state = {
        initialized: false,
        packs: [],
        activePackId: '',
        images: [],
        selected: new Set(),
        multiMode: false,    // taps toggle selection instead of inserting at once
        targetInput: null,   // set when the picker was opened from a hook button
        modal: null,
        dom: {},
        page: 1,
        loadVersion: 0,
        openVersion: 0,
        importJob: null,
        inserting: false,
    };

    async function refreshPacks() {
        await backupQueue;
        state.packs = await dbGetAllPacks();
        if (!state.packs.length) {
            if (settings().serverBackup && backupStatus === 'server.error') {
                toast(t('server.error'), 'error');
                return false;
            }
            const p = { id: uid('pack'), name: t('pack.default'), created: Date.now(), updated: Date.now(), order: 0 };
            await dbPutPack(p);
            state.packs = [p];
        }
        if (!state.packs.some((p) => p.id === state.activePackId)) {
            const remembered = settings().rememberLastPack ? settings().lastPackId : '';
            const found = state.packs.find((p) => p.id === remembered);
            state.activePackId = found ? found.id : state.packs[0].id;
        }
        return true;
    }

    async function loadActiveImages(opening = false) {
        if (!opening && (!state.modal || state.modal.classList.contains('ipk_hidden'))) return;
        const version = ++state.loadVersion;
        const packId = state.activePackId;
        const images = packId ? await dbGetImages(packId) : [];
        if (version !== state.loadVersion || packId !== state.activePackId) return;
        resetMedia();
        releaseUrls();
        state.images = images;
        state.page = 1;
    }

    /* ============================================================
     * Modal UI (built in JS — no template file needed)
     * ============================================================ */
    function buildModal() {
        if (state.modal) return state.modal;

        const modal = document.createElement('div');
        modal.id = 'ipk_modal';
        modal.className = 'ipk_modal ipk_hidden';
        modal.innerHTML = `
            <div class="ipk_backdrop" data-ipk-close="1"></div>
            <div class="ipk_panel">
                <div class="ipk_header">
                    <div class="ipk_title">
                        <span class="ipk_title_mark" data-ipk-icon></span>
                        <span data-i18n="app"></span>
                    </div>
                    <div class="ipk_target" id="ipk_target_hint"></div>
                    <div class="ipk_header_actions">
                        <div class="ipk_icon_btn" id="ipk_close" data-i18n-title="btn.close">
                            <i class="fa-solid fa-xmark"></i>
                        </div>
                    </div>
                </div>

                <div class="ipk_toolbar">
                    <select id="ipk_pack_select" class="text_pole ipk_select"></select>
                    <div class="ipk_btn ipk_btn_sm" id="ipk_pack_new" data-i18n-title="btn.newPack">
                        <i class="fa-solid fa-plus"></i>
                    </div>
                    <div class="ipk_btn ipk_btn_sm" id="ipk_pack_rename" data-i18n-title="btn.renamePack">
                        <i class="fa-solid fa-pen"></i>
                    </div>
                    <div class="ipk_btn ipk_btn_sm ipk_danger" id="ipk_pack_delete" data-i18n-title="btn.deletePack">
                        <i class="fa-solid fa-trash"></i>
                    </div>
                    <div class="ipk_sep"></div>
                    <div class="ipk_btn" id="ipk_add_files">
                        <i class="fa-solid fa-file-arrow-up"></i>
                        <span data-i18n="btn.addFiles"></span>
                    </div>
                    <div class="ipk_btn" id="ipk_add_folder">
                        <i class="fa-solid fa-folder-open"></i>
                        <span data-i18n="btn.addFolder"></span>
                    </div>
                    <div class="ipk_spacer"></div>
                    <input type="search" id="ipk_search" class="text_pole ipk_search" data-i18n-placeholder="search.placeholder">
                </div>

                <div class="ipk_subbar">
                    <div class="ipk_summary" id="ipk_summary"></div>
                    <div class="ipk_spacer"></div>
                    <div class="ipk_link" id="ipk_select_all" data-i18n="btn.selectAll"></div>
                    <div class="ipk_link" id="ipk_select_none" data-i18n="btn.selectNone"></div>
                    <div class="ipk_link ipk_hidden" id="ipk_move_selected" data-i18n="btn.moveSelected"></div>
                    <div class="ipk_link ipk_hidden" id="ipk_copy_selected" data-i18n="btn.copySelected"></div>
                    <div class="ipk_link ipk_danger_text ipk_hidden" id="ipk_delete_selected" data-i18n="btn.deleteSelected"></div>
                </div>

                <div class="ipk_body">
                    <div class="ipk_grid" id="ipk_grid"></div>
                    <div class="ipk_empty ipk_hidden" id="ipk_empty">
                        <i class="fa-solid fa-images"></i>
                        <div data-i18n="empty.title"></div>
                        <small data-i18n="empty.hint"></small>
                    </div>
                    <div class="ipk_drop_hint" id="ipk_drop_hint" data-i18n="drop.hint"></div>
                </div>

                <div class="ipk_footer">
                    <div class="ipk_status" id="ipk_status"></div>
                    <div class="ipk_spacer"></div>
                    <button type="button" class="ipk_btn" id="ipk_page_prev" data-i18n="btn.previousPage"></button>
                    <span id="ipk_page_info"></span>
                    <button type="button" class="ipk_btn" id="ipk_page_next" data-i18n="btn.nextPage"></button>
                    <label class="ipk_check" id="ipk_append_wrap">
                        <input type="checkbox" id="ipk_append">
                        <span data-i18n="opt.append"></span>
                    </label>
                    <div class="ipk_btn ipk_primary ipk_hidden" id="ipk_insert">
                        <i class="fa-solid fa-arrow-right-to-bracket"></i>
                        <span data-i18n="btn.insert"></span>
                    </div>
                </div>

                <input type="file" id="ipk_file_input" accept="image/*" multiple hidden>
                <input type="file" id="ipk_folder_input" webkitdirectory directory multiple hidden>
            </div>`;

        document.body.appendChild(modal);
        paintIcons(modal);
        i18nApplyDom(modal);

        const $ = (id) => modal.querySelector(`#${id}`);
        state.dom = {
            panel: modal.querySelector('.ipk_panel'),
            targetHint: $('ipk_target_hint'),
            packSelect: $('ipk_pack_select'),
            packNew: $('ipk_pack_new'),
            packRename: $('ipk_pack_rename'),
            packDelete: $('ipk_pack_delete'),
            addFiles: $('ipk_add_files'),
            addFolder: $('ipk_add_folder'),
            search: $('ipk_search'),
            summary: $('ipk_summary'),
            selectAll: $('ipk_select_all'),
            selectNone: $('ipk_select_none'),
            moveSelected: $('ipk_move_selected'),
            copySelected: $('ipk_copy_selected'),
            deleteSelected: $('ipk_delete_selected'),
            grid: $('ipk_grid'),
            empty: $('ipk_empty'),
            dropHint: $('ipk_drop_hint'),
            status: $('ipk_status'),
            append: $('ipk_append'),
            appendWrap: $('ipk_append_wrap'),
            insert: $('ipk_insert'),
            fileInput: $('ipk_file_input'),
            folderInput: $('ipk_folder_input'),
            close: $('ipk_close'),
            pagePrev: $('ipk_page_prev'),
            pageNext: $('ipk_page_next'),
            pageInfo: $('ipk_page_info'),
        };

        // Our own file inputs must never get a hook button on them.
        state.dom.fileInput.setAttribute(HOOKED_ATTR, '1');
        state.dom.folderInput.setAttribute(HOOKED_ATTR, '1');

        bindModal(modal);
        state.modal = modal;
        return modal;
    }

    function i18nApplyDom(root) {
        if (!root) return;
        root.querySelectorAll('[data-i18n]').forEach((el) => {
            el.textContent = t(el.getAttribute('data-i18n'));
        });
        const attrs = [
            ['data-i18n-title', 'title'],
            ['data-i18n-placeholder', 'placeholder'],
            ['data-i18n-aria-label', 'aria-label'],
        ];
        for (const [dataAttr, realAttr] of attrs) {
            root.querySelectorAll(`[${dataAttr}]`).forEach((el) => {
                el.setAttribute(realAttr, t(el.getAttribute(dataAttr)));
            });
        }
    }

    function bindModal(modal) {
        const d = state.dom;

        /* Keep our clicks to ourselves.
         *
         * SillyTavern closes an open drawer when a click lands outside it —
         * that's how you dismiss the Backgrounds or Persona panel by tapping
         * the page. The check is a document-level handler asking whether the
         * click happened inside `.drawer-content`.
         *
         * Our modal is mounted on <body>, so every click in it — picking a
         * picture, switching packs, even hitting Cancel — reads as "outside"
         * and folds the very drawer the user is working in. You'd apply an
         * image and get thrown back to the chat.
         *
         * Stopping propagation at the modal root fixes it at the source: the
         * document handler never sees the event, so the drawer stays exactly
         * as it was, and inserting from a pack behaves like picking a file
         * through the OS dialog. Our own handlers are bound to elements inside
         * the modal, so they've already run by the time the event gets here,
         * and nothing calls preventDefault, so typing and text selection in
         * the search box are untouched. */
        for (const evt of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) {
            modal.addEventListener(evt, (e) => { e.stopPropagation(); });
        }

        modal.querySelectorAll('[data-ipk-close]').forEach((el) => {
            el.addEventListener('click', closeModal);
        });
        d.close.addEventListener('click', closeModal);

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            if (modal.classList.contains('ipk_hidden')) return;
            closeModal();
        });

        d.packSelect.addEventListener('change', async () => {
            state.activePackId = d.packSelect.value;
            settings().lastPackId = state.activePackId;
            saveSettings();
            state.selected.clear();
            await loadActiveImages();
            render();
        });

        d.packNew.addEventListener('click', onNewPack);
        d.packRename.addEventListener('click', onRenamePack);
        d.packDelete.addEventListener('click', onDeletePack);

        d.addFiles.addEventListener('click', () => d.fileInput.click());
        d.addFolder.addEventListener('click', () => d.folderInput.click());
        d.fileInput.addEventListener('change', (e) => onImportFiles(e.target.files, e.target));
        d.folderInput.addEventListener('change', (e) => onImportFiles(e.target.files, e.target));

        d.search.addEventListener('input', () => {
            state.page = 1;
            render();
        });
        d.pagePrev.addEventListener('click', () => { state.page--; render(); });
        d.pageNext.addEventListener('click', () => { state.page++; render(); });
        d.selectAll.addEventListener('click', () => {
            for (const im of visibleImages()) state.selected.add(im.id);
            if (state.targetInput) state.multiMode = true;
            render(false);
        });
        d.selectNone.addEventListener('click', () => {
            state.selected.clear();
            state.multiMode = false;
            render(false);
        });
        d.moveSelected.addEventListener('click', () => onTransferSelected(false));
        d.copySelected.addEventListener('click', () => onTransferSelected(true));
        d.deleteSelected.addEventListener('click', onDeleteSelected);
        d.insert.addEventListener('click', onInsert);

        // Drag & drop straight onto the grid.
        const body = modal.querySelector('.ipk_body');
        ['dragenter', 'dragover'].forEach((evt) => body.addEventListener(evt, (e) => {
            e.preventDefault();
            body.classList.add('ipk_dragging');
        }));
        ['dragleave', 'drop'].forEach((evt) => body.addEventListener(evt, (e) => {
            if (evt === 'dragleave' && body.contains(e.relatedTarget)) return;
            body.classList.remove('ipk_dragging');
        }));
        body.addEventListener('drop', (e) => {
            e.preventDefault();
            const files = Array.from(e.dataTransfer?.files || []);
            if (files.length) onImportFiles(files, null);
        });
    }

    function openModal() {
        buildModal();
        state.modal.classList.remove('ipk_hidden');
        document.body.classList.add('ipk_modal_open');
    }

    function closeModal() {
        state.openVersion++;
        state.loadVersion++;
        if (state.importJob) state.importJob.cancelled = true;
        if (!state.modal) return;
        state.modal.classList.add('ipk_hidden');
        document.body.classList.remove('ipk_modal_open');
        state.targetInput = null;
        state.selected.clear();
        state.multiMode = false;
        resetMedia();
        state.dom.grid.replaceChildren();
        state.images = [];
        releaseUrls();
    }

    /* ============================================================
     * Rendering
     * ============================================================ */
    function visibleImages() {
        const q = (state.dom.search?.value || '').trim().toLowerCase();
        if (!q) return state.images;
        return state.images.filter((im) => (im.name || '').toLowerCase().includes(q));
    }

    const PAGE_SIZE = 120;
    let mediaObserver = null;
    let mediaRecords = new WeakMap();
    const pressCancels = new Set();

    function resetMedia() {
        mediaObserver?.disconnect();
        mediaObserver = null;
        mediaRecords = new WeakMap();
        for (const cancel of pressCancels) cancel();
        pressCancels.clear();
    }

    // Like ImageManager, assign src only near the viewport. Object URLs are
    // created on demand too, and only the current page retains decoded media.
    function watchMedia(img, record) {
        if (!window.IntersectionObserver) {
            img.src = objectUrl(record);
            return;
        }
        mediaObserver ??= new IntersectionObserver((entries, observer) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const rec = mediaRecords.get(entry.target);
                if (rec) entry.target.src = objectUrl(rec);
                observer.unobserve(entry.target);
                mediaRecords.delete(entry.target);
            }
        }, { root: state.dom.grid.parentElement, rootMargin: '300px 0px' });
        mediaRecords.set(img, record);
        mediaObserver.observe(img);
    }

    function render(rebuildGrid = true) {
        const d = state.dom;
        if (!d.grid || state.modal.classList.contains('ipk_hidden')) return;

        // Pack dropdown
        d.packSelect.innerHTML = state.packs
            .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
            .join('');
        d.packSelect.value = state.activePackId;

        const list = visibleImages();
        const totalBytes = state.images.reduce((a, im) => a + (im.size || 0), 0);
        d.summary.textContent = `${tImages(state.images.length)} · ${humanSize(totalBytes)}`
            + (list.length !== state.images.length ? ` · ${t('search.found', { count: list.length })}` : '');

        const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
        state.page = Math.max(1, Math.min(pages, state.page));
        d.pagePrev.disabled = state.page === 1;
        d.pageNext.disabled = state.page === pages;
        for (const el of [d.pagePrev, d.pageNext, d.pageInfo]) el.classList.toggle('ipk_hidden', pages === 1);
        d.pageInfo.textContent = t('status.page', { page: state.page, pages });

        if (rebuildGrid) {
            resetMedia();
            d.grid.replaceChildren();
            releaseUrls();
            d.empty.classList.toggle('ipk_hidden', !!list.length);
            const frag = document.createDocumentFragment();
            for (const im of list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE)) frag.appendChild(cardFor(im));
            d.grid.appendChild(frag);
            d.grid.parentElement.scrollTop = 0;
        } else {
            for (const card of d.grid.children) card.classList.toggle('ipk_selected', state.selected.has(card.dataset.id));
        }

        const picking = !!state.targetInput;
        // The Insert button only matters once you're building a multi-image
        // selection — a plain tap already inserts.
        const showInsert = picking && (state.multiMode || state.selected.size > 0);
        d.insert.classList.toggle('ipk_hidden', !showInsert);
        d.appendWrap.classList.toggle('ipk_hidden', !showInsert || !state.targetInput?.multiple);
        const hasSel = state.selected.size > 0;
        d.deleteSelected.classList.toggle('ipk_hidden', !hasSel);
        // Move/copy need somewhere to go — pointless with a single pack.
        const canTransfer = hasSel && state.packs.length > 0;
        d.moveSelected.classList.toggle('ipk_hidden', !canTransfer);
        d.copySelected.classList.toggle('ipk_hidden', !canTransfer);
        d.grid.classList.toggle('ipk_multi', picking && state.multiMode);

        if (state.selected.size) {
            d.status.textContent = t('status.selected', { count: state.selected.size });
        } else if (picking) {
            d.status.textContent = t('status.tapHint');
        } else {
            d.status.textContent = '';
        }

        d.targetHint.textContent = picking ? t('target.hint', { name: describeInput(state.targetInput) }) : '';
    }

    function cardFor(im) {
        const card = document.createElement('div');
        card.className = 'ipk_card' + (state.selected.has(im.id) ? ' ipk_selected' : '');
        card.dataset.id = im.id;

        const img = document.createElement('img');
        img.loading = 'lazy';
        img.decoding = 'async';
        watchMedia(img, im);
        img.alt = im.name || '';
        card.appendChild(img);

        const check = document.createElement('div');
        check.className = 'ipk_check_mark';
        check.innerHTML = '<i class="fa-solid fa-check"></i>';
        card.appendChild(check);

        const name = document.createElement('div');
        name.className = 'ipk_card_name';
        name.textContent = im.name || '';
        name.title = `${im.name || ''}\n${im.w || '?'}×${im.h || '?'} · ${humanSize(im.size)}`;
        card.appendChild(name);

        const del = document.createElement('div');
        del.className = 'ipk_card_del';
        del.title = t('btn.deleteImage');
        del.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        del.addEventListener('click', async (e) => {
            e.stopPropagation();
            await dbDeleteImages([im.id]);
            state.selected.delete(im.id);
            releaseUrl(im.id);
            await loadActiveImages();
            render();
        });
        card.appendChild(del);

        const toggle = () => {
            if (state.selected.has(im.id)) state.selected.delete(im.id);
            else state.selected.add(im.id);
            // Leaving the last item deselected drops us back to instant mode.
            if (!state.selected.size && state.targetInput) state.multiMode = false;
            render(false);
        };

        // One tap on a picture applies it straight away — that's the whole
        // point of the extension, no "now press Insert" ceremony. Multi-select
        // is opt-in: long-press (or ctrl/shift-click) arms it, after which
        // taps toggle selection until you insert or clear.
        card.addEventListener('click', (e) => {
            if (card.__ipkSkipClick) { card.__ipkSkipClick = false; return; }
            const wantsMulti = state.multiMode || e.ctrlKey || e.metaKey || e.shiftKey;
            if (!state.targetInput || wantsMulti) {
                if (e.ctrlKey || e.metaKey || e.shiftKey) state.multiMode = !!state.targetInput;
                toggle();
                return;
            }
            state.selected.clear();
            state.selected.add(im.id);
            onInsert();
        });

        // Long-press arms multi-select. Touch only needs ~450ms; the same
        // handler covers a held mouse button on desktop.
        let pressTimer = null;
        const startPress = () => {
            clearTimeout(pressTimer);
            pressTimer = setTimeout(() => {
                card.__ipkSkipClick = true;
                if (state.targetInput) state.multiMode = true;
                navigator.vibrate?.(15);
                toggle();
            }, 450);
        };
        const cancelPress = () => clearTimeout(pressTimer);
        pressCancels.add(cancelPress);
        card.addEventListener('touchstart', startPress, { passive: true });
        card.addEventListener('mousedown', startPress);
        for (const evt of ['touchend', 'touchmove', 'touchcancel', 'mouseup', 'mouseleave']) {
            card.addEventListener(evt, cancelPress, { passive: true });
        }
        card.addEventListener('contextmenu', (e) => {
            if (state.targetInput) e.preventDefault();
        });

        return card;
    }

    function describeInput(input) {
        if (!input) return '';
        const label = input.closest('label')?.textContent?.trim();
        if (label) return label.slice(0, 40);
        const aria = input.getAttribute('aria-label') || input.title || input.name || input.id;
        if (aria) return String(aria).slice(0, 40);
        const host = input.closest('[class*="extension"], [id]')?.id;
        return host ? String(host).slice(0, 40) : t('target.unknown');
    }

    /* ============================================================
     * Actions
     * ============================================================ */
    async function onNewPack() {
        const name = await promptText(t('prompt.newPack'), t('pack.newDefault'));
        if (!name) return;
        const p = { id: uid('pack'), name: name.trim(), created: Date.now(), updated: Date.now(), order: state.packs.length };
        await dbPutPack(p);
        await refreshPacks();
        state.activePackId = p.id;
        settings().lastPackId = p.id;
        saveSettings();
        await loadActiveImages();
        render();
    }

    async function onRenamePack() {
        const pack = await dbGetPack(state.activePackId);
        if (!pack) return;
        const name = await promptText(t('prompt.renamePack'), pack.name);
        if (!name) return;
        pack.name = name.trim();
        pack.updated = Date.now();
        await dbPutPack(pack);
        await refreshPacks();
        render();
    }

    async function onDeletePack() {
        const pack = await dbGetPack(state.activePackId);
        if (!pack) return;
        const ok = await confirmDialog(t('confirm.deletePack', { name: pack.name, count: state.images.length }));
        if (!ok) return;
        if (state.importJob?.packId === pack.id) {
            toast(t('toast.importBusy'), 'info');
            return;
        }
        await dbDeletePack(pack.id);
        releaseUrls();
        state.activePackId = '';
        state.selected.clear();
        await refreshPacks();
        await loadActiveImages();
        render();
        toast(t('toast.packDeleted'), 'success');
    }

    async function onImportFiles(fileList, inputEl) {
        const files = Array.from(fileList || []).filter((f) => /^image\//.test(f.type));
        if (inputEl) inputEl.value = '';
        if (state.importJob) {
            toast(t('toast.importBusy'), 'info');
            return;
        }
        if (!files.length) {
            toast(t('toast.noImages'), 'warning');
            return;
        }
        const s = settings();
        const d = state.dom;
        const job = { cancelled: false, packId: state.activePackId };
        state.importJob = job;
        const processor = importProcessor();
        let done = 0;
        let imported = 0;
        let records = [];
        const flush = async () => {
            if (!records.length) return;
            await dbPutImages(records);
            imported += records.length;
            records = [];
        };
        try {
            for (const f of files) {
                if (job.cancelled) break;
                d.status.textContent = t('status.importing', { done: ++done, total: files.length });
                // Also yield on browsers using the main-thread fallback.
                await new Promise((resolve) => idleTask(resolve));
                if (job.cancelled) break;
                try {
                    const p = await processor.process(f, s.maxSide, s.jpegQuality);
                    records.push({
                        id: uid('img'),
                        packId: job.packId,
                        name: f.name || 'image',
                        type: p.type,
                        size: p.blob.size,
                        w: p.w,
                        h: p.h,
                        added: Date.now() + done,
                        blob: p.blob,
                    });
                } catch (e) {
                    console.warn(`${LOG} import failed for ${f.name}`, e);
                }
                // Bound temporary Blob retention and commit progress as we go.
                if (records.length >= 8) await flush();
            }
            await flush();
            if (imported) {
                const pack = await dbGetPack(job.packId);
                if (pack) { pack.updated = Date.now(); await dbPutPack(pack); }
            }
            if (!job.cancelled && !state.modal.classList.contains('ipk_hidden') && state.activePackId === job.packId) {
                await loadActiveImages();
                render();
                if (!job.cancelled) d.status.textContent = t('status.imported', { count: imported });
            }
            toast(t(job.cancelled ? 'toast.importStopped' : 'toast.imported', { count: imported }), 'success');
        } catch (e) {
            console.error(`${LOG} import failed`, e);
            toast(t('err.import'), 'error');
        } finally {
            processor.close();
            state.importJob = null;
        }
    }

    /* ------------------------------------------------------------
     * Moving / copying images between packs.
     *
     * Importing the same folder into three packs is silly, so selected images
     * can be shovelled into another pack directly. "Move" just rewrites the
     * packId on the existing record — no re-encoding, no duplicate blob.
     * "Copy" clones the record under a fresh id, which does duplicate the blob
     * but keeps the two packs independent (deleting from one won't gut the
     * other, which is what people expect from a copy).
     * ------------------------------------------------------------ */
    async function onTransferSelected(copy) {
        if (!state.selected.size) return;
        const targetId = await pickPackDialog(copy ? t('prompt.copyTo') : t('prompt.moveTo'));
        if (!targetId) return;

        const ids = new Set(state.selected);
        const records = state.images.filter((im) => ids.has(im.id));
        if (!records.length) return;

        const out = [];
        let base = Date.now();
        for (const rec of records) {
            const full = rec.blob ? rec : await dbGetImage(rec.id);
            if (!full) continue;
            out.push(copy
                ? { ...full, id: uid('img'), packId: targetId, added: base++ }
                : { ...full, packId: targetId, added: base++ });
        }
        if (!out.length) return;

        await dbPutImages(out);
        const target = await dbGetPack(targetId);
        if (target) { target.updated = Date.now(); await dbPutPack(target); }

        if (!copy) {
            // The records moved out of the current pack — drop their cached
            // object URLs so the grid doesn't show ghosts.
            for (const id of ids) releaseUrl(id);
        }
        state.selected.clear();
        state.multiMode = false;
        await loadActiveImages();
        render();
        toast(t(copy ? 'toast.copied' : 'toast.moved', {
            count: out.length,
            name: target?.name || '',
        }), 'success');
    }

    /** Pack chooser. Built by hand rather than through ST's Popup: that API
     *  stringifies whatever it's handed, so passing an element rendered a
     *  literal "[object HTMLDivElement]". A plain list of buttons is also just
     *  nicer here — one tap picks the destination, no dropdown + confirm. */
    function pickPackDialog(title) {
        const others = state.packs.filter((p) => p.id !== state.activePackId);
        const NEW = '__ipk_new__';

        return new Promise((resolve) => {
            const back = document.createElement('div');
            back.className = 'ipk_pick_back';

            const box = document.createElement('div');
            box.className = 'ipk_pick_box';

            const head = document.createElement('div');
            head.className = 'ipk_pick_title';
            head.textContent = title;
            box.appendChild(head);

            const list = document.createElement('div');
            list.className = 'ipk_pick_list';

            let closed = false;
            const finish = (value) => {
                if (closed) return;
                closed = true;
                document.removeEventListener('keydown', onKey, true);
                back.remove();
                resolve(value);
            };
            const onKey = (e) => {
                if (e.key !== 'Escape') return;
                e.stopPropagation();   // don't let the picker modal close too
                finish('');
            };

            for (const p of others) {
                const row = document.createElement('div');
                row.className = 'ipk_pick_row';
                row.innerHTML = '<i class="fa-solid fa-folder"></i>';
                const label = document.createElement('span');
                label.textContent = p.name;
                row.appendChild(label);
                row.addEventListener('click', () => finish(p.id));
                list.appendChild(row);
            }

            const newRow = document.createElement('div');
            newRow.className = 'ipk_pick_row ipk_pick_new';
            newRow.innerHTML = '<i class="fa-solid fa-plus"></i>';
            const newLabel = document.createElement('span');
            newLabel.textContent = t('pack.createNew');
            newRow.appendChild(newLabel);
            newRow.addEventListener('click', () => finish(NEW));
            list.appendChild(newRow);

            box.appendChild(list);

            const cancel = document.createElement('div');
            cancel.className = 'ipk_btn ipk_pick_cancel';
            cancel.textContent = t('btn.cancel');
            cancel.addEventListener('click', () => finish(''));
            box.appendChild(cancel);

            back.appendChild(box);
            back.addEventListener('click', (e) => {
                if (e.target === back) finish('');
            });
            document.addEventListener('keydown', onKey, true);

            // Mount inside our own modal so it stacks above it correctly.
            (state.modal || document.body).appendChild(back);
        }).then(async (chosen) => {
            if (chosen !== NEW) return chosen;
            const name = await promptText(t('prompt.newPack'), t('pack.newDefault'));
            if (!name) return '';
            const p = {
                id: uid('pack'), name: name.trim(),
                created: Date.now(), updated: Date.now(), order: state.packs.length,
            };
            await dbPutPack(p);
            await refreshPacks();
            return p.id;
        });
    }

    async function onDeleteSelected() {
        if (!state.selected.size) return;
        const ok = await confirmDialog(t('confirm.deleteImages', { count: state.selected.size }));
        if (!ok) return;
        const ids = [...state.selected];
        await dbDeleteImages(ids);
        for (const id of ids) releaseUrl(id);
        state.selected.clear();
        await loadActiveImages();
        render();
    }

    async function onInsert() {
        if (state.inserting) return;
        const input = state.targetInput;
        if (!input) return;
        if (!document.contains(input)) {
            toast(t('err.inputGone'), 'error');
            closeModal();
            return;
        }
        if (!state.selected.size) {
            toast(t('toast.nothingSelected'), 'warning');
            return;
        }

        state.inserting = true;
        try {
            // Keep the on-screen order rather than click order — predictable.
            const ordered = state.images.filter((im) => state.selected.has(im.id));
            const files = [];
            for (const im of ordered) {
                const rec = im.blob ? im : await dbGetImage(im.id);
                if (rec?.blob) files.push(blobToFile(rec));
            }
            if (!files.length) return;

            const append = !!(state.dom.append?.checked && input.multiple);
            const ok = pushFilesToInput(input, files, append);
            if (!ok) return;

            toast(t('toast.inserted', { count: files.length }), 'success');
            closeModal();
        } finally {
            state.inserting = false;
        }
    }

    /** Open the picker bound to a specific file input. */
    async function openPicker(input) {
        const version = ++state.openVersion;
        state.targetInput = input;
        buildModal();
        if (!await refreshPacks()) return;
        if (version !== state.openVersion) return;
        await loadActiveImages(true);
        if (version !== state.openVersion) return;
        state.selected.clear();
        state.multiMode = false;
        openModal();
        render();
        if (!state.images.length) {
            state.dom.status.textContent = t('status.emptyPack');
        }
    }

    /** Open the manager with no target input (pure library management). */
    async function openManager() {
        const version = ++state.openVersion;
        state.targetInput = null;
        buildModal();
        if (!await refreshPacks()) return;
        if (version !== state.openVersion) return;
        await loadActiveImages(true);
        if (version !== state.openVersion) return;
        state.selected.clear();
        state.multiMode = false;
        openModal();
        render();
    }

    /* ============================================================
     * Small dialogs — use ST's popup when available, otherwise fall back to
     * the browser's own prompt/confirm so nothing breaks on older builds.
     * ============================================================ */
    async function promptText(title, defaultValue) {
        const c = ctx();
        try {
            if (c?.Popup && c?.POPUP_TYPE) {
                const res = await c.Popup.show.input(title, null, defaultValue ?? '');
                return res ? String(res) : '';
            }
            if (typeof c?.callGenericPopup === 'function' && c?.POPUP_TYPE?.INPUT !== undefined) {
                const res = await c.callGenericPopup(title, c.POPUP_TYPE.INPUT, defaultValue ?? '');
                return res ? String(res) : '';
            }
        } catch (e) { /* fall through */ }
        const res = window.prompt(title, defaultValue ?? '');
        return res ? String(res) : '';
    }

    async function confirmDialog(text) {
        const c = ctx();
        try {
            if (c?.Popup && c?.POPUP_TYPE) {
                const res = await c.Popup.show.confirm(text, null);
                return !!res;
            }
            if (typeof c?.callGenericPopup === 'function' && c?.POPUP_TYPE?.CONFIRM !== undefined) {
                const res = await c.callGenericPopup(text, c.POPUP_TYPE.CONFIRM);
                return !!res;
            }
        } catch (e) { /* fall through */ }
        return window.confirm(text);
    }

    /* ============================================================
     * Settings panel (Extensions tab)
     *
     * This is the extension's only permanent entry point. There is no wand
     * menu item: the wand is for things you fire off mid-chat, while packs are
     * pushed into a field from the button that sits on the field itself, so an
     * extra row in an already crowded menu bought nothing. The manager is
     * still reachable from here, from /image-packs and from window.STImagePacks.
     * ============================================================ */
    function addSettingsPanel() {
        const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
        if (!host || document.getElementById('ipk_settings')) return !!host;

        const s = settings();
        const wrap = document.createElement('div');
        wrap.id = 'ipk_settings';
        // The drawer title stays in English on purpose — it's the extension's
        // name in the Extensions list, same as every other entry there.
        wrap.className = 'ipk-settings';
        wrap.innerHTML = `
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b><span class="ipk-settings__mark" data-ipk-icon></span> Image Packs</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="ipk-settings__card">
                        <p class="ipk-settings__intro" data-i18n="set.intro"></p>

                        <button type="button" class="ipk-settings__primary" id="ipk_set_open">
                            <span class="ipk-settings__mark" data-ipk-icon></span>
                            <span data-i18n="set.openManager"></span>
                        </button>

                        <h4 class="ipk-settings__heading" data-i18n="set.sectionButtons"></h4>

                        <label class="ipk-settings__row" for="ipk_set_enabled">
                            <span class="ipk-settings__text">
                                <span class="ipk-settings__label" data-i18n="set.enabled"></span>
                            </span>
                            <input type="checkbox" id="ipk_set_enabled">
                        </label>

                        <label class="ipk-settings__row" for="ipk_set_buttons">
                            <span class="ipk-settings__text">
                                <span class="ipk-settings__label" data-i18n="set.showButtons"></span>
                            </span>
                            <input type="checkbox" id="ipk_set_buttons">
                        </label>

                        <div class="ipk-settings__row ipk-settings__row--col">
                            <label class="ipk-settings__text" for="ipk_set_reveal">
                                <span class="ipk-settings__label" data-i18n="set.revealMode"></span>
                                <span class="ipk-settings__desc" data-i18n="set.revealHint"></span>
                            </label>
                            <select id="ipk_set_reveal" class="text_pole">
                                <option value="auto" data-i18n="set.reveal.auto"></option>
                                <option value="tap" data-i18n="set.reveal.tap"></option>
                                <option value="always" data-i18n="set.reveal.always"></option>
                            </select>
                        </div>

                        <h4 class="ipk-settings__heading" data-i18n="set.sectionLibrary"></h4>

                        <label class="ipk-settings__row" for="ipk_set_remember">
                            <span class="ipk-settings__text">
                                <span class="ipk-settings__label" data-i18n="set.rememberPack"></span>
                            </span>
                            <input type="checkbox" id="ipk_set_remember">
                        </label>

                        <div class="ipk-settings__row ipk-settings__row--col">
                            <label class="ipk-settings__text" for="ipk_set_maxside">
                                <span class="ipk-settings__label" data-i18n="set.maxSide"></span>
                                <span class="ipk-settings__desc" data-i18n="set.maxSideHint"></span>
                            </label>
                            <input type="number" id="ipk_set_maxside" class="text_pole" min="0" max="4096" step="128">
                        </div>

                        <h4 class="ipk-settings__heading" data-i18n="backup.title"></h4>
                        <label class="ipk-settings__row"><span data-i18n="server.title"></span><input type="checkbox" id="ipk_server"></label>
                        <p class="ipk-settings__desc" data-i18n="server.hint"></p>
                        <p role="status" id="ipk_server_status"></p>
                        <button type="button" class="ipk-settings__primary" id="ipk_sync" data-i18n="server.sync"></button>
                        <a href="${serverPath}" download="${serverName}" data-i18n="server.download"></a>
                        <p class="ipk-settings__desc" data-i18n="backup.hint"></p>
                        <button type="button" class="ipk-settings__primary" id="ipk_backup" data-i18n="backup.save"></button>
                        <button type="button" class="ipk-settings__primary" id="ipk_restore" data-i18n="backup.restore"></button>
                        <input type="file" hidden accept=".ipk" id="ipk_archive">
                        <p class="ipk-settings__foot" data-i18n="set.help"></p>
                    </div>
                </div>
            </div>`;
        host.appendChild(wrap);
        paintIcons(wrap);
        i18nApplyDom(wrap);

        const enabled = wrap.querySelector('#ipk_set_enabled');
        const buttons = wrap.querySelector('#ipk_set_buttons');
        const remember = wrap.querySelector('#ipk_set_remember');
        const maxSide = wrap.querySelector('#ipk_set_maxside');
        const reveal = wrap.querySelector('#ipk_set_reveal');

        enabled.checked = !!s.enabled;
        buttons.checked = !!s.showButtons;
        remember.checked = !!s.rememberLastPack;
        maxSide.value = s.maxSide;
        reveal.value = s.revealMode || 'auto';

        reveal.addEventListener('change', () => {
            settings().revealMode = reveal.value;
            saveSettings();
            applyEnabled();
        });

        enabled.addEventListener('change', () => {
            settings().enabled = enabled.checked;
            saveSettings();
            applyEnabled();
        });
        buttons.addEventListener('change', () => {
            settings().showButtons = buttons.checked;
            saveSettings();
            applyEnabled();
        });
        remember.addEventListener('change', () => {
            settings().rememberLastPack = remember.checked;
            saveSettings();
        });
        maxSide.addEventListener('change', () => {
            const v = Math.max(0, Math.min(4096, Number(maxSide.value) || 0));
            maxSide.value = v;
            settings().maxSide = v;
            saveSettings();
        });
        wrap.querySelector('#ipk_set_open').addEventListener('click', openManager);
        const server = wrap.querySelector('#ipk_server');
        const sync = wrap.querySelector('#ipk_sync');
        server.checked = !!s.serverBackup;
        sync.disabled = !server.checked;
        showBackupStatus(backupStatus);
        server.addEventListener('change', () => {
            settings().serverBackup = server.checked;
            saveSettings();
            sync.disabled = !server.checked;
            queueBackup();
        });
        sync.addEventListener('click', () => queueBackup(true));
        const backup = wrap.querySelector('#ipk_backup');
        const restore = wrap.querySelector('#ipk_restore');
        const archive = wrap.querySelector('#ipk_archive');
        async function runBackup(file) {
            await backupQueue;
            if (state.importJob) return toast(t('backup.busy'), 'warning');
            backup.disabled = restore.disabled = true;
            try {
                if (file) await restoreBackup(file);
                else await downloadBackup();
            } catch (error) {
                console.error(`${LOG} backup failed`, error);
                toast(t(file ? 'backup.restoreError' : 'backup.saveError'), 'error');
            } finally {
                backup.disabled = restore.disabled = false;
            }
        }
        backup.addEventListener('click', () => runBackup());
        restore.addEventListener('click', () => archive.click());
        archive.addEventListener('change', () => {
            const file = archive.files[0];
            archive.value = '';
            if (file) runBackup(file);
        });
        return true;
    }

    function applyEnabled() {
        const s = settings();
        if (s.enabled && s.showButtons) {
            scanInputs(document);
            startObserver();
            applyRevealClasses();
        } else {
            stopObserver();
            closeModal();
            removeAllButtons();
            document.body.classList.remove('ipk_reveal_mode', REVEAL_CLASS);
            removeFab();
        }
    }

    /* ============================================================
     * Boot
     * ============================================================ */
    async function init() {
        if (state.initialized) return;
        state.initialized = true;

        await i18nLoad();
        console.log(`${LOG} i18n locale: ${I18N_LANG}`);

        settings(); // materialize defaults
        if (settings().serverBackup) queueBackup();

        // The Extensions panel may not exist yet — retry briefly.
        let tries = 0;
        const timer = setInterval(() => {
            tries++;
            if (addSettingsPanel() || tries > 40) clearInterval(timer);
        }, 500);
        addSettingsPanel();

        applyEnabled();

        // Slash command: /image-packs (alias /ipk)
        try {
            const c = ctx();
            const { SlashCommandParser, SlashCommand } = c || {};
            if (SlashCommandParser && SlashCommand) {
                SlashCommandParser.addCommandObject(SlashCommand.fromProps({
                    name: 'image-packs',
                    aliases: ['ipk'],
                    callback: () => { openManager(); return ''; },
                    helpString: t('slash.help'),
                }));
            }
        } catch (e) { /* optional */ }

        // Public API — lets other extensions/STscript push pack images too.
        window.STImagePacks = {
            openManager,
            openPicker,
            pushFilesToInput,
            listPacks: dbGetAllPacks,
            listImages: dbGetImages,
            rescan: () => scanInputs(document),
        };

        console.log(`${LOG} ready`);
    }

    if (window.jQuery) {
        window.jQuery(async () => {
            try { await init(); } catch (e) { console.error(`${LOG} init failed`, e); }
        });
    } else {
        document.addEventListener('DOMContentLoaded', () => {
            init().catch((e) => console.error(`${LOG} init failed`, e));
        });
    }
})();
