'use strict';

try {
    require('dotenv').config();
} catch (_) {
    // На Render переменные окружения задаются напрямую в панели сервиса
}

const crypto = require('crypto');
const path = require('path');
const express = require('express');
const { Pool } = require('pg');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

const PORT = Number(process.env.PORT) || 3000;
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || 'https://brainaero.onrender.com/').trim();
const WEBHOOK_SECRET = String(process.env.WEBHOOK_SECRET || '').trim();

const PRIMARY_RAW_BASE = 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/';
const EXTRA_RAW_BASE = 'https://raw.githubusercontent.com/forerer-afk/brainroterX/main/';

const ADMIN_TG_IDS = new Set(
    String(process.env.ADMIN_TG_ID || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
);
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || '').trim();

/* ================= НОРМАЛИЗАЦИЯ URL И СБОРКА ПУТЕЙ КАРТИНОК ================= */

function normalizeAssetUrl(rawUrl, fallbackUrl = '') {
    let val = String(rawUrl ?? '').trim();
    if (!val) return fallbackUrl;

    if (val.startsWith('//')) {
        val = 'https:' + val;
    }

    const blobMatch = val.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+?)(?:\?.*)?$/i);
    if (blobMatch) {
        const [, owner, repo, branch, filePath] = blobMatch;
        val = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
    } else {
        val = val.replace(/\?raw=true$/i, '');
    }

    try {
        const parsed = new URL(val);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            return fallbackUrl;
        }
        return parsed.toString();
    } catch {
        return fallbackUrl;
    }
}

function joinAssetUrl(baseUrl, relativePath) {
    const cleanBase = normalizeAssetUrl(baseUrl, PRIMARY_RAW_BASE).replace(/\/+$/, '');
    const cleanRel = String(relativePath ?? '')
        .trim()
        .replace(/^\/+/, '');

    if (!cleanRel) return `${cleanBase}/`;

    const encodedSegments = cleanRel
        .split('/')
        .filter(Boolean)
        .map(seg => {
            try {
                const decoded = decodeURIComponent(seg);
                return encodeURIComponent(decoded);
            } catch {
                return encodeURIComponent(seg);
            }
        });

    return `${cleanBase}/${encodedSegments.join('/')}`;
}

function resolveAssetUrl(inputUrlOrRel, fallbackRel = '', baseUrl = PRIMARY_RAW_BASE) {
    const raw = String(inputUrlOrRel ?? '').trim();
    const fallback = fallbackRel ? joinAssetUrl(baseUrl, fallbackRel) : '';

    if (!raw) return fallback;

    if (/^https?:\/\//i.test(raw) || raw.startsWith('//') || raw.includes('github.com/')) {
        return normalizeAssetUrl(raw, fallback);
    }

    return joinAssetUrl(baseUrl, raw);
}

function getAssetBases(settings = {}) {
    const primaryBase = normalizeAssetUrl(
        settings.assetsBaseUrl || process.env.ASSETS_BASE_URL || PRIMARY_RAW_BASE,
        PRIMARY_RAW_BASE
    ).replace(/\/?$/, '/');

    const extraBase = normalizeAssetUrl(
        settings.extraAssetsBaseUrl || process.env.EXTRA_ASSETS_BASE_URL || EXTRA_RAW_BASE,
        EXTRA_RAW_BASE
    ).replace(/\/?$/, '/');

    return { primaryBase, extraBase };
}

function normalizeBestDrop(bestDrop, primaryBase) {
    if (!bestDrop || typeof bestDrop !== 'object') return null;
    return {
        ...bestDrop,
        img: resolveAssetUrl(
            bestDrop.img,
            bestDrop.name ? `Brainrots/${bestDrop.name}.webp` : 'Coin.png',
            primaryBase
        )
    };
}

/* ================= КАТАЛОГИ ================= */

const RAW_BRAINROTS = [
    { id: 'tang_tang_keletang', name: 'Tang Tang Keletang', price: 15, fileName: 'Tang Tang Keletang.webp' },
    { id: 'la_grande_combination', name: 'La Grande Combination', price: 35, fileName: 'La Grande Combination.webp' },
    { id: 'garama_and_madundung', name: 'Garama and Madundung', price: 75, fileName: 'Garama and Madundung.webp' },
    { id: 'nuclearo_dinasauro', name: 'Nuclearo Dinasauro', price: 140, fileName: 'Nuclearo Dinasauro.webp' },
    { id: 'kraken', name: 'Kraken', price: 260, fileName: 'Kraken.webp' },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 520, fileName: 'Dragon Cannelloni.webp' }
];

const RAW_CASES = [
    { id: 'free_tg', name: 'За подписку ТГК', type: 'free_tg', price: 0, fileName: 'tgk.png', barColor: '#22c55e', rewards: [2, 3, 4, 5, 6, 7, 8] },
    { id: 'free_nick', name: 'За тег в нике', type: 'free_nick', price: 0, fileName: 'username.png', barColor: '#38bdf8', rewards: [2, 3, 4, 5, 6, 7, 8] },
    { id: 'basic', name: 'Базовый', type: 'paid', price: 20, fileName: 'basic.png', barColor: '#22c55e', poolIds: ['tang_tang_keletang', 'la_grande_combination', 'garama_and_madundung'] },
    { id: 'autumn', name: 'Осенний', type: 'paid', price: 50, fileName: 'autumn.png', barColor: '#f97316', poolIds: ['la_grande_combination', 'garama_and_madundung', 'nuclearo_dinasauro'] },
    { id: 'money', name: 'Денежный', type: 'paid', price: 100, fileName: 'money.png', barColor: '#eab308', poolIds: ['garama_and_madundung', 'nuclearo_dinasauro', 'kraken'] },
    { id: 'royal', name: 'Королевский', type: 'paid', price: 200, fileName: 'royal.png', barColor: '#a855f7', poolIds: ['nuclearo_dinasauro', 'kraken', 'dragon_cannelloni'] },
    { id: 'winter', name: 'Зимний', type: 'paid', price: 350, fileName: 'winter.png', barColor: '#f43f5e', poolIds: ['garama_and_madundung', 'nuclearo_dinasauro', 'kraken', 'dragon_cannelloni'] }
];

const RAW_DEPOSIT_CATALOG = [
    { id: 'dep_tang', name: 'Tang Tang Keletang', price: 15, fileName: 'Tang Tang Keletang.webp' },
    { id: 'dep_grande', name: 'La Grande Combination', price: 35, fileName: 'La Grande Combination.webp' },
    { id: 'dep_garama', name: 'Garama and Madundung', price: 75, fileName: 'Garama and Madundung.webp' },
    { id: 'dep_nuclearo', name: 'Nuclearo Dinasauro', price: 140, fileName: 'Nuclearo Dinasauro.webp' },
    { id: 'dep_kraken', name: 'Kraken', price: 260, fileName: 'Kraken.webp' },
    { id: 'dep_dragon', name: 'Dragon Cannelloni', price: 520, fileName: 'Dragon Cannelloni.webp' }
];

const WITHDRAWABLE_IDS = new Set([
    'garama_and_madundung',
    'nuclearo_dinasauro',
    'kraken',
    'dragon_cannelloni'
]);

function buildCatalogs(primaryBase) {
    const brainrots = RAW_BRAINROTS.map(b => ({
        id: b.id,
        name: b.name,
        price: Number(b.price) || 0,
        img: resolveAssetUrl(b.img, `Brainrots/${b.fileName || `${b.name}.webp`}`, primaryBase)
    }));

    const byId = new Map(brainrots.map(b => [b.id, b]));

    const cases = RAW_CASES.map(c => ({
        ...c,
        price: Number(c.price) || 0,
        img: resolveAssetUrl(c.img, `cases/${c.fileName || `${c.id}.png`}`, primaryBase),
        poolIds: Array.isArray(c.poolIds) ? c.poolIds.filter(id => byId.has(id)) : []
    }));

    const depositCatalog = RAW_DEPOSIT_CATALOG.map(d => ({
        id: d.id,
        name: d.name,
        price: Number(d.price) || 0,
        img: resolveAssetUrl(d.img, `Brainrots/${d.fileName || `${d.name}.webp`}`, primaryBase)
    }));

    return { brainrots, byId, cases, depositCatalog };
}

/* ================= ПОДКЛЮЧЕНИЕ К POSTGRESQL (NEON) ================= */

function buildPgSslConfig(connStr) {
    const hasSslMode = /sslmode=/i.test(connStr);
    const hasLibpqCompat = /uselibpqcompat=/i.test(connStr);
    if (!hasSslMode || hasLibpqCompat) {
        return { rejectUnauthorized: false };
    }
    return { rejectUnauthorized: true };
}

if (!DATABASE_URL) {
    console.error('[FATAL] DATABASE_URL is not configured');
    process.exit(1);
}

const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: buildPgSslConfig(DATABASE_URL),
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000
});

let appSettings = {
    minDepositForWithdraw: Number(process.env.MIN_DEPOSIT_FOR_WITHDRAW) || 41,
    rtpFactor: Number(process.env.RTP_FACTOR) || 0.94,
    maxUpgradeChance: Number(process.env.MAX_UPGRADE_CHANCE) || 75,
    caseMinDropRatio: Number(process.env.CASE_MIN_DROP_RATIO) || 0.48,
    caseProfitChance: Number(process.env.CASE_PROFIT_CHANCE) || 0.42,
    freeCaseCooldownMs: Number(process.env.FREE_CASE_COOLDOWN_MS) || 86400000,
    requiredChannelUsername: String(process.env.REQUIRED_CHANNEL_USERNAME || '@BrainrotAero'),
    requiredNickTag: String(process.env.REQUIRED_NICK_TAG || '@BrainrotAero'),
    assetsBaseUrl: process.env.ASSETS_BASE_URL || PRIMARY_RAW_BASE,
    extraAssetsBaseUrl: process.env.EXTRA_ASSETS_BASE_URL || EXTRA_RAW_BASE,
    coinImg: process.env.COIN_IMG_URL || '',
    logoImg: process.env.LOGO_IMG_URL || '',
    arrowImg: process.env.ARROW_IMG_URL || '',
    bgImg: process.env.BG_IMG_URL || '',
    withdrawalsEnabled: true
};

async function initDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            tg_id BIGINT PRIMARY KEY,
            username TEXT NOT NULL DEFAULT '',
            first_name TEXT NOT NULL DEFAULT '',
            photo_url TEXT NOT NULL DEFAULT '',
            balance BIGINT NOT NULL DEFAULT 0,
            total_deposited BIGINT NOT NULL DEFAULT 0,
            has_qualifying_deposit BOOLEAN NOT NULL DEFAULT FALSE,
            inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
            best_drop JSONB,
            next_tg_case_at BIGINT NOT NULL DEFAULT 0,
            next_nick_case_at BIGINT NOT NULL DEFAULT 0,
            last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS has_qualifying_deposit BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_tg_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_nick_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
        ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

        CREATE TABLE IF NOT EXISTS deposits (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL REFERENCES users(tg_id) ON DELETE CASCADE,
            username TEXT NOT NULL DEFAULT '',
            roblox_nick TEXT NOT NULL DEFAULT '',
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            total_coins BIGINT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending_operator',
            operator_target_nick TEXT NOT NULL DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS withdrawals (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL REFERENCES users(tg_id) ON DELETE CASCADE,
            username TEXT NOT NULL DEFAULT '',
            roblox_nick TEXT NOT NULL DEFAULT '',
            uid TEXT NOT NULL DEFAULT '',
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            brainrot_name TEXT NOT NULL DEFAULT '',
            brainrot_price BIGINT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'queued',
            operator_target_nick TEXT NOT NULL DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS promos (
            code TEXT PRIMARY KEY,
            reward_coins BIGINT NOT NULL DEFAULT 0,
            max_uses INT NOT NULL DEFAULT 1,
            used_count INT NOT NULL DEFAULT 0,
            used_by JSONB NOT NULL DEFAULT '[]'::jsonb,
            created_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS app_config (
            key TEXT PRIMARY KEY,
            value JSONB NOT NULL DEFAULT '{}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    const cfgRow = await pool.query(`SELECT value FROM app_config WHERE key = 'settings'`);
    if (cfgRow.rows[0]?.value && typeof cfgRow.rows[0].value === 'object') {
        appSettings = { ...appSettings, ...cfgRow.rows[0].value };
    }
}

/* ================= TELEGRAM AUTH & BOT ================= */

function verifyTelegramInitData(initData) {
    if (!BOT_TOKEN || !initData || typeof initData !== 'string') return null;
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;

    const authDate = Number(params.get('auth_date') || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!authDate || Math.abs(nowSec - authDate) > 86400) return null;

    const pairs = [];
    for (const [k, v] of params.entries()) {
        if (k !== 'hash') pairs.push(`${k}=${v}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    const a = Buffer.from(hash, 'utf8');
    const b = Buffer.from(computedHash, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    let user = null;
    try {
        user = JSON.parse(params.get('user') || 'null');
    } catch {
        return null;
    }
    if (!user || !user.id) return null;
    return user;
}

async function authMiddleware(req, res, next) {
    try {
        const initData = String(req.header('x-telegram-init-data') || '').trim();
        const tgUser = verifyTelegramInitData(initData);
        if (!tgUser) {
            return res.status(401).json({ ok: false, error: 'Недействительная сессия Telegram WebApp' });
        }

        const tgId = Number(tgUser.id);
        const username = String(tgUser.username || tgUser.first_name || `id${tgId}`).replace(/^@/, '');
        const firstName = String(tgUser.first_name || '').slice(0, 120);
        const photoUrl = normalizeAssetUrl(tgUser.photo_url || '', '');

        await pool.query(
            `INSERT INTO users (tg_id, username, first_name, photo_url, last_seen_at, updated_at)
             VALUES ($1, $2, $3, $4, NOW(), NOW())
             ON CONFLICT (tg_id) DO UPDATE SET
                username = EXCLUDED.username,
                first_name = EXCLUDED.first_name,
                photo_url = CASE WHEN EXCLUDED.photo_url <> '' THEN EXCLUDED.photo_url ELSE users.photo_url END,
                last_seen_at = NOW(),
                updated_at = NOW()`,
            [tgId, username, firstName, photoUrl]
        );

        req.tgUser = tgUser;
        req.tgId = tgId;
        req.isAdmin = ADMIN_TG_IDS.has(String(tgId));
        next();
    } catch (err) {
        console.error('[AUTH ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка авторизации' });
    }
}

async function sendTelegramMessage(chatId, text) {
    if (!BOT_TOKEN || !chatId) return;
    try {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text }),
            signal: AbortSignal.timeout(5000)
        });
    } catch (err) {
        console.error('[TG SEND ERROR]', err.message);
    }
}

/* ================= ПОСТРОЕНИЕ СОСТОЯНИЯ И КОНФИГА ================= */

function buildPublicConfig() {
    const { primaryBase, extraBase } = getAssetBases(appSettings);
    const { brainrots, cases, depositCatalog } = buildCatalogs(primaryBase);

    return {
        minDepositForWithdraw: Number(appSettings.minDepositForWithdraw) || 41,
        rtpFactor: Number(appSettings.rtpFactor) || 0.94,
        maxUpgradeChance: Number(appSettings.maxUpgradeChance) || 75,
        caseMinDropRatio: Number(appSettings.caseMinDropRatio) || 0.48,
        caseProfitChance: Number(appSettings.caseProfitChance) || 0.42,
        freeCaseCooldownMs: Number(appSettings.freeCaseCooldownMs) || 86400000,
        requiredChannelUsername: String(appSettings.requiredChannelUsername || '@BrainrotAero'),
        requiredNickTag: String(appSettings.requiredNickTag || '@BrainrotAero'),
        assetsBaseUrl: primaryBase,
        extraAssetsBaseUrl: extraBase,
        coinImg: resolveAssetUrl(appSettings.coinImg || process.env.COIN_IMG_URL, 'Coin.png', primaryBase),
        logoImg: resolveAssetUrl(appSettings.logoImg || process.env.LOGO_IMG_URL, 'Logo.png', primaryBase),
        arrowImg: resolveAssetUrl(appSettings.arrowImg || process.env.ARROW_IMG_URL, 'Strelka.png', primaryBase),
        bgImg: resolveAssetUrl(appSettings.bgImg || process.env.BG_IMG_URL, 'Phon.png', primaryBase),
        brainrots,
        cases,
        depositCatalog,
        withdrawableIds: Array.from(WITHDRAWABLE_IDS)
    };
}

async function buildUserStatePayload(tgId, isAdmin = false) {
    const { primaryBase } = getAssetBases(appSettings);
    const uRes = await pool.query(`SELECT * FROM users WHERE tg_id = $1`, [tgId]);
    const u = uRes.rows[0];

    const wRes = await pool.query(
        `SELECT * FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`
    );
    const queueAll = wRes.rows || [];
    const queueLength = queueAll.length;

    const myRequests = queueAll
        .map((row, idx) => ({
            id: row.id,
            uid: row.uid,
            items: Array.isArray(row.items) ? row.items : [],
            brainrotName: row.brainrot_name,
            brainrotPrice: Number(row.brainrot_price) || 0,
            robloxNick: row.roblox_nick,
            status: row.status,
            operatorTargetNick: row.operator_target_nick,
            tradeExpiresAt: Number(row.trade_expires_at) || 0,
            position: idx + 1,
            tgId: Number(row.tg_id)
        }))
        .filter(item => item.tgId === Number(tgId));

    const onlineRes = await pool.query(
        `SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen_at >= NOW() - INTERVAL '5 minutes'`
    );
    const onlineCount = Number(onlineRes.rows[0]?.cnt) || 1;

    const totalDeposited = Number(u?.total_deposited) || 0;
    const minDep = Number(appSettings.minDepositForWithdraw) || 41;
    const canWithdrawByDeposit = Boolean(u?.has_qualifying_deposit && totalDeposited >= minDep);

    return {
        ok: true,
        balance: Number(u?.balance) || 0,
        totalDeposited,
        canWithdrawByDeposit,
        photoUrl: normalizeAssetUrl(u?.photo_url || '', ''),
        inventory: Array.isArray(u?.inventory) ? u.inventory : [],
        bestDrop: normalizeBestDrop(u?.best_drop, primaryBase),
        nextTgCaseAt: Number(u?.next_tg_case_at) || 0,
        nextNickCaseAt: Number(u?.next_nick_case_at) || 0,
        onlineCount,
        isAdmin: Boolean(isAdmin),
        withdrawalsEnabled: Boolean(appSettings.withdrawalsEnabled),
        myRequests,
        queueLength
    };
}

function updateBestDropIfBetter(currentBest, candidate, primaryBase) {
    if (!candidate || candidate.isCoin) return currentBest;
    const normalizedCandidate = normalizeBestDrop({
        id: candidate.id,
        name: candidate.name,
        price: Number(candidate.price) || 0,
        img: candidate.img
    }, primaryBase);
    if (!currentBest || Number(normalizedCandidate.price) > Number(currentBest.price || 0)) {
        return normalizedCandidate;
    }
    return normalizeBestDrop(currentBest, primaryBase);
}

/* ================= ПУБЛИЧНЫЕ И ИГРОВЫЕ МАРШРУТЫ ================= */

app.get('/healthz', (_req, res) => res.status(200).json({ ok: true }));

app.get('/api/public-config', (_req, res) => {
    res.json(buildPublicConfig());
});

app.get('/api/state', authMiddleware, async (req, res) => {
    try {
        const payload = await buildUserStatePayload(req.tgId, req.isAdmin);
        res.json(payload);
    } catch (err) {
        console.error('[STATE ERROR]', err);
        res.status(500).json({ ok: false, error: 'Не удалось загрузить состояние игрока' });
    }
});

app.post('/api/inventory/sell', authMiddleware, async (req, res) => {
    const uid = String(req.body?.uid || '').trim();
    if (!uid) return res.status(400).json({ ok: false, error: 'Не указан предмет' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [req.tgId]);
        const u = uRes.rows[0];
        const inv = Array.isArray(u?.inventory) ? [...u.inventory] : [];
        const idx = inv.findIndex(item => item.uid === uid);
        if (idx === -1) {
            await client.query('ROLLBACK');
            return res.status(404).json({ ok: false, error: 'Предмет не найден в инвентаре' });
        }

        const { primaryBase } = getAssetBases(appSettings);
        const { byId } = buildCatalogs(primaryBase);
        const entry = inv[idx];
        const itemDef = byId.get(entry.brainrotId);
        const gained = Number(itemDef?.price) || 0;
        inv.splice(idx, 1);

        await client.query(
            `UPDATE users SET inventory = $1::jsonb, balance = balance + $2, updated_at = NOW() WHERE tg_id = $3`,
            [JSON.stringify(inv), gained, req.tgId]
        );
        await client.query('COMMIT');

        const statePayload = await buildUserStatePayload(req.tgId, req.isAdmin);
        res.json({ ...statePayload, gained });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[SELL ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка продажи предмета' });
    } finally {
        client.release();
    }
});

app.post('/api/inventory/sell-all', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [req.tgId]);
        const u = uRes.rows[0];
        const inv = Array.isArray(u?.inventory) ? [...u.inventory] : [];

        const qRes = await client.query(
            `SELECT uid, items FROM withdrawals WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')`,
            [req.tgId]
        );
        const lockedUids = new Set();
        for (const r of qRes.rows) {
            if (r.uid) lockedUids.add(String(r.uid));
            if (Array.isArray(r.items)) r.items.forEach(it => it?.uid && lockedUids.add(String(it.uid)));
        }

        const { primaryBase } = getAssetBases(appSettings);
        const { byId } = buildCatalogs(primaryBase);

        let gained = 0;
        const remaining = [];
        for (const entry of inv) {
            if (lockedUids.has(String(entry.uid))) {
                remaining.push(entry);
                continue;
            }
            const def = byId.get(entry.brainrotId);
            gained += Number(def?.price) || 0;
        }

        await client.query(
            `UPDATE users SET inventory = $1::jsonb, balance = balance + $2, updated_at = NOW() WHERE tg_id = $3`,
            [JSON.stringify(remaining), gained, req.tgId]
        );
        await client.query('COMMIT');

        const statePayload = await buildUserStatePayload(req.tgId, req.isAdmin);
        res.json({ ...statePayload, gained });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[SELL ALL ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка массовой продажи' });
    } finally {
        client.release();
    }
});

app.post('/api/upgrade', authMiddleware, async (req, res) => {
    const sourceUid = String(req.body?.sourceUid || '').trim();
    const targetBrainrotId = String(req.body?.targetBrainrotId || '').trim();
    if (!sourceUid || !targetBrainrotId) {
        return res.status(400).json({ ok: false, error: 'Не выбраны исходный или целевой предмет' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [req.tgId]);
        const u = uRes.rows[0];
        const inv = Array.isArray(u?.inventory) ? [...u.inventory] : [];
        const srcIdx = inv.findIndex(i => i.uid === sourceUid);
        if (srcIdx === -1) {
            await client.query('ROLLBACK');
            return res.status(404).json({ ok: false, error: 'Исходный предмет не найден' });
        }

        const { primaryBase } = getAssetBases(appSettings);
        const { byId } = buildCatalogs(primaryBase);
        const srcEntry = inv[srcIdx];
        const srcItem = byId.get(srcEntry.brainrotId);
        const tgtItem = byId.get(targetBrainrotId);

        if (!srcItem || !tgtItem || tgtItem.price <= srcItem.price) {
            await client.query('ROLLBACK');
            return res.status(400).json({ ok: false, error: 'Некорректная цель апгрейда' });
        }

        const rtpFactor = Number(appSettings.rtpFactor) || 0.94;
        const maxChance = Number(appSettings.maxUpgradeChance) || 75;
        const chance = Math.max(1, Math.min(maxChance, Number(((srcItem.price / tgtItem.price) * rtpFactor * 100).toFixed(2))));
        const roll = Math.random() * 100;
        const win = roll < chance;

        const winArcDeg = (chance / 100) * 360;
        const stopDeg = win
            ? Number((Math.random() * Math.max(1, winArcDeg - 2)).toFixed(2))
            : Number((Math.min(359, winArcDeg + 2) + Math.random() * Math.max(1, 358 - winArcDeg)).toFixed(2));

        let nextBestDrop = u.best_drop;
        if (win) {
            inv.splice(srcIdx, 1, {
                uid: `br_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
                brainrotId: tgtItem.id,
                withdrawableEligible: Boolean(u.has_qualifying_deposit)
            });
            nextBestDrop = updateBestDropIfBetter(nextBestDrop, tgtItem, primaryBase);
        } else {
            inv.splice(srcIdx, 1);
        }

        await client.query(
            `UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
            [JSON.stringify(inv), nextBestDrop ? JSON.stringify(nextBestDrop) : null, req.tgId]
        );
        await client.query('COMMIT');

        const statePayload = await buildUserStatePayload(req.tgId, req.isAdmin);
        res.json({ ...statePayload, win, chance, stopDeg });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[UPGRADE ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка апгрейда' });
    } finally {
        client.release();
    }
});

app.post('/api/cases/open', authMiddleware, async (req, res) => {
    const caseId = String(req.body?.caseId || '').trim();
    const mult = Math.max(1, Math.min(10, Number(req.body?.mult) || 1));

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [req.tgId]);
        const u = uRes.rows[0];

        const { primaryBase } = getAssetBases(appSettings);
        const { byId, cases } = buildCatalogs(primaryBase);
        const caseObj = cases.find(c => c.id === caseId);
        if (!caseObj) {
            await client.query('ROLLBACK');
            return res.status(404).json({ ok: false, error: 'Кейс не найден' });
        }

        const isFree = caseObj.type === 'free_tg' || caseObj.type === 'free_nick';
        const nowMs = Date.now();
        const cooldownMs = Number(appSettings.freeCaseCooldownMs) || 86400000;

        if (isFree) {
            const nextAt = caseObj.type === 'free_tg' ? Number(u.next_tg_case_at || 0) : Number(u.next_nick_case_at || 0);
            if (nextAt > nowMs) {
                await client.query('ROLLBACK');
                return res.status(429).json({ ok: false, error: 'Бесплатный кейс ещё на перезарядке' });
            }

            const rewards = Array.isArray(caseObj.rewards) && caseObj.rewards.length ? caseObj.rewards : [2, 3, 4, 5];
            const rewardCoins = Number(rewards[Math.floor(Math.random() * rewards.length)]) || 2;
            const nextTs = nowMs + cooldownMs;

            await client.query(
                `UPDATE users
                 SET balance = balance + $1,
                     next_tg_case_at = CASE WHEN $2 = 'free_tg' THEN $3 ELSE next_tg_case_at END,
                     next_nick_case_at = CASE WHEN $2 = 'free_nick' THEN $3 ELSE next_nick_case_at END,
                     updated_at = NOW()
                 WHERE tg_id = $4`,
                [rewardCoins, caseObj.type, nextTs, req.tgId]
            );
            await client.query('COMMIT');

            const statePayload = await buildUserStatePayload(req.tgId, req.isAdmin);
            return res.json({
                ...statePayload,
                isFreeCoinDrop: true,
                rewardCoins,
                drops: [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }]
            });
        }

        const totalCost = Number(caseObj.price) * mult;
        const curBalance = Number(u.balance) || 0;
        const inv = Array.isArray(u.inventory) ? [...u.inventory] : [];

        if (curBalance < totalCost) {
            await client.query('ROLLBACK');
            return res.status(400).json({ ok: false, error: 'Недостаточно монет' });
        }
        if (inv.length + mult > 100) {
            await client.query('ROLLBACK');
            return res.status(400).json({ ok: false, error: 'Недостаточно места в инвентаре' });
        }

        const minPrice = Math.floor(caseObj.price * (Number(appSettings.caseMinDropRatio) || 0.48));
        const poolItems = (caseObj.poolIds || []).map(id => byId.get(id)).filter(b => b && b.price >= minPrice);
        const finalPool = poolItems.length ? poolItems : Array.from(byId.values());

        const drops = [];
        let bestDrop = u.best_drop;
        for (let i = 0; i < mult; i++) {
            const picked = finalPool[Math.floor(Math.random() * finalPool.length)];
            inv.push({
                uid: `br_${Date.now()}_${i}_${crypto.randomBytes(2).toString('hex')}`,
                brainrotId: picked.id,
                withdrawableEligible: Boolean(u.has_qualifying_deposit)
            });
            drops.push({ brainrotId: picked.id, price: picked.price, isCoin: false });
            bestDrop = updateBestDropIfBetter(bestDrop, picked, primaryBase);
        }

        const balanceAfterDebit = curBalance - totalCost;
        await client.query(
            `UPDATE users
             SET balance = $1, inventory = $2::jsonb, best_drop = $3::jsonb, updated_at = NOW()
             WHERE tg_id = $4`,
            [balanceAfterDebit, JSON.stringify(inv), bestDrop ? JSON.stringify(bestDrop) : null, req.tgId]
        );
        await client.query('COMMIT');

        const statePayload = await buildUserStatePayload(req.tgId, req.isAdmin);
        res.json({ ...statePayload, balanceAfterDebit, drops });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[CASE OPEN ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка открытия кейса' });
    } finally {
        client.release();
    }
});

app.post('/api/promos/redeem', authMiddleware, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ ok: false, error: 'Введите промокод' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const pRes = await client.query(`SELECT * FROM promos WHERE code = $1 FOR UPDATE`, [code]);
        const promo = pRes.rows[0];
        if (!promo) {
            await client.query('ROLLBACK');
            return res.status(404).json({ ok: false, error: 'Промокод не найден' });
        }
        const usedBy = Array.isArray(promo.used_by) ? promo.used_by.map(Number) : [];
        if (usedBy.includes(Number(req.tgId))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ ok: false, error: 'Вы уже активировали этот промокод' });
        }
        if (Number(promo.used_count) >= Number(promo.max_uses)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ ok: false, error: 'Лимит активаций промокода исчерпан' });
        }

        const rewardCoins = Number(promo.reward_coins) || 0;
        usedBy.push(Number(req.tgId));
        await client.query(
            `UPDATE promos SET used_count = used_count + 1, used_by = $1::jsonb WHERE code = $2`,
            [JSON.stringify(usedBy), code]
        );
        await client.query(
            `UPDATE users SET balance = balance + $1, updated_at = NOW() WHERE tg_id = $2`,
            [rewardCoins, req.tgId]
        );
        await client.query('COMMIT');

        const statePayload = await buildUserStatePayload(req.tgId, req.isAdmin);
        res.json({ ...statePayload, code, rewardCoins });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[PROMO REDEEM ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка активации промокода' });
    } finally {
        client.release();
    }
});

app.post('/api/deposits', authMiddleware, async (req, res) => {
    const robloxNick = String(req.body?.robloxNick || '').trim();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!/^[A-Za-z0-9_]{3,20}$/.test(robloxNick)) {
        return res.status(400).json({ ok: false, error: 'Некорректный ник Roblox' });
    }
    if (!rawItems.length) {
        return res.status(400).json({ ok: false, error: 'Выберите хотя бы один предмет' });
    }

    const { primaryBase } = getAssetBases(appSettings);
    const { depositCatalog } = buildCatalogs(primaryBase);
    const catById = new Map(depositCatalog.map(d => [d.id, d]));

    let totalQty = 0;
    let totalCoins = 0;
    const items = [];
    for (const r of rawItems) {
        const def = catById.get(String(r?.id || ''));
        const qty = Math.max(0, Math.min(10, Number(r?.qty) || 0));
        if (!def || qty <= 0) continue;
        totalQty += qty;
        totalCoins += Number(def.price) * qty;
        items.push({ id: def.id, name: def.name, price: def.price, qty });
    }

    if (!items.length || totalQty > 10) {
        return res.status(400).json({ ok: false, error: 'Некорректный список предметов' });
    }

    const id = `DEP-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const createdAt = Date.now();
    const username = String(req.tgUser?.username || req.tgUser?.first_name || `id${req.tgId}`).replace(/^@/, '');

    await pool.query(
        `INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending_operator', $7)`,
        [id, req.tgId, username, robloxNick, JSON.stringify(items), totalCoins, createdAt]
    );

    if (ADMIN_CHAT_ID) {
        await sendTelegramMessage(
            ADMIN_CHAT_ID,
            `Новая заявка на пополнение ${id}\nИгрок: @${username} (${req.tgId})\nRoblox: ${robloxNick}\nСумма: ${totalCoins} монет`
        );
    }

    res.json({
        ok: true,
        deposit: {
            id,
            tgId: req.tgId,
            username,
            robloxNick,
            items,
            totalCoins,
            status: 'pending_operator',
            operatorTargetNick: '',
            tradeExpiresAt: 0,
            createdAt
        }
    });
});

app.get('/api/deposits/my', authMiddleware, async (req, res) => {
    const id = String(req.query?.id || '').trim();
    if (!id) return res.status(400).json({ ok: false, error: 'Не указан ID заявки' });

    const r = await pool.query(`SELECT * FROM deposits WHERE id = $1 AND tg_id = $2`, [id, req.tgId]);
    const row = r.rows[0];
    if (!row) return res.status(404).json({ ok: false, error: 'Заявка не найдена' });

    res.json({
        ok: true,
        deposit: {
            id: row.id,
            tgId: Number(row.tg_id),
            username: row.username,
            robloxNick: row.roblox_nick,
            items: Array.isArray(row.items) ? row.items : [],
            totalCoins: Number(row.total_coins) || 0,
            status: row.status,
            operatorTargetNick: row.operator_target_nick,
            tradeExpiresAt: Number(row.trade_expires_at) || 0,
            createdAt: Number(row.created_at) || 0
        }
    });
});

app.post('/api/withdrawals', authMiddleware, async (req, res) => {
    if (!appSettings.withdrawalsEnabled) {
        return res.status(400).json({ ok: false, error: 'Выводы временно отключены' });
    }

    const robloxNick = String(req.body?.robloxNick || '').trim();
    const itemUids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.map(String) : [];
    if (!/^[A-Za-z0-9_]{3,20}$/.test(robloxNick)) {
        return res.status(400).json({ ok: false, error: 'Некорректный ник Roblox' });
    }
    if (!itemUids.length) {
        return res.status(400).json({ ok: false, error: 'Выберите предметы для вывода' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [req.tgId]);
        const u = uRes.rows[0];

        const minDep = Number(appSettings.minDepositForWithdraw) || 41;
        if (!u.has_qualifying_deposit || Number(u.total_deposited || 0) < minDep) {
            await client.query('ROLLBACK');
            return res.status(403).json({ ok: false, error: `Требуется пополнение от ${minDep} монет` });
        }

        const inv = Array.isArray(u.inventory) ? [...u.inventory] : [];
        const { primaryBase } = getAssetBases(appSettings);
        const { byId } = buildCatalogs(primaryBase);

        const pickedItems = [];
        let totalPrice = 0;
        for (const uid of itemUids) {
            const entry = inv.find(i => i.uid === uid);
            const def = entry ? byId.get(entry.brainrotId) : null;
            if (!entry || !def || !WITHDRAWABLE_IDS.has(def.id) || !entry.withdrawableEligible) {
                await client.query('ROLLBACK');
                return res.status(400).json({ ok: false, error: 'Один из предметов нельзя вывести' });
            }
            pickedItems.push({ uid: entry.uid, id: def.id, name: def.name, price: def.price });
            totalPrice += Number(def.price) || 0;
        }

        const id = `WD-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const createdAt = Date.now();
        const username = String(req.tgUser?.username || req.tgUser?.first_name || `id${req.tgId}`).replace(/^@/, '');
        const summaryNames = pickedItems.map(i => i.name).join(', ');

        await client.query(
            `INSERT INTO withdrawals (id, tg_id, username, roblox_nick, uid, items, brainrot_name, brainrot_price, status, created_at)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, 'queued', $9)`,
            [id, req.tgId, username, robloxNick, pickedItems[0].uid, JSON.stringify(pickedItems), summaryNames, totalPrice, createdAt]
        );
        await client.query('COMMIT');

        const qAll = await pool.query(`SELECT id FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`);
        const position = qAll.rows.findIndex(r => r.id === id) + 1 || 1;

        res.json({
            ok: true,
            request: { id, position, items: pickedItems, brainrotName: summaryNames, brainrotPrice: totalPrice }
        });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[WITHDRAW CREATE ERROR]', err);
        res.status(500).json({ ok: false, error: 'Ошибка создания заявки на вывод' });
    } finally {
        client.release();
    }
});

/* ================= АДМИН-МАРШРУТЫ ================= */

function requireAdmin(req, res, next) {
    if (!req.isAdmin) {
        return res.status(403).json({ ok: false, error: 'Доступ запрещён' });
    }
    next();
}

app.get('/api/admin/stats', authMiddleware, requireAdmin, async (_req, res) => {
    const [onlineRes, totalRes] = await Promise.all([
        pool.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen_at >= NOW() - INTERVAL '5 minutes'`),
        pool.query(`SELECT COUNT(*)::int AS cnt FROM users`)
    ]);
    res.json({
        ok: true,
        onlineCount: Number(onlineRes.rows[0]?.cnt) || 1,
        totalUsers: Number(totalRes.rows[0]?.cnt) || 1
    });
});

app.get('/api/admin/deposits', authMiddleware, requireAdmin, async (_req, res) => {
    const r = await pool.query(`SELECT * FROM deposits ORDER BY created_at DESC LIMIT 50`);
    res.json({
        ok: true,
        deposits: r.rows.map(row => ({
            id: row.id,
            tgId: Number(row.tg_id),
            username: row.username,
            robloxNick: row.roblox_nick,
            items: Array.isArray(row.items) ? row.items : [],
            totalCoins: Number(row.total_coins) || 0,
            status: row.status,
            operatorTargetNick: row.operator_target_nick,
            tradeExpiresAt: Number(row.trade_expires_at) || 0,
            createdAt: Number(row.created_at) || 0
        }))
    });
});

app.post('/api/admin/deposits/assign', authMiddleware, requireAdmin, async (req, res) => {
    const depositId = String(req.body?.depositId || '').trim();
    const targetNick = String(req.body?.targetNick || '').trim();
    const tradeExpiresAt = Date.now() + 5 * 60 * 1000;

    const r = await pool.query(
        `UPDATE deposits
         SET status = 'waiting_trade', operator_target_nick = $1, trade_expires_at = $2
         WHERE id = $3 RETURNING *`,
        [targetNick, tradeExpiresAt, depositId]
    );
    if (r.rows[0]) {
        await sendTelegramMessage(
            r.rows[0].tg_id,
            `По заявке ${depositId} назначен ник для трейда в Roblox: ${targetNick}. У вас есть 5 минут.`
        );
    }
    res.json({ ok: true });
});

app.post('/api/admin/deposits/complete', authMiddleware, requireAdmin, async (req, res) => {
    const depositId = String(req.body?.depositId || '').trim();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const dRes = await client.query(`SELECT * FROM deposits WHERE id = $1 FOR UPDATE`, [depositId]);
        const dep = dRes.rows[0];
        if (!dep || dep.status === 'completed') {
            await client.query('ROLLBACK');
            return res.status(400).json({ ok: false, error: 'Заявка уже завершена или не найдена' });
        }

        const coins = Number(dep.total_coins) || 0;
        const minDep = Number(appSettings.minDepositForWithdraw) || 41;

        await client.query(`UPDATE deposits SET status = 'completed' WHERE id = $1`, [depositId]);
        await client.query(
            `UPDATE users
             SET balance = balance + $1,
                 total_deposited = total_deposited + $1,
                 has_qualifying_deposit = CASE WHEN (total_deposited + $1) >= $2 THEN TRUE ELSE has_qualifying_deposit END,
                 updated_at = NOW()
             WHERE tg_id = $3`,
            [coins, minDep, dep.tg_id]
        );
        await client.query('COMMIT');

        await sendTelegramMessage(dep.tg_id, `Пополнение по заявке ${depositId} подтверждено! Начислено ${coins} монет.`);
        res.json({ ok: true });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[ADMIN DEP COMPLETE]', err);
        res.status(500).json({ ok: false, error: 'Ошибка подтверждения пополнения' });
    } finally {
        client.release();
    }
});

app.get('/api/admin/withdrawals', authMiddleware, requireAdmin, async (_req, res) => {
    const r = await pool.query(`SELECT * FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`);
    res.json({
        ok: true,
        withdrawalsEnabled: Boolean(appSettings.withdrawalsEnabled),
        queue: r.rows.map((row, idx) => ({
            id: row.id,
            position: idx + 1,
            tgId: Number(row.tg_id),
            username: row.username,
            robloxNick: row.roblox_nick,
            uid: row.uid,
            items: Array.isArray(row.items) ? row.items : [],
            brainrotName: row.brainrot_name,
            brainrotPrice: Number(row.brainrot_price) || 0,
            status: row.status,
            operatorTargetNick: row.operator_target_nick,
            tradeExpiresAt: Number(row.trade_expires_at) || 0
        }))
    });
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, requireAdmin, async (req, res) => {
    appSettings.withdrawalsEnabled = Boolean(req.body?.enabled);
    await pool.query(
        `INSERT INTO app_config (key, value, updated_at) VALUES ('settings', $1::jsonb, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
        [JSON.stringify(appSettings)]
    );
    res.json({ ok: true, withdrawalsEnabled: appSettings.withdrawalsEnabled });
});

app.post('/api/admin/withdrawals/assign', authMiddleware, requireAdmin, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '').trim();
    const targetNick = String(req.body?.targetNick || '').trim();
    const tradeExpiresAt = Date.now() + 5 * 60 * 1000;

    const r = await pool.query(
        `UPDATE withdrawals
         SET status = 'waiting_trade', operator_target_nick = $1, trade_expires_at = $2
         WHERE id = $3 RETURNING *`,
        [targetNick, tradeExpiresAt, withdrawId]
    );
    if (r.rows[0]) {
        await sendTelegramMessage(
            r.rows[0].tg_id,
            `Назначен ник на вывод (${withdrawId}): ${targetNick}. Отправьте заявку в Roblox в течение 5 минут.`
        );
    }
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/complete', authMiddleware, requireAdmin, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '').trim();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const wRes = await client.query(`SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE`, [withdrawId]);
        const w = wRes.rows[0];
        if (!w) {
            await client.query('ROLLBACK');
            return res.status(404).json({ ok: false, error: 'Заявка не найдена' });
        }

        const removeUids = new Set();
        if (w.uid) removeUids.add(String(w.uid));
        if (Array.isArray(w.items)) w.items.forEach(it => it?.uid && removeUids.add(String(it.uid)));

        const uRes = await client.query(`SELECT inventory FROM users WHERE tg_id = $1 FOR UPDATE`, [w.tg_id]);
        const inv = Array.isArray(uRes.rows[0]?.inventory) ? uRes.rows[0].inventory : [];
        const nextInv = inv.filter(entry => !removeUids.has(String(entry.uid)));

        await client.query(`UPDATE users SET inventory = $1::jsonb, updated_at = NOW() WHERE tg_id = $2`, [JSON.stringify(nextInv), w.tg_id]);
        await client.query(`UPDATE withdrawals SET status = 'completed' WHERE id = $1`, [withdrawId]);
        await client.query('COMMIT');

        await sendTelegramMessage(w.tg_id, `Вывод по заявке ${withdrawId} (${w.brainrot_name}) выполнен!`);
        res.json({ ok: true });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[ADMIN W COMPLETE]', err);
        res.status(500).json({ ok: false, error: 'Ошибка завершения вывода' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/withdrawals/cancel', authMiddleware, requireAdmin, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '').trim();
    const r = await pool.query(`UPDATE withdrawals SET status = 'cancelled' WHERE id = $1 RETURNING *`, [withdrawId]);
    if (r.rows[0]) {
        await sendTelegramMessage(r.rows[0].tg_id, `Заявка на вывод ${withdrawId} отменена оператором.`);
    }
    res.json({ ok: true });
});

app.post('/api/admin/grant-coins', authMiddleware, requireAdmin, async (req, res) => {
    const coins = Math.max(1, Math.min(1000000, Math.round(Number(req.body?.coins) || 0)));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    const minDep = Number(appSettings.minDepositForWithdraw) || 41;

    await pool.query(
        `UPDATE users
         SET balance = balance + $1,
             total_deposited = CASE WHEN $2 THEN total_deposited + $1 ELSE total_deposited END,
             has_qualifying_deposit = CASE WHEN $2 AND (total_deposited + $1) >= $3 THEN TRUE ELSE has_qualifying_deposit END,
             updated_at = NOW()
         WHERE tg_id = $4`,
        [coins, countAsDeposit, minDep, req.tgId]
    );
    const payload = await buildUserStatePayload(req.tgId, req.isAdmin);
    res.json(payload);
});

app.post('/api/admin/grant-item', authMiddleware, requireAdmin, async (req, res) => {
    const brainrotId = String(req.body?.brainrotId || '').trim();
    const { primaryBase } = getAssetBases(appSettings);
    const { byId } = buildCatalogs(primaryBase);
    const def = byId.get(brainrotId);
    if (!def) return res.status(404).json({ ok: false, error: 'Предмет не найден' });

    const uRes = await pool.query(`SELECT inventory, best_drop, has_qualifying_deposit FROM users WHERE tg_id = $1`, [req.tgId]);
    const u = uRes.rows[0];
    const inv = Array.isArray(u?.inventory) ? [...u.inventory] : [];
    inv.push({
        uid: `br_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        brainrotId: def.id,
        withdrawableEligible: Boolean(u?.has_qualifying_deposit)
    });
    const bestDrop = updateBestDropIfBetter(u?.best_drop, def, primaryBase);

    await pool.query(
        `UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
        [JSON.stringify(inv), bestDrop ? JSON.stringify(bestDrop) : null, req.tgId]
    );
    const payload = await buildUserStatePayload(req.tgId, req.isAdmin);
    res.json(payload);
});

app.post('/api/admin/global-grant', authMiddleware, requireAdmin, async (req, res) => {
    const coins = Math.max(1, Math.min(1000000, Math.round(Number(req.body?.coins) || 0)));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    const minDep = Number(appSettings.minDepositForWithdraw) || 41;

    const r = await pool.query(
        `UPDATE users
         SET balance = balance + $1,
             total_deposited = CASE WHEN $2 THEN total_deposited + $1 ELSE total_deposited END,
             has_qualifying_deposit = CASE WHEN $2 AND (total_deposited + $1) >= $3 THEN TRUE ELSE has_qualifying_deposit END,
             updated_at = NOW()`
        ,
        [coins, countAsDeposit, minDep]
    );
    const payload = await buildUserStatePayload(req.tgId, req.isAdmin);
    res.json({ ...payload, affectedUsers: r.rowCount || 0 });
});

app.post('/api/admin/global-reset', authMiddleware, requireAdmin, async (req, res) => {
    const r = await pool.query(`UPDATE users SET balance = 0, updated_at = NOW()`);
    const payload = await buildUserStatePayload(req.tgId, req.isAdmin);
    res.json({ ...payload, affectedUsers: r.rowCount || 0 });
});

app.get('/api/admin/promos', authMiddleware, requireAdmin, async (_req, res) => {
    const r = await pool.query(`SELECT * FROM promos ORDER BY created_at DESC`);
    res.json({
        ok: true,
        promos: r.rows.map(row => ({
            code: row.code,
            rewardCoins: Number(row.reward_coins) || 0,
            maxUses: Number(row.max_uses) || 1,
            usedCount: Number(row.used_count) || 0
        }))
    });
});

app.post('/api/admin/promos/create', authMiddleware, requireAdmin, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const rewardCoins = Math.max(1, Math.min(1000000, Math.round(Number(req.body?.rewardCoins) || 0)));
    const maxUses = Math.max(1, Math.min(100000, Math.round(Number(req.body?.maxUses) || 1)));
    if (!code) return res.status(400).json({ ok: false, error: 'Укажите код промокода' });

    await pool.query(
        `INSERT INTO promos (code, reward_coins, max_uses, used_count, used_by, created_at)
         VALUES ($1, $2, $3, 0, '[]'::jsonb, $4)
         ON CONFLICT (code) DO UPDATE SET reward_coins = EXCLUDED.reward_coins, max_uses = EXCLUDED.max_uses`,
        [code, rewardCoins, maxUses, Date.now()]
    );
    res.json({ ok: true });
});

app.post('/api/admin/promos/delete', authMiddleware, requireAdmin, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    await pool.query(`DELETE FROM promos WHERE code = $1`, [code]);
    res.json({ ok: true });
});

/* ================= TELEGRAM WEBHOOK ================= */

app.post('/api/telegram/webhook', async (req, res) => {
    if (WEBHOOK_SECRET) {
        const tokenHeader = req.header('x-telegram-bot-api-secret-token');
        if (tokenHeader !== WEBHOOK_SECRET) {
            return res.status(401).json({ ok: false });
        }
    }

    const msg = req.body?.message;
    if (msg?.chat?.id && typeof msg.text === 'string' && msg.text.startsWith('/start')) {
        await sendTelegramMessage(
            msg.chat.id,
            `Добро пожаловать в BrainAero! Откройте мини-приложение по ссылке: ${WEBAPP_URL}`
        );
    }
    res.json({ ok: true });
});

/* ================= СТАТИКА И ЗАПУСК ================= */

app.get('/', (_req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});
app.use(express.static(__dirname, { index: false }));

(async () => {
    try {
        await initDatabase();
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`[SERVER] BrainAero listening on port ${PORT}`);
        });
    } catch (err) {
        console.error('[STARTUP ERROR]', err);
        process.exit(1);
    }
})();
