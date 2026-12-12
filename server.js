'use strict';

try { require('dotenv').config(); } catch {}

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));

const PORT = Number(process.env.PORT) || 10000;
const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim().replace(/^["']|["']$/g, '');
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || 'https://brainaero.onrender.com').trim().replace(/\/+$/, '');
const ADMIN_TG_ID = Number(process.env.ADMIN_TG_ID || 0);
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || ADMIN_TG_ID || '').trim();
const ADMIN_USERNAME = 'saintezz7';
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main';
const WEBHOOK_SECRET = BOT_TOKEN
    ? crypto.createHash('sha256').update(`webhook:${BOT_TOKEN}`).digest('hex').slice(0, 32)
    : 'brainaero_hook';

const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const CASE_MIN_DROP_RATIO = 0.48;
const CASE_PROFIT_CHANCE = 0.42;
const FREE_CASE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const REQUIRED_CHANNEL_USERNAME = '@BrainrotAero';
const REQUIRED_NICK_TAG = '@BrainAeroBot';
const ROBLOX_NICK_RE = /^[A-Za-z0-9_]{3,20}$/;

const BRAINROTS = [
    { id: 'la_grande', name: 'La Grande Combination', price: 15, img: '/La_Grande_Combination.png' },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 28, img: '/Nuclearo_Dinasauro.png' },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 45, img: '/Tang_Tang_Keletang.png' },
    { id: 'summer_base', name: 'Summer Base', price: 65, img: '/Summer_Base.png' },
    { id: 'taco_base', name: 'Taco Base', price: 95, img: '/Taco_Base.png' },
    { id: 'yes_examine', name: 'Yes Examine', price: 145, img: '/Yes_Examine.png' },
    { id: 'quackini', name: 'Quackini Snackini', price: 220, img: '/Quackini_Snackini.png' },
    { id: 'garama', name: 'Garama and Madundung', price: 360, img: '/Garama_and_Madundung.png' },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 540, img: '/Burguro_and_Fryuro.png' },
    { id: 'cerberus', name: 'Cerberus', price: 780, img: '/Cerberus.png' },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 1055, img: '/Dragon_Cannelloni.png' }
];

const WITHDRAWABLE_IDS = ['summer_base', 'taco_base', 'yes_examine', 'quackini'];

const DEPOSIT_CATALOG = [
    { id: 'la_grande', name: 'La Grande Combination', price: 15, img: '/La_Grande_Combination.png' },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 28, img: '/Nuclearo_Dinasauro.png' },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 45, img: '/Tang_Tang_Keletang.png' },
    { id: 'summer_base', name: 'Summer Base', price: 65, img: '/Summer_Base.png' },
    { id: 'taco_base', name: 'Taco Base', price: 95, img: '/Taco_Base.png' }
];

const CASES = [
    {
        id: 'tgk_case',
        name: 'ТГК кейс',
        type: 'free_tg',
        price: 0,
        img: '/TGK_Case.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        rewards: [3, 4, 5, 6, 7, 8, 9, 10]
    },
    {
        id: 'nick_case',
        name: 'Юзернейм кейс',
        type: 'free_nick',
        price: 0,
        img: '/Username_Case.png',
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        rewards: [3, 4, 5, 6, 7, 8, 9, 10]
    },
    {
        id: 'base_case',
        name: 'Базовый кейс',
        type: 'paid',
        price: 25,
        img: '/Base_Case.png',
        barColor: 'linear-gradient(90deg, #22b573, #157a4c)',
        poolIds: ['la_grande', 'nuclearo', 'tang_tang', 'summer_base']
    },
    {
        id: 'autumn_case',
        name: 'Осенний кейс',
        type: 'paid',
        price: 55,
        img: '/Autumn_Case.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #b8142a)',
        poolIds: ['nuclearo', 'tang_tang', 'summer_base', 'taco_base', 'yes_examine']
    },
    {
        id: 'money_case',
        name: 'Денежный кейс',
        type: 'paid',
        price: 110,
        img: '/Money_Case.png',
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        poolIds: ['summer_base', 'taco_base', 'yes_examine', 'quackini', 'garama']
    },
    {
        id: 'winter_case',
        name: 'Зимний кейс',
        type: 'paid',
        price: 210,
        img: '/Winter_Case.png',
        barColor: 'linear-gradient(90deg, #157a4c, #22b573)',
        poolIds: ['taco_base', 'yes_examine', 'quackini', 'garama', 'burguro']
    },
    {
        id: 'newyear_case',
        name: 'Новогодний кейс',
        type: 'paid',
        price: 360,
        img: '/NewYear_Case.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        poolIds: ['yes_examine', 'quackini', 'garama', 'burguro', 'cerberus']
    },
    {
        id: 'royal_case',
        name: 'Королевский кейс',
        type: 'paid',
        price: 620,
        img: '/Royal_Case.png',
        barColor: 'linear-gradient(90deg, #c91c32, #ef2b44)',
        poolIds: ['quackini', 'garama', 'burguro', 'cerberus', 'dragon_cannelloni']
    }
];

const brainrotMap = new Map(BRAINROTS.map(b => [b.id, b]));
const caseMap = new Map(CASES.map(c => [c.id, c]));
const depositCatalogMap = new Map(DEPOSIT_CATALOG.map(d => [d.id, d]));

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const userLocks = new Map();
function withUserLock(tgId, task) {
    const key = Number(tgId);
    const prev = userLocks.get(key) || Promise.resolve();
    const next = prev.then(task, task);
    userLocks.set(key, next.finally(() => {
        if (userLocks.get(key) === next) userLocks.delete(key);
    }));
    return next;
}

const pool = DATABASE_URL
    ? new Pool({
          connectionString: DATABASE_URL,
          ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
      })
    : null;

const memUsers = new Map();
const memDeposits = new Map();
const memWithdrawals = new Map();
let memWithdrawalsEnabled = true;

async function initDb() {
    if (!pool) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            tg_id BIGINT PRIMARY KEY,
            username TEXT NOT NULL DEFAULT '',
            first_name TEXT NOT NULL DEFAULT '',
            balance INTEGER NOT NULL DEFAULT 0,
            total_deposited INTEGER NOT NULL DEFAULT 0,
            inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
            best_drop JSONB,
            next_tg_case_at BIGINT NOT NULL DEFAULT 0,
            next_nick_case_at BIGINT NOT NULL DEFAULT 0,
            updated_at BIGINT NOT NULL DEFAULT 0
        );
        ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS balance INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS total_deposited INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS inventory JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS best_drop JSONB;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_tg_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_nick_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users DROP COLUMN IF EXISTS updated_at;
        ALTER TABLE users ADD COLUMN updated_at BIGINT NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS deposits (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT NOT NULL DEFAULT '',
            roblox_nick TEXT NOT NULL DEFAULT '',
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            total_coins INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending',
            operator_target_nick TEXT NOT NULL DEFAULT '',
            created_at BIGINT NOT NULL DEFAULT 0
        );
        ALTER TABLE deposits ADD COLUMN IF NOT EXISTS operator_target_nick TEXT NOT NULL DEFAULT '';

        CREATE TABLE IF NOT EXISTS withdrawals (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT NOT NULL DEFAULT '',
            roblox_nick TEXT NOT NULL DEFAULT '',
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            brainrot_name TEXT NOT NULL DEFAULT '',
            brainrot_price INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'queued',
            operator_target_nick TEXT NOT NULL DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL DEFAULT 0
        );
        ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS items JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS operator_target_nick TEXT NOT NULL DEFAULT '';
        ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS trade_expires_at BIGINT NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
    `);
}

function defaultUser(tgId, username = '', firstName = '') {
    return {
        tgId: Number(tgId),
        username: String(username || '').replace(/^@/, ''),
        firstName: String(firstName || ''),
        balance: 0,
        totalDeposited: 0,
        inventory: [],
        bestDrop: null,
        nextTgCaseAt: 0,
        nextNickCaseAt: 0
    };
}

async function getUser(tgId, username = '', firstName = '') {
    const id = Number(tgId);
    const cleanUser = String(username || '').replace(/^@/, '');
    const cleanFirst = String(firstName || '');

    if (!pool) {
        let u = memUsers.get(id);
        if (!u) {
            u = defaultUser(id, cleanUser, cleanFirst);
            memUsers.set(id, u);
        } else {
            if (cleanUser) u.username = cleanUser;
            if (cleanFirst) u.firstName = cleanFirst;
        }
        return u;
    }

    const res = await pool.query('SELECT * FROM users WHERE tg_id = $1', [id]);
    if (!res.rows.length) {
        const u = defaultUser(id, cleanUser, cleanFirst);
        await pool.query(
            `INSERT INTO users (tg_id, username, first_name, balance, total_deposited, inventory, best_drop, next_tg_case_at, next_nick_case_at, updated_at)
             VALUES ($1, $2, $3, 0, 0, '[]'::jsonb, NULL, 0, 0, $4)`,
            [id, u.username, u.firstName, Date.now()]
        );
        return u;
    }

    const r = res.rows[0];
    const u = {
        tgId: Number(r.tg_id),
        username: cleanUser || r.username || '',
        firstName: cleanFirst || r.first_name || '',
        balance: Number(r.balance) || 0,
        totalDeposited: Number(r.total_deposited) || 0,
        inventory: Array.isArray(r.inventory) ? r.inventory : [],
        bestDrop: r.best_drop || null,
        nextTgCaseAt: Number(r.next_tg_case_at) || 0,
        nextNickCaseAt: Number(r.next_nick_case_at) || 0
    };
    if ((cleanUser && cleanUser !== r.username) || (cleanFirst && cleanFirst !== r.first_name)) {
        await pool.query('UPDATE users SET username = $1, first_name = $2 WHERE tg_id = $3', [u.username, u.firstName, id]);
    }
    return u;
}

async function saveUser(u) {
    if (!pool) {
        memUsers.set(Number(u.tgId), u);
        return;
    }
    await pool.query(
        `UPDATE users
         SET username = $1, first_name = $2, balance = $3, total_deposited = $4,
             inventory = $5::jsonb, best_drop = $6::jsonb,
             next_tg_case_at = $7, next_nick_case_at = $8, updated_at = $9
         WHERE tg_id = $10`,
        [
            u.username,
            u.firstName,
            Math.max(0, Math.round(u.balance)),
            Math.max(0, Math.round(u.totalDeposited)),
            JSON.stringify(u.inventory || []),
            u.bestDrop ? JSON.stringify(u.bestDrop) : null,
            Number(u.nextTgCaseAt) || 0,
            Number(u.nextNickCaseAt) || 0,
            Date.now(),
            Number(u.tgId)
        ]
    );
}

async function getWithdrawalsEnabled() {
    if (!pool) return memWithdrawalsEnabled;
    const res = await pool.query(`SELECT value FROM settings WHERE key = 'withdrawals_enabled'`);
    if (!res.rows.length) return true;
    return res.rows[0].value !== 'false';
}

async function setWithdrawalsEnabled(enabled) {
    memWithdrawalsEnabled = Boolean(enabled);
    if (!pool) return;
    await pool.query(
        `INSERT INTO settings (key, value) VALUES ('withdrawals_enabled', $1)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [memWithdrawalsEnabled ? 'true' : 'false']
    );
}

async function getActiveWithdrawals() {
    if (!pool) {
        return Array.from(memWithdrawals.values())
            .filter(w => w.status === 'queued' || w.status === 'waiting_trade')
            .sort((a, b) => a.createdAt - b.createdAt)
            .map((w, idx) => ({ ...w, position: idx + 1 }));
    }
    const res = await pool.query(
        `SELECT * FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`
    );
    return res.rows.map((r, idx) => ({
        id: r.id,
        tgId: Number(r.tg_id),
        username: r.username,
        robloxNick: r.roblox_nick,
        items: Array.isArray(r.items) ? r.items : [],
        uid: Array.isArray(r.items) && r.items[0] ? r.items[0].uid : '',
        brainrotName: r.brainrot_name,
        brainrotPrice: Number(r.brainrot_price) || 0,
        status: r.status,
        operatorTargetNick: r.operator_target_nick || '',
        tradeExpiresAt: Number(r.trade_expires_at) || 0,
        createdAt: Number(r.created_at) || 0,
        position: idx + 1
    }));
}

function isUserAdmin(tgUser) {
    if (!tgUser) return false;
    if (ADMIN_TG_ID) return Number(tgUser.id) === ADMIN_TG_ID;
    const uname = String(tgUser.username || '').replace(/^@/, '').toLowerCase();
    return uname === ADMIN_USERNAME;
}

function verifyTelegramInitData(rawInitData) {
    if (!rawInitData || typeof rawInitData !== 'string') {
        return { ok: false, error: 'Telegram не передал initData (откройте игру через кнопку WebApp в боте)' };
    }
    if (!BOT_TOKEN) {
        return { ok: false, error: 'На сервере Render не задана переменная BOT_TOKEN' };
    }

    let params;
    try {
        params = new URLSearchParams(rawInitData);
    } catch {
        return { ok: false, error: 'Некорректный формат initData' };
    }

    const hash = params.get('hash');
    if (!hash) {
        return { ok: false, error: 'В initData отсутствует hash (откройте игру через кнопку бота)' };
    }

    const pairs = [];
    for (const [k, v] of params.entries()) {
        if (k !== 'hash') pairs.push(`${k}=${v}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const expectedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (expectedHash.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(hash))) {
        return { ok: false, error: 'Неверная подпись Telegram: проверьте, что BOT_TOKEN на Render совпадает с токеном бота' };
    }

    try {
        const userRaw = params.get('user');
        const user = userRaw ? JSON.parse(userRaw) : null;
        if (!user || !user.id) {
            return { ok: false, error: 'В данных Telegram отсутствует ID пользователя' };
        }
        return { ok: true, user };
    } catch {
        return { ok: false, error: 'Ошибка чтения JSON пользователя из initData' };
    }
}

function authMiddleware(req, res, next) {
    const rawInitData = req.headers['x-telegram-init-data'] || '';
    const check = verifyTelegramInitData(rawInitData);
    if (!check.ok) {
        return res.status(401).json({ error: check.error });
    }
    req.tgUser = check.user;
    req.isAdmin = isUserAdmin(check.user);
    next();
}

async function buildStatePayload(u, isAdmin) {
    const activeW = await getActiveWithdrawals();
    const myRequests = activeW.filter(w => w.tgId === u.tgId);
    const withdrawalsEnabled = await getWithdrawalsEnabled();
    return {
        balance: u.balance,
        totalDeposited: u.totalDeposited,
        canWithdrawByDeposit: u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW || isAdmin,
        inventory: u.inventory,
        bestDrop: u.bestDrop,
        nextTgCaseAt: u.nextTgCaseAt,
        nextNickCaseAt: u.nextNickCaseAt,
        isAdmin,
        withdrawalsEnabled,
        myRequests,
        queueLength: activeW.length
    };
}

async function tgApi(method, payload) {
    if (!BOT_TOKEN) return null;
    try {
        const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return await r.json();
    } catch {
        return null;
    }
}

function pickWeightedFreeCoins() {
    const table = [
        { val: 3, w: 34 },
        { val: 4, w: 26 },
        { val: 5, w: 18 },
        { val: 6, w: 10 },
        { val: 7, w: 6 },
        { val: 8, w: 3 },
        { val: 9, w: 2 },
        { val: 10, w: 1 }
    ];
    const total = table.reduce((s, x) => s + x.w, 0);
    let roll = Math.random() * total;
    for (const row of table) {
        roll -= row.w;
        if (roll <= 0) return row.val;
    }
    return 3;
}

function pickPaidCaseDrop(c) {
    const minPrice = Math.floor(c.price * CASE_MIN_DROP_RATIO);
    const poolItems = (c.poolIds || []).map(id => brainrotMap.get(id)).filter(b => b && b.price >= minPrice);
    if (!poolItems.length) return BRAINROTS[0];

    const cheap = poolItems.filter(b => b.price <= c.price);
    const profit = poolItems.filter(b => b.price > c.price);
    const isProfitRoll = profit.length > 0 && Math.random() < CASE_PROFIT_CHANCE;
    const bucket = isProfitRoll ? profit : (cheap.length ? cheap : poolItems);

    const weights = bucket.map(b => 1 / Math.pow(Math.max(1, b.price), 1.25));
    const sumW = weights.reduce((s, w) => s + w, 0);
    let r = Math.random() * sumW;
    for (let i = 0; i < bucket.length; i++) {
        r -= weights[i];
        if (r <= 0) return bucket[i];
    }
    return bucket[0];
}

// ==================== API ROUTES ====================

app.get('/api/ping', (req, res) => {
    res.json({ ok: true, ts: Date.now() });
});

app.get('/api/public-config', (req, res) => {
    res.json({
        minDepositForWithdraw: MIN_DEPOSIT_FOR_WITHDRAW,
        rtpFactor: RTP_FACTOR,
        maxUpgradeChance: MAX_UPGRADE_CHANCE,
        caseMinDropRatio: CASE_MIN_DROP_RATIO,
        caseProfitChance: CASE_PROFIT_CHANCE,
        freeCaseCooldownMs: FREE_CASE_COOLDOWN_MS,
        requiredChannelUsername: REQUIRED_CHANNEL_USERNAME,
        requiredNickTag: REQUIRED_NICK_TAG,
        coinImg: '/Moneta.png',
        logoImg: '/BrainAeroLooogo.png',
        arrowImg: '/Strelka.png',
        brainrots: BRAINROTS,
        cases: CASES,
        depositCatalog: DEPOSIT_CATALOG,
        withdrawableIds: WITHDRAWABLE_IDS
    });
});

app.get('/api/state', authMiddleware, asyncHandler(async (req, res) => {
    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    res.json(await buildStatePayload(u, req.isAdmin));
}));

app.post('/api/cases/open', authMiddleware, asyncHandler((req, res) => withUserLock(req.tgUser.id, async () => {
    const { caseId, mult = 1 } = req.body || {};
    const c = caseMap.get(String(caseId || ''));
    if (!c) return res.status(400).json({ error: 'Кейс не найден' });

    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    const now = Date.now();

    if (c.type === 'free_tg' || c.type === 'free_nick') {
        if (c.type === 'free_tg') {
            if (u.nextTgCaseAt > now && !req.isAdmin) {
                return res.status(400).json({ error: 'ТГК кейс доступен раз в 24 часа' });
            }
            const memberRes = await tgApi('getChatMember', {
                chat_id: REQUIRED_CHANNEL_USERNAME,
                user_id: u.tgId
            });
            const status = memberRes?.result?.status;
            const subscribed = ['creator', 'administrator', 'member', 'restricted'].includes(status);
            if (!subscribed && !req.isAdmin) {
                return res.status(400).json({ error: `Подпишитесь на канал ${REQUIRED_CHANNEL_USERNAME}` });
            }
            u.nextTgCaseAt = now + FREE_CASE_COOLDOWN_MS;
        } else {
            if (u.nextNickCaseAt > now && !req.isAdmin) {
                return res.status(400).json({ error: 'Юзернейм кейс доступен раз в 24 часа' });
            }
            const fullLabel = `${req.tgUser.first_name || ''} ${req.tgUser.last_name || ''} ${req.tgUser.username || ''}`.toLowerCase();
            if (!fullLabel.includes(REQUIRED_NICK_TAG.toLowerCase()) && !req.isAdmin) {
                return res.status(400).json({ error: `Добавьте ${REQUIRED_NICK_TAG} в имя профиля Telegram` });
            }
            u.nextNickCaseAt = now + FREE_CASE_COOLDOWN_MS;
        }

        const rewardCoins = pickWeightedFreeCoins();
        u.balance += rewardCoins;
        await saveUser(u);

        return res.json({
            ...(await buildStatePayload(u, req.isAdmin)),
            isFreeCoinDrop: true,
            rewardCoins,
            drops: [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }]
        });
    }

    const count = [1, 2, 3, 5, 10].includes(Number(mult)) ? Number(mult) : 1;
    const totalCost = c.price * count;

    if (u.balance < totalCost) {
        return res.status(400).json({ error: 'Недостаточно монет на балансе' });
    }
    if (u.inventory.length + count > 100) {
        return res.status(400).json({ error: 'Инвентарь заполнен (макс. 100)' });
    }

    u.balance -= totalCost;
    const balanceAfterDebit = u.balance;
    const eligible = u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW || req.isAdmin;
    const drops = [];

    for (let i = 0; i < count; i++) {
        const b = pickPaidCaseDrop(c);
        const uid = crypto.randomBytes(6).toString('hex');
        u.inventory.push({
            uid,
            brainrotId: b.id,
            withdrawableEligible: eligible,
            obtainedAt: now
        });
        if (!u.bestDrop || b.price > Number(u.bestDrop.price || 0)) {
            u.bestDrop = { id: b.id, name: b.name, price: b.price, img: b.img };
        }
        drops.push({ uid, brainrotId: b.id, price: b.price });
    }

    await saveUser(u);
    res.json({
        ...(await buildStatePayload(u, req.isAdmin)),
        balanceAfterDebit,
        drops
    });
})));

app.post('/api/inventory/sell', authMiddleware, asyncHandler((req, res) => withUserLock(req.tgUser.id, async () => {
    const uid = String(req.body?.uid || '');
    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => {
        if (w.uid) lockedUids.add(w.uid);
        (w.items || []).forEach(it => it.uid && lockedUids.add(it.uid));
    });

    if (lockedUids.has(uid)) {
        return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });
    }

    const idx = u.inventory.findIndex(i => i.uid === uid);
    if (idx === -1) return res.status(404).json({ error: 'Предмет не найден' });

    const b = brainrotMap.get(u.inventory[idx].brainrotId);
    const gained = b ? b.price : 0;
    u.inventory.splice(idx, 1);
    u.balance += gained;
    await saveUser(u);

    res.json({
        ...(await buildStatePayload(u, req.isAdmin)),
        gained
    });
})));

app.post('/api/inventory/sell-all', authMiddleware, asyncHandler((req, res) => withUserLock(req.tgUser.id, async () => {
    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => {
        if (w.uid) lockedUids.add(w.uid);
        (w.items || []).forEach(it => it.uid && lockedUids.add(it.uid));
    });

    let gained = 0;
    const kept = [];
    for (const item of u.inventory) {
        if (lockedUids.has(item.uid)) {
            kept.push(item);
        } else {
            const b = brainrotMap.get(item.brainrotId);
            if (b) gained += b.price;
        }
    }

    u.inventory = kept;
    u.balance += gained;
    await saveUser(u);

    res.json({
        ...(await buildStatePayload(u, req.isAdmin)),
        gained
    });
})));

app.post('/api/upgrade', authMiddleware, asyncHandler((req, res) => withUserLock(req.tgUser.id, async () => {
    const sourceUid = String(req.body?.sourceUid || '');
    const targetBrainrotId = String(req.body?.targetBrainrotId || '');

    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => {
        if (w.uid) lockedUids.add(w.uid);
        (w.items || []).forEach(it => it.uid && lockedUids.add(it.uid));
    });
    if (lockedUids.has(sourceUid)) {
        return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });
    }

    const srcIdx = u.inventory.findIndex(i => i.uid === sourceUid);
    if (srcIdx === -1) return res.status(404).json({ error: 'Исходный предмет не найден' });

    const srcEntry = u.inventory[srcIdx];
    const src = brainrotMap.get(srcEntry.brainrotId);
    const target = brainrotMap.get(targetBrainrotId);
    if (!src || !target || target.price <= src.price) {
        return res.status(400).json({ error: 'Некорректная цель апгрейда' });
    }

    const rawChance = (src.price / target.price) * RTP_FACTOR * 100;
    const chance = Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(rawChance.toFixed(2))));
    const winAngleMax = (chance / 100) * 360;
    const rollDeg = Number((Math.random() * 360).toFixed(2));
    const win = rollDeg <= winAngleMax;

    u.inventory.splice(srcIdx, 1);
    if (win) {
        u.inventory.push({
            uid: crypto.randomBytes(6).toString('hex'),
            brainrotId: target.id,
            withdrawableEligible: Boolean(srcEntry.withdrawableEligible),
            obtainedAt: Date.now()
        });
        if (!u.bestDrop || target.price > Number(u.bestDrop.price || 0)) {
            u.bestDrop = { id: target.id, name: target.name, price: target.price, img: target.img };
        }
    }

    await saveUser(u);
    res.json({
        ...(await buildStatePayload(u, req.isAdmin)),
        win,
        chance,
        stopDeg: rollDeg
    });
})));

// ==================== DEPOSITS ====================

app.post('/api/deposits', authMiddleware, asyncHandler(async (req, res) => {
    const robloxNick = String(req.body?.robloxNick || '').trim();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!ROBLOX_NICK_RE.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox' });
    }

    let totalCoins = 0;
    let totalQty = 0;
    const items = [];
    for (const row of rawItems) {
        const cat = depositCatalogMap.get(String(row?.id || ''));
        const qty = Math.floor(Number(row?.qty) || 0);
        if (cat && qty > 0) {
            totalQty += qty;
            totalCoins += cat.price * qty;
            items.push({ id: cat.id, name: cat.name, price: cat.price, qty });
        }
    }

    if (totalQty <= 0 || totalQty > 10) {
        return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
    }

    const dep = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        tgId: Number(req.tgUser.id),
        username: String(req.tgUser.username || `id${req.tgUser.id}`).replace(/^@/, ''),
        robloxNick,
        items,
        totalCoins,
        status: 'pending',
        operatorTargetNick: '',
        createdAt: Date.now()
    };

    if (!pool) {
        memDeposits.set(dep.id, dep);
    } else {
        await pool.query(
            `INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status, operator_target_nick, created_at)
             VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending', '', $7)`,
            [dep.id, dep.tgId, dep.username, dep.robloxNick, JSON.stringify(dep.items), dep.totalCoins, dep.createdAt]
        );
    }

    if (ADMIN_CHAT_ID) {
        const listStr = dep.items.map(i => `x${i.qty} ${i.name}`).join(', ');
        await tgApi('sendMessage', {
            chat_id: ADMIN_CHAT_ID,
            text: `Новая заявка на пополнение #${dep.id}\nИгрок: @${dep.username} (ID: ${dep.tgId})\nRoblox: ${dep.robloxNick}\nПредметы: ${listStr}\nСумма: ${dep.totalCoins} монет`
        });
    }

    res.json({ deposit: dep });
}));

app.get('/api/deposits/my', authMiddleware, asyncHandler(async (req, res) => {
    const id = String(req.query?.id || '').trim().toUpperCase();
    if (!id) return res.json({ deposit: null });

    if (!pool) {
        const d = memDeposits.get(id);
        return res.json({ deposit: d && d.tgId === Number(req.tgUser.id) ? d : null });
    }
    const r = await pool.query('SELECT * FROM deposits WHERE id = $1 AND tg_id = $2', [id, Number(req.tgUser.id)]);
    if (!r.rows.length) return res.json({ deposit: null });
    const row = r.rows[0];
    res.json({
        deposit: {
            id: row.id,
            tgId: Number(row.tg_id),
            username: row.username,
            robloxNick: row.roblox_nick,
            items: row.items || [],
            totalCoins: Number(row.total_coins) || 0,
            status: row.status,
            operatorTargetNick: row.operator_target_nick || '',
            createdAt: Number(row.created_at) || 0
        }
    });
}));

// ==================== WITHDRAWALS ====================

app.get('/api/withdrawals/status', authMiddleware, asyncHandler(async (req, res) => {
    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    res.json(await buildStatePayload(u, req.isAdmin));
}));

app.post('/api/withdrawals', authMiddleware, asyncHandler((req, res) => withUserLock(req.tgUser.id, async () => {
    const enabled = await getWithdrawalsEnabled();
    if (!enabled) return res.status(400).json({ error: 'Выводы временно закрыты администратором' });

    const robloxNick = String(req.body?.robloxNick || '').trim();
    const itemUids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.map(String) : [];
    if (!ROBLOX_NICK_RE.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox' });
    }
    if (!itemUids.length || itemUids.length > 10) {
        return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
    }

    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    if (u.totalDeposited < MIN_DEPOSIT_FOR_WITHDRAW && !req.isAdmin) {
        return res.status(400).json({ error: `Для вывода нужно пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
    }

    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => {
        if (w.uid) lockedUids.add(w.uid);
        (w.items || []).forEach(it => it.uid && lockedUids.add(it.uid));
    });

    const picked = [];
    for (const uid of new Set(itemUids)) {
        if (lockedUids.has(uid)) return res.status(400).json({ error: 'Один из предметов уже в очереди' });
        const entry = u.inventory.find(i => i.uid === uid);
        if (!entry) return res.status(404).json({ error: 'Предмет не найден в инвентаре' });
        const b = brainrotMap.get(entry.brainrotId);
        if (!b || !WITHDRAWABLE_IDS.includes(b.id)) {
            return res.status(400).json({ error: 'Этот предмет недоступен для вывода' });
        }
        if (!entry.withdrawableEligible && !req.isAdmin) {
            return res.status(400).json({ error: 'Предмет получен до первого пополнения' });
        }
        picked.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
    }

    const wObj = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        tgId: u.tgId,
        username: u.username || `id${u.tgId}`,
        robloxNick,
        items: picked,
        uid: picked[0].uid,
        brainrotName: picked.map(p => p.name).join(', '),
        brainrotPrice: picked.reduce((s, p) => s + p.price, 0),
        status: 'queued',
        operatorTargetNick: '',
        tradeExpiresAt: 0,
        createdAt: Date.now()
    };

    if (!pool) {
        memWithdrawals.set(wObj.id, wObj);
    } else {
        await pool.query(
            `INSERT INTO withdrawals (id, tg_id, username, roblox_nick, items, brainrot_name, brainrot_price, status, operator_target_nick, trade_expires_at, created_at)
             VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, 'queued', '', 0, $8)`,
            [wObj.id, wObj.tgId, wObj.username, wObj.robloxNick, JSON.stringify(wObj.items), wObj.brainrotName, wObj.brainrotPrice, wObj.createdAt]
        );
    }

    const updatedQueue = await getActiveWithdrawals();
    const myRow = updatedQueue.find(x => x.id === wObj.id) || { ...wObj, position: updatedQueue.length };

    if (ADMIN_CHAT_ID) {
        await tgApi('sendMessage', {
            chat_id: ADMIN_CHAT_ID,
            text: `Новая заявка на вывод #${wObj.id} (Позиция #${myRow.position})\nИгрок: @${wObj.username}\nRoblox: ${wObj.robloxNick}\nПредметы: ${wObj.brainrotName} (${wObj.brainrotPrice} монет)`
        });
    }

    res.json({ request: myRow });
})));

// ==================== ADMIN ROUTES ====================

function requireAdmin(req, res, next) {
    if (!req.isAdmin) return res.status(403).json({ error: 'Доступ запрещён' });
    next();
}

app.post('/api/admin/grant-coins', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const coins = Math.max(1, Math.min(100000, Math.floor(Number(req.body?.coins) || 100)));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    u.balance += coins;
    if (countAsDeposit) u.totalDeposited += coins;
    await saveUser(u);
    res.json(await buildStatePayload(u, true));
}));

app.post('/api/admin/grant-item', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const b = brainrotMap.get(String(req.body?.brainrotId || ''));
    if (!b) return res.status(400).json({ error: 'Брейнрот не найден' });
    const u = await getUser(req.tgUser.id, req.tgUser.username, req.tgUser.first_name);
    if (u.inventory.length >= 100) return res.status(400).json({ error: 'Инвентарь переполнен' });
    u.inventory.push({
        uid: crypto.randomBytes(6).toString('hex'),
        brainrotId: b.id,
        withdrawableEligible: true,
        obtainedAt: Date.now()
    });
    await saveUser(u);
    res.json(await buildStatePayload(u, true));
}));

app.get('/api/admin/deposits', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    if (!pool) {
        return res.json({ deposits: Array.from(memDeposits.values()).sort((a, b) => b.createdAt - a.createdAt) });
    }
    const r = await pool.query('SELECT * FROM deposits ORDER BY created_at DESC LIMIT 50');
    res.json({
        deposits: r.rows.map(row => ({
            id: row.id,
            tgId: Number(row.tg_id),
            username: row.username,
            robloxNick: row.roblox_nick,
            items: row.items || [],
            totalCoins: Number(row.total_coins) || 0,
            status: row.status,
            operatorTargetNick: row.operator_target_nick || '',
            createdAt: Number(row.created_at) || 0
        }))
    });
}));

app.post('/api/admin/deposits/assign', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const id = String(req.body?.depositId || '').trim().toUpperCase();
    const targetNick = String(req.body?.targetNick || '').trim();
    if (!targetNick) return res.status(400).json({ error: 'Укажите ник для трейда' });

    if (!pool) {
        const d = memDeposits.get(id);
        if (!d) return res.status(404).json({ error: 'Заявка не найдена' });
        d.operatorTargetNick = targetNick;
        d.status = 'waiting_trade';
        await tgApi('sendMessage', {
            chat_id: d.tgId,
            text: `Пополнение #${d.id}: у вас есть 5 минут, чтобы отправить трейд в Roblox на аккаунт ${targetNick}`
        });
        return res.json({ ok: true });
    }

    const r = await pool.query(
        `UPDATE deposits SET operator_target_nick = $1, status = 'waiting_trade' WHERE id = $2 RETURNING tg_id`,
        [targetNick, id]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Заявка не найдена' });
    await tgApi('sendMessage', {
        chat_id: Number(r.rows[0].tg_id),
        text: `Пополнение #${id}: у вас есть 5 минут, чтобы отправить трейд в Roblox на аккаунт ${targetNick}`
    });
    res.json({ ok: true });
}));

app.post('/api/admin/deposits/complete', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const id = String(req.body?.depositId || '').trim().toUpperCase();
    let dep = null;

    if (!pool) {
        dep = memDeposits.get(id);
        if (!dep || dep.status === 'completed') return res.status(400).json({ error: 'Заявка уже выполнена или не найдена' });
        dep.status = 'completed';
    } else {
        const r = await pool.query(`UPDATE deposits SET status = 'completed' WHERE id = $1 AND status != 'completed' RETURNING *`, [id]);
        if (!r.rows.length) return res.status(400).json({ error: 'Заявка уже выполнена или не найдена' });
        dep = {
            id: r.rows[0].id,
            tgId: Number(r.rows[0].tg_id),
            username: r.rows[0].username,
            totalCoins: Number(r.rows[0].total_coins) || 0
        };
    }

    const targetUser = await getUser(dep.tgId, dep.username);
    targetUser.balance += dep.totalCoins;
    targetUser.totalDeposited += dep.totalCoins;
    await saveUser(targetUser);

    await tgApi('sendMessage', {
        chat_id: dep.tgId,
        text: `Пополнение #${dep.id} выполнено! Начислено ${dep.totalCoins} монет.`
    });
    res.json({ ok: true });
}));

app.get('/api/admin/withdrawals', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    res.json({
        withdrawalsEnabled: await getWithdrawalsEnabled(),
        queue: await getActiveWithdrawals()
    });
}));

app.post('/api/admin/withdrawals/toggle', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    await setWithdrawalsEnabled(enabled);
    res.json({ withdrawalsEnabled: enabled });
}));

app.post('/api/admin/withdrawals/assign', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const id = String(req.body?.withdrawId || '').trim().toUpperCase();
    const targetNick = String(req.body?.targetNick || '').trim();
    if (!targetNick) return res.status(400).json({ error: 'Укажите ник на вывод' });
    const expiresAt = Date.now() + 5 * 60 * 1000;

    if (!pool) {
        const w = memWithdrawals.get(id);
        if (!w) return res.status(404).json({ error: 'Заявка не найдена' });
        w.operatorTargetNick = targetNick;
        w.status = 'waiting_trade';
        w.tradeExpiresAt = expiresAt;
        await tgApi('sendMessage', {
            chat_id: w.tgId,
            text: `Вывод #${w.id}: назначен ник ${targetNick}. У вас есть 5 минут, чтобы кинуть заявку в Roblox!`
        });
        return res.json({ ok: true });
    }

    const r = await pool.query(
        `UPDATE withdrawals SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3 RETURNING tg_id`,
        [targetNick, expiresAt, id]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'Заявка не найдена' });
    await tgApi('sendMessage', {
        chat_id: Number(r.rows[0].tg_id),
        text: `Вывод #${id}: назначен ник ${targetNick}. У вас есть 5 минут, чтобы кинуть заявку в Roblox!`
    });
    res.json({ ok: true });
}));

app.post('/api/admin/withdrawals/complete', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const id = String(req.body?.withdrawId || '').trim().toUpperCase();
    let w = null;

    if (!pool) {
        w = memWithdrawals.get(id);
        if (!w || w.status === 'completed') return res.status(400).json({ error: 'Заявка не найдена' });
        w.status = 'completed';
    } else {
        const r = await pool.query(`UPDATE withdrawals SET status = 'completed' WHERE id = $1 AND status != 'completed' RETURNING *`, [id]);
        if (!r.rows.length) return res.status(400).json({ error: 'Заявка не найдена' });
        w = {
            id: r.rows[0].id,
            tgId: Number(r.rows[0].tg_id),
            username: r.rows[0].username,
            items: r.rows[0].items || [],
            brainrotName: r.rows[0].brainrot_name
        };
    }

    const targetUser = await getUser(w.tgId, w.username);
    const removeUids = new Set((w.items || []).map(i => i.uid));
    targetUser.inventory = targetUser.inventory.filter(i => !removeUids.has(i.uid));
    await saveUser(targetUser);

    await tgApi('sendMessage', {
        chat_id: w.tgId,
        text: `Вывод #${w.id} (${w.brainrotName}) успешно выполнен!`
    });
    res.json({ ok: true });
}));

app.post('/api/admin/withdrawals/cancel', authMiddleware, requireAdmin, asyncHandler(async (req, res) => {
    const id = String(req.body?.withdrawId || '').trim().toUpperCase();
    if (!pool) {
        const w = memWithdrawals.get(id);
        if (!w) return res.status(404).json({ error: 'Заявка не найдена' });
        w.status = 'cancelled';
        return res.json({ ok: true });
    }
    await pool.query(`UPDATE withdrawals SET status = 'cancelled' WHERE id = $1`, [id]);
    res.json({ ok: true });
}));

// ==================== TELEGRAM WEBHOOK ====================

app.post(`/telegram/webhook/${WEBHOOK_SECRET}`, asyncHandler(async (req, res) => {
    const secretHeader = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (WEBHOOK_SECRET && secretHeader !== WEBHOOK_SECRET) {
        return res.sendStatus(403);
    }
    res.sendStatus(200);

    const msg = req.body?.message;
    if (!msg || !msg.chat) return;

    const text = String(msg.text || '').trim();
    if (text.startsWith('/start')) {
        await tgApi('sendMessage', {
            chat_id: msg.chat.id,
            text: 'Добро пожаловать в BrainAero! Открывай кейсы и прокачивай брейнротов.',
            reply_markup: {
                inline_keyboard: [[
                    { text: 'Играть в BrainAero', web_app: { url: WEBAPP_URL } }
                ]]
            }
        });
    }
}));

// ==================== ИНДЕКС КАРТИНОК + FALLBACK С GITHUB ====================

const CANONICAL_ASSET_NAMES = new Map([
    ['phon.png', 'Phon.png'],
    ['moneta.png', 'Moneta.png'],
    ['brainaerolooogo.png', 'BrainAeroLooogo.png'],
    ['strelka.png', 'Strelka.png'],
    ['tgk_case.png', 'TGK_Case.png'],
    ['username_case.png', 'Username_Case.png'],
    ['base_case.png', 'Base_Case.png'],
    ['autumn_case.png', 'Autumn_Case.png'],
    ['money_case.png', 'Money_Case.png'],
    ['winter_case.png', 'Winter_Case.png'],
    ['newyear_case.png', 'NewYear_Case.png'],
    ['royal_case.png', 'Royal_Case.png'],
    ['la_grande_combination.png', 'La_Grande_Combination.png'],
    ['nuclearo_dinasauro.png', 'Nuclearo_Dinasauro.png'],
    ['tang_tang_keletang.png', 'Tang_Tang_Keletang.png'],
    ['summer_base.png', 'Summer_Base.png'],
    ['taco_base.png', 'Taco_Base.png'],
    ['yes_examine.png', 'Yes_Examine.png'],
    ['quackini_snackini.png', 'Quackini_Snackini.png'],
    ['garama_and_madundung.png', 'Garama_and_Madundung.png'],
    ['burguro_and_fryuro.png', 'Burguro_and_Fryuro.png'],
    ['cerberus.png', 'Cerberus.png'],
    ['dragon_cannelloni.png', 'Dragon_Cannelloni.png']
]);

const assetFileIndex = new Map();
function buildAssetIndex(rootDir = __dirname, depth = 0) {
    if (depth > 4) return;
    let entries;
    try {
        entries = fs.readdirSync(rootDir, { withFileTypes: true });
    } catch {
        return;
    }
    for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        const fullPath = path.join(rootDir, entry.name);
        if (entry.isDirectory()) {
            buildAssetIndex(fullPath, depth + 1);
        } else if (entry.isFile()) {
            const lower = entry.name.toLowerCase();
            if (CANONICAL_ASSET_NAMES.has(lower) && !assetFileIndex.has(lower)) {
                assetFileIndex.set(lower, fullPath);
            }
        }
    }
}
buildAssetIndex();

app.get('*', (req, res) => {
    const baseName = path.basename(req.path || '').toLowerCase();
    if (CANONICAL_ASSET_NAMES.has(baseName)) {
        const fullPath = assetFileIndex.get(baseName);
        if (fullPath && fs.existsSync(fullPath)) {
            return res.sendFile(fullPath);
        }
        const canonical = CANONICAL_ASSET_NAMES.get(baseName);
        return res.redirect(302, `${GITHUB_RAW_BASE}/${encodeURIComponent(canonical)}`);
    }
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'Маршрут не найден' });
    }
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((err, req, res, next) => {
    console.error('Unhandled route error:', err.message);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

(async () => {
    try {
        await initDb();
        console.log('PostgreSQL initialized and migrated');
    } catch (err) {
        console.error('Database init warning:', err.message);
    }

    app.listen(PORT, '0.0.0.0', async () => {
        console.log(`BrainAero listening on port ${PORT} | indexed assets: ${assetFileIndex.size}/${CANONICAL_ASSET_NAMES.size}`);
        if (BOT_TOKEN && WEBAPP_URL) {
            await tgApi('setWebhook', {
                url: `${WEBAPP_URL}/telegram/webhook/${WEBHOOK_SECRET}`,
                secret_token: WEBHOOK_SECRET
            });
            await tgApi('setChatMenuButton', {
                menu_button: {
                    type: 'web_app',
                    text: 'Играть',
                    web_app: { url: WEBAPP_URL }
                }
            });
        }
    });
})();
