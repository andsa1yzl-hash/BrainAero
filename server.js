'use strict';

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || '').trim().replace(/\/+$/, '');
const WEBHOOK_SECRET = String(process.env.WEBHOOK_SECRET || '').trim();
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || '').trim();

const ADMIN_IDS = new Set(
    [process.env.ADMIN_TG_ID, process.env.ADMIN_IDS]
        .filter(Boolean)
        .join(',')
        .split(',')
        .map(s => Number(s.trim()))
        .filter(Boolean)
);

const pool = DATABASE_URL
    ? new Pool({
          connectionString: DATABASE_URL,
          ssl: { rejectUnauthorized: false }
      })
    : null;

app.use(express.json({ limit: '256kb' }));

/* ================= ЛОКАЛЬНАЯ РАЗДАЧА СТАТИКИ С RENDER ================= */
app.use('/Brainrots', express.static(path.join(__dirname, 'Brainrots')));
app.use('/cases', express.static(path.join(__dirname, 'cases')));
app.use('/fonts', express.static(path.join(__dirname, 'fonts')));

// Локальные файлы из корня репозитория (только разрешённые ассеты, без выдачи server.js / .env)
const ROOT_ASSETS = new Set([
    'Advent.png',
    'BrainAeroLooogo.png',
    'Moneta.png',
    'Phon.png',
    'Strelka.png',
    'bannner.png'
]);

app.get('/:assetName', (req, res, next) => {
    const name = String(req.params.assetName || '');
    if (!ROOT_ASSETS.has(name)) return next();
    const filePath = path.join(__dirname, name);
    if (fs.existsSync(filePath)) return res.sendFile(filePath);
    res.status(404).end();
});

// Локальный CSS для шрифта Unbounded (если файлы лежат в /fonts)
app.get('/fonts/unbounded.css', (req, res) => {
    res.type('text/css').send(`
        @font-face {
            font-family: 'Unbounded';
            src: url('/fonts/Unbounded-Variable.woff2') format('woff2'),
                 url('/fonts/Unbounded-Variable.ttf') format('truetype');
            font-weight: 200 900;
            font-style: normal;
            font-display: swap;
        }
    `);
});

app.get('/telegram-web-app.js', (req, res) => {
    const localSdk = path.join(__dirname, 'telegram-web-app.js');
    if (fs.existsSync(localSdk)) return res.sendFile(localSdk);
    res.type('application/javascript').send('window.Telegram = window.Telegram || {};');
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/api/ping', (req, res) => {
    res.json({ ok: true, ts: Date.now() });
});

/* ================= КОНФИГУРАЦИЯ И КАТАЛОГ (ТОЛЬКО ЛОКАЛЬНЫЕ ФАЙЛЫ РЕПОЗИТОРИЯ) ================= */
const CONFIG = {
    minDepositForWithdraw: 41,
    rtpFactor: 0.94,
    maxUpgradeChance: 75,
    caseMinDropRatio: 0.48,
    caseProfitChance: 0.42,
    freeCaseCooldownMs: 86400000,
    requiredChannelUsername: '@BrainrotAero',
    requiredNickTag: '@BrainAeroBot',
    coinImg: '/Moneta.png',
    logoImg: '/BrainAeroLooogo.png',
    arrowImg: '/Strelka.png',
    bgImg: '/Phon.png',
    bannerImg: '/bannner.png',
    withdrawableIds: ['summer_base', 'taco_base', 'yes_examine', 'quackini_snackini']
};

const BRAINROTS = [
    { id: 'bunny_base', name: 'Bunny Base', price: 10, img: '/Brainrots/BunnyBase.webp' },
    { id: 'la_breakfast', name: 'La Breakfast', price: 18, img: '/Brainrots/LaBreakfast.webp' },
    { id: 'los_amigos', name: 'Los Amigos', price: 32, img: '/Brainrots/LosAmigos.webp' },
    { id: 'noo_examen', name: 'Noo Examen', price: 55, img: '/Brainrots/NooExamen.webp' },
    { id: 'pot_of_gold', name: 'Pot Of Gold Base', price: 95, img: '/Brainrots/PotOfGoldBase.webp' },
    { id: 'rose_base', name: 'Rose Base', price: 150, img: '/Brainrots/RoseBase.webp' },
    { id: 'summer_base', name: 'Summer Base', price: 240, img: '/Brainrots/SummerBase.webp' },
    { id: 'taco_base', name: 'Taco Base', price: 380, img: '/Brainrots/TacoBase.webp' },
    { id: 'yes_examine', name: 'Yes Examine', price: 560, img: '/Brainrots/YesExamine.webp' },
    { id: 'quackini_snackini', name: 'Quackini Snackini', price: 850, img: '/Brainrots/QuackiniSnackini.webp' }
];

const CASES = [
    {
        id: 'tg_case',
        type: 'free_tg',
        name: 'ТГК кейс',
        price: 0,
        img: '/cases/Telegram_case.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        rewards: [2, 3, 4, 5, 6]
    },
    {
        id: 'nick_case',
        type: 'free_nick',
        name: 'Юзернейм кейс',
        price: 0,
        img: '/cases/User_case.png',
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        rewards: [2, 3, 4, 5, 6]
    },
    {
        id: 'basic_case',
        type: 'paid',
        name: 'Базовый кейс',
        price: 15,
        img: '/cases/Base_case.png',
        barColor: 'linear-gradient(90deg, #22b573, #157a4c)',
        poolIds: ['bunny_base', 'la_breakfast', 'los_amigos']
    },
    {
        id: 'autumn_case',
        type: 'paid',
        name: 'Осенний кейс',
        price: 30,
        img: '/cases/Autumn_case.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #b8142a)',
        poolIds: ['la_breakfast', 'los_amigos', 'noo_examen', 'pot_of_gold']
    },
    {
        id: 'money_case',
        type: 'paid',
        name: 'Денежный кейс',
        price: 65,
        img: '/cases/Money_case.png',
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        poolIds: ['los_amigos', 'noo_examen', 'pot_of_gold', 'rose_base']
    },
    {
        id: 'winter_case',
        type: 'paid',
        name: 'Зимний кейс',
        price: 130,
        img: '/cases/Winter_case.png',
        barColor: 'linear-gradient(90deg, #157a4c, #22b573)',
        poolIds: ['pot_of_gold', 'rose_base', 'summer_base', 'taco_base']
    },
    {
        id: 'newyear_case',
        type: 'paid',
        name: 'Новогодний кейс',
        price: 250,
        img: '/cases/NewYear_case.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        poolIds: ['rose_base', 'summer_base', 'taco_base', 'yes_examine']
    },
    {
        id: 'royal_case',
        type: 'paid',
        name: 'Королевский кейс',
        price: 450,
        img: '/cases/King_case.png',
        barColor: 'linear-gradient(90deg, #c91c32, #ef2b44)',
        poolIds: ['summer_base', 'taco_base', 'yes_examine', 'quackini_snackini']
    }
];

const DEPOSIT_CATALOG = BRAINROTS.map(b => ({
    id: `dep_${b.id}`,
    name: b.name,
    price: b.price,
    img: b.img
}));

/* ================= ИНИЦИАЛИЗАЦИЯ POSTGRESQL ================= */
const memUsers = new Map();
const memDeposits = [];
const memWithdrawals = [];
let withdrawalsEnabled = true;

async function initDatabase() {
    if (!pool) return;
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id BIGINT PRIMARY KEY,
            username TEXT NOT NULL DEFAULT '',
            first_name TEXT NOT NULL DEFAULT '',
            balance INTEGER NOT NULL DEFAULT 0,
            total_deposited INTEGER NOT NULL DEFAULT 0,
            inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
            best_drop JSONB,
            next_tg_case_at BIGINT NOT NULL DEFAULT 0,
            next_nick_case_at BIGINT NOT NULL DEFAULT 0,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS deposits (
            id TEXT PRIMARY KEY,
            user_id BIGINT NOT NULL,
            username TEXT NOT NULL,
            roblox_nick TEXT NOT NULL,
            items JSONB NOT NULL,
            total_coins INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            operator_target_nick TEXT NOT NULL DEFAULT '',
            created_at BIGINT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS withdrawals (
            id TEXT PRIMARY KEY,
            user_id BIGINT NOT NULL,
            username TEXT NOT NULL,
            roblox_nick TEXT NOT NULL,
            items JSONB NOT NULL,
            brainrot_name TEXT NOT NULL,
            brainrot_price INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued',
            operator_target_nick TEXT NOT NULL DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
    `);
    const st = await pool.query(`SELECT value FROM settings WHERE key = 'withdrawals_enabled'`);
    if (st.rows.length) {
        withdrawalsEnabled = st.rows[0].value !== 'false';
    }
}

async function getOrCreateUser(tgUser) {
    const id = Number(tgUser.id);
    const username = String(tgUser.username || tgUser.first_name || `id${id}`).replace(/^@/, '');
    const firstName = String(tgUser.first_name || '');

    if (!pool) {
        if (!memUsers.has(id)) {
            memUsers.set(id, {
                id,
                username,
                firstName,
                balance: 0,
                totalDeposited: 0,
                inventory: [],
                bestDrop: null,
                nextTgCaseAt: 0,
                nextNickCaseAt: 0
            });
        }
        return memUsers.get(id);
    }

    const res = await pool.query(
        `INSERT INTO users (id, username, first_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET
            username = CASE WHEN EXCLUDED.username <> '' THEN EXCLUDED.username ELSE users.username END,
            first_name = CASE WHEN EXCLUDED.first_name <> '' THEN EXCLUDED.first_name ELSE users.first_name END,
            updated_at = NOW()
         RETURNING *`,
        [id, username, firstName]
    );
    const row = res.rows[0];
    return {
        id: Number(row.id),
        username: row.username,
        firstName: row.first_name,
        balance: Number(row.balance),
        totalDeposited: Number(row.total_deposited),
        inventory: Array.isArray(row.inventory) ? row.inventory : [],
        bestDrop: row.best_drop || null,
        nextTgCaseAt: Number(row.next_tg_case_at),
        nextNickCaseAt: Number(row.next_nick_case_at)
    };
}

async function saveUser(u) {
    if (!pool) {
        memUsers.set(u.id, u);
        return;
    }
    await pool.query(
        `UPDATE users SET
            balance = $2,
            total_deposited = $3,
            inventory = $4::jsonb,
            best_drop = $5::jsonb,
            next_tg_case_at = $6,
            next_nick_case_at = $7,
            updated_at = NOW()
         WHERE id = $1`,
        [
            u.id,
            Math.round(u.balance),
            Math.round(u.totalDeposited),
            JSON.stringify(u.inventory),
            u.bestDrop ? JSON.stringify(u.bestDrop) : null,
            u.nextTgCaseAt,
            u.nextNickCaseAt
        ]
    );
}

async function getActiveWithdrawals() {
    if (!pool) {
        return memWithdrawals.filter(w => w.status === 'queued' || w.status === 'waiting_trade');
    }
    const res = await pool.query(
        `SELECT * FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`
    );
    return res.rows.map(r => ({
        id: r.id,
        userId: Number(r.user_id),
        username: r.username,
        robloxNick: r.roblox_nick,
        items: r.items || [],
        brainrotName: r.brainrot_name,
        brainrotPrice: Number(r.brainrot_price),
        status: r.status,
        operatorTargetNick: r.operator_target_nick,
        tradeExpiresAt: Number(r.trade_expires_at),
        createdAt: Number(r.created_at)
    }));
}

async function serializeUserState(u) {
    const activeQueue = await getActiveWithdrawals();
    const myRequests = activeQueue
        .filter(w => w.userId === u.id)
        .map(w => {
            const posIdx = activeQueue.findIndex(x => x.id === w.id);
            return { ...w, position: posIdx >= 0 ? posIdx + 1 : null };
        });

    return {
        balance: u.balance,
        totalDeposited: u.totalDeposited,
        canWithdrawByDeposit: u.totalDeposited >= CONFIG.minDepositForWithdraw,
        inventory: u.inventory,
        bestDrop: u.bestDrop,
        nextTgCaseAt: u.nextTgCaseAt,
        nextNickCaseAt: u.nextNickCaseAt,
        isAdmin: ADMIN_IDS.has(u.id),
        withdrawalsEnabled,
        myRequests,
        queueLength: activeQueue.length
    };
}

/* ================= TELEGRAM BOT API (ЧЕРЕЗ ХОСТ API.TELEGRAM.ORG) ================= */
function callTelegramApi(method, payload) {
    if (!BOT_TOKEN) return Promise.resolve(null);
    const https = require('https');
    const body = JSON.stringify(payload);
    return new Promise(resolve => {
        const req = https.request(
            {
                hostname: 'api.telegram.org',
                path: `/bot${BOT_TOKEN}/${method}`,
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(body)
                }
            },
            res => {
                let raw = '';
                res.on('data', chunk => (raw += chunk));
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(raw));
                    } catch {
                        resolve(null);
                    }
                });
            }
        );
        req.on('error', () => resolve(null));
        req.write(body);
        req.end();
    });
}

async function isChannelMember(userId) {
    if (!BOT_TOKEN) return true;
    const res = await callTelegramApi('getChatMember', {
        chat_id: CONFIG.requiredChannelUsername,
        user_id: userId
    });
    const status = res?.result?.status;
    return ['creator', 'administrator', 'member'].includes(status);
}

app.post('/telegram-webhook', async (req, res) => {
    if (WEBHOOK_SECRET && req.headers['x-telegram-bot-api-secret-token'] !== WEBHOOK_SECRET) {
        return res.status(403).end();
    }
    res.sendStatus(200);
    const msg = req.body?.message;
    if (!msg || !msg.chat?.id) return;
    const text = String(msg.text || '').trim();
    if (text.startsWith('/start') && WEBAPP_URL) {
        await callTelegramApi('sendPhoto', {
            chat_id: msg.chat.id,
            photo: `${WEBAPP_URL}/bannner.png`,
            caption: 'Добро пожаловать в BrainAero! Открывай кейсы и прокачивай брейнротов.',
            reply_markup: {
                inline_keyboard: [
                    [{ text: 'Играть в BrainAero', web_app: { url: `${WEBAPP_URL}/` } }]
                ]
            }
        });
    }
});

/* ================= ВАЛИДАЦИЯ INITDATA ================= */
function verifyTelegramInitData(initData) {
    if (!initData || typeof initData !== 'string') return null;
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;

    if (BOT_TOKEN) {
        const pairs = [];
        for (const [k, v] of params.entries()) {
            if (k !== 'hash') pairs.push(`${k}=${v}`);
        }
        pairs.sort();
        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const computedHash = crypto.createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex');
        if (computedHash !== hash) return null;
    }

    const rawUser = params.get('user');
    if (!rawUser) return null;
    try {
        const parsed = JSON.parse(rawUser);
        return parsed && parsed.id ? parsed : null;
    } catch {
        return null;
    }
}

async function authMiddleware(req, res, next) {
    try {
        const tgUser = verifyTelegramInitData(req.headers['x-telegram-init-data']);
        if (!tgUser) return res.status(401).json({ error: 'Недействительная сессия Telegram WebApp' });
        req.tgUser = tgUser;
        req.user = await getOrCreateUser(tgUser);
        next();
    } catch (e) {
        res.status(500).json({ error: 'Ошибка авторизации' });
    }
}

function adminMiddleware(req, res, next) {
    if (!ADMIN_IDS.has(req.user.id)) return res.status(403).json({ error: 'Доступ запрещён' });
    next();
}

/* ================= API МАРШРУТЫ ================= */
app.get('/api/public-config', (req, res) => {
    res.json({
        ...CONFIG,
        brainrots: BRAINROTS,
        cases: CASES,
        depositCatalog: DEPOSIT_CATALOG
    });
});

app.get('/api/state', authMiddleware, async (req, res) => {
    res.json(await serializeUserState(req.user));
});

app.post('/api/cases/open', authMiddleware, async (req, res) => {
    const u = req.user;
    const caseId = String(req.body?.caseId || '');
    const mult = Math.max(1, Math.min(10, Math.floor(Number(req.body?.mult) || 1)));
    const c = CASES.find(x => x.id === caseId);
    if (!c) return res.status(404).json({ error: 'Кейс не найден' });

    const now = Date.now();
    if (c.type === 'free_tg') {
        if (now < u.nextTgCaseAt) return res.status(400).json({ error: 'Кейс ещё на перезарядке' });
        const subOk = await isChannelMember(u.id);
        if (!subOk) return res.status(400).json({ error: `Подпишитесь на канал ${CONFIG.requiredChannelUsername}` });
        const reward = c.rewards[crypto.randomInt(0, c.rewards.length)];
        u.balance += reward;
        u.nextTgCaseAt = now + CONFIG.freeCaseCooldownMs;
        await saveUser(u);
        return res.json({
            ...(await serializeUserState(u)),
            isFreeCoinDrop: true,
            rewardCoins: reward,
            drops: [{ brainrotId: `coin_${reward}`, price: reward, isCoin: true }]
        });
    }

    if (c.type === 'free_nick') {
        if (!u.firstName.includes(CONFIG.requiredNickTag) && !u.username.includes(CONFIG.requiredNickTag.replace('@', ''))) {
            return res.status(400).json({ error: `Добавьте ${CONFIG.requiredNickTag} в имя профиля Telegram` });
        }
        if (now < u.nextNickCaseAt) return res.status(400).json({ error: 'Кейс ещё на перезарядке' });
        const reward = c.rewards[crypto.randomInt(0, c.rewards.length)];
        u.balance += reward;
        u.nextNickCaseAt = now + CONFIG.freeCaseCooldownMs;
        await saveUser(u);
        return res.json({
            ...(await serializeUserState(u)),
            isFreeCoinDrop: true,
            rewardCoins: reward,
            drops: [{ brainrotId: `coin_${reward}`, price: reward, isCoin: true }]
        });
    }

    const totalCost = c.price * mult;
    if (u.balance < totalCost) return res.status(400).json({ error: 'Недостаточно монет' });
    if (u.inventory.length + mult > 100) return res.status(400).json({ error: 'Инвентарь переполнен' });

    u.balance -= totalCost;
    const balanceAfterDebit = u.balance;

    const minPrice = Math.floor(c.price * CONFIG.caseMinDropRatio);
    const poolItems = (c.poolIds || [])
        .map(id => BRAINROTS.find(b => b.id === id))
        .filter(b => b && b.price >= minPrice);
    const effectivePool = poolItems.length ? poolItems : [BRAINROTS[0]];

    const drops = [];
    for (let i = 0; i < mult; i++) {
        const profitPool = effectivePool.filter(b => b.price >= c.price);
        const lossPool = effectivePool.filter(b => b.price < c.price);
        const isProfit = crypto.randomInt(0, 10000) / 10000 < CONFIG.caseProfitChance;
        const pickFrom = (isProfit && profitPool.length) ? profitPool : (lossPool.length ? lossPool : effectivePool);
        const won = pickFrom[crypto.randomInt(0, pickFrom.length)];

        u.inventory.push({
            uid: crypto.randomUUID(),
            brainrotId: won.id,
            withdrawableEligible: u.totalDeposited >= CONFIG.minDepositForWithdraw,
            obtainedAt: now
        });
        if (!u.bestDrop || won.price > u.bestDrop.price) {
            u.bestDrop = { id: won.id, name: won.name, price: won.price, img: won.img };
        }
        drops.push({ brainrotId: won.id, price: won.price });
    }

    await saveUser(u);
    res.json({
        ...(await serializeUserState(u)),
        balanceAfterDebit,
        drops
    });
});

app.post('/api/upgrade', authMiddleware, async (req, res) => {
    const u = req.user;
    const sourceUid = String(req.body?.sourceUid || '');
    const targetBrainrotId = String(req.body?.targetBrainrotId || '');

    const idx = u.inventory.findIndex(i => i.uid === sourceUid);
    if (idx === -1) return res.status(404).json({ error: 'Исходный предмет не найден' });

    const sourceEntry = u.inventory[idx];
    const src = BRAINROTS.find(b => b.id === sourceEntry.brainrotId);
    const target = BRAINROTS.find(b => b.id === targetBrainrotId);
    if (!src || !target || target.price <= src.price) {
        return res.status(400).json({ error: 'Некорректная цель апгрейда' });
    }

    const rawChance = (src.price / target.price) * CONFIG.rtpFactor * 100;
    const chance = Math.max(1, Math.min(CONFIG.maxUpgradeChance, Number(rawChance.toFixed(2))));
    const winZoneDeg = (chance / 100) * 360;

    const rollDeg = crypto.randomInt(0, 36000) / 100;
    const win = rollDeg <= winZoneDeg;

    u.inventory.splice(idx, 1);

    if (win) {
        u.inventory.push({
            uid: crypto.randomUUID(),
            brainrotId: target.id,
            withdrawableEligible: sourceEntry.withdrawableEligible || u.totalDeposited >= CONFIG.minDepositForWithdraw,
            obtainedAt: Date.now()
        });
        if (!u.bestDrop || target.price > u.bestDrop.price) {
            u.bestDrop = { id: target.id, name: target.name, price: target.price, img: target.img };
        }
    }

    await saveUser(u);
    res.json({
        ...(await serializeUserState(u)),
        win,
        chance,
        stopDeg: rollDeg
    });
});

app.post('/api/inventory/sell', authMiddleware, async (req, res) => {
    const u = req.user;
    const uid = String(req.body?.uid || '');
    const idx = u.inventory.findIndex(i => i.uid === uid);
    if (idx === -1) return res.status(404).json({ error: 'Предмет не найден' });

    const activeW = await getActiveWithdrawals();
    const inQueue = activeW.some(w => w.uid === uid || w.items?.some(s => s.uid === uid));
    if (inQueue) return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });

    const [removed] = u.inventory.splice(idx, 1);
    const b = BRAINROTS.find(x => x.id === removed.brainrotId);
    const gained = b ? b.price : 0;
    u.balance += gained;

    await saveUser(u);
    res.json({ ...(await serializeUserState(u)), gained });
});

app.post('/api/inventory/sell-all', authMiddleware, async (req, res) => {
    const u = req.user;
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => {
        if (w.uid) lockedUids.add(w.uid);
        if (Array.isArray(w.items)) w.items.forEach(s => s.uid && lockedUids.add(s.uid));
    });

    let gained = 0;
    const kept = [];
    for (const item of u.inventory) {
        if (lockedUids.has(item.uid)) {
            kept.push(item);
        } else {
            const b = BRAINROTS.find(x => x.id === item.brainrotId);
            gained += b ? b.price : 0;
        }
    }
    u.inventory = kept;
    u.balance += gained;

    await saveUser(u);
    res.json({ ...(await serializeUserState(u)), gained });
});

/* ================= ПОПОЛНЕНИЯ И ВЫВОДЫ ================= */
app.post('/api/deposits', authMiddleware, async (req, res) => {
    const robloxNick = String(req.body?.robloxNick || '').trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox' });
    }
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = [];
    let totalCoins = 0;
    let totalQty = 0;

    for (const row of rawItems) {
        const cat = DEPOSIT_CATALOG.find(c => c.id === row.id);
        const qty = Math.max(0, Math.min(10, Math.floor(Number(row.qty) || 0)));
        if (cat && qty > 0) {
            items.push({ id: cat.id, name: cat.name, price: cat.price, qty });
            totalCoins += cat.price * qty;
            totalQty += qty;
        }
    }
    if (totalQty <= 0 || totalQty > 10) {
        return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
    }

    const dep = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        userId: req.user.id,
        username: req.user.username,
        robloxNick,
        items,
        totalCoins,
        status: 'pending',
        operatorTargetNick: '',
        createdAt: Date.now()
    };

    if (pool) {
        await pool.query(
            `INSERT INTO deposits (id, user_id, username, roblox_nick, items, total_coins, status, operator_target_nick, created_at)
             VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9)`,
            [dep.id, dep.userId, dep.username, dep.robloxNick, JSON.stringify(dep.items), dep.totalCoins, dep.status, dep.operatorTargetNick, dep.createdAt]
        );
    } else {
        memDeposits.unshift(dep);
    }

    if (ADMIN_CHAT_ID) {
        await callTelegramApi('sendMessage', {
            chat_id: ADMIN_CHAT_ID,
            text: `Новая заявка на пополнение #${dep.id}\nИгрок: @${dep.username} (Roblox: ${dep.robloxNick})\nСумма: ${dep.totalCoins}`
        });
    }

    res.json({ deposit: dep });
});

app.get('/api/deposits/my', authMiddleware, async (req, res) => {
    const id = String(req.query.id || '');
    if (pool) {
        const r = await pool.query(`SELECT * FROM deposits WHERE id = $1 AND user_id = $2`, [id, req.user.id]);
        if (!r.rows.length) return res.json({ deposit: null });
        const row = r.rows[0];
        return res.json({
            deposit: {
                id: row.id,
                userId: Number(row.user_id),
                username: row.username,
                robloxNick: row.roblox_nick,
                items: row.items,
                totalCoins: Number(row.total_coins),
                status: row.status,
                operatorTargetNick: row.operator_target_nick,
                createdAt: Number(row.created_at)
            }
        });
    }
    const dep = memDeposits.find(d => d.id === id && d.userId === req.user.id) || null;
    res.json({ deposit: dep });
});

app.get('/api/withdrawals/status', authMiddleware, async (req, res) => {
    res.json(await serializeUserState(req.user));
});

app.post('/api/withdrawals', authMiddleware, async (req, res) => {
    const u = req.user;
    if (!withdrawalsEnabled) return res.status(400).json({ error: 'Выводы временно закрыты' });
    if (u.totalDeposited < CONFIG.minDepositForWithdraw && !ADMIN_IDS.has(u.id)) {
        return res.status(400).json({ error: `Для вывода требуется пополнение от ${CONFIG.minDepositForWithdraw}` });
    }

    const robloxNick = String(req.body?.robloxNick || '').trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox' });
    }

    const uids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.map(String) : [];
    if (!uids.length) return res.status(400).json({ error: 'Не выбраны предметы для вывода' });

    const picked = [];
    for (const uid of uids) {
        const entry = u.inventory.find(i => i.uid === uid);
        const b = entry ? BRAINROTS.find(x => x.id === entry.brainrotId) : null;
        if (!entry || !b || !CONFIG.withdrawableIds.includes(b.id)) {
            return res.status(400).json({ error: 'Один из предметов недоступен для вывода' });
        }
        if (!entry.withdrawableEligible && !ADMIN_IDS.has(u.id)) {
            return res.status(400).json({ error: 'Предмет получен до первого пополнения' });
        }
        picked.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
    }

    const reqObj = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        userId: u.id,
        username: u.username,
        robloxNick,
        items: picked,
        brainrotName: picked.map(p => p.name).join(', '),
        brainrotPrice: picked.reduce((s, p) => s + p.price, 0),
        status: 'queued',
        operatorTargetNick: '',
        tradeExpiresAt: 0,
        createdAt: Date.now()
    };

    if (pool) {
        await pool.query(
            `INSERT INTO withdrawals (id, user_id, username, roblox_nick, items, brainrot_name, brainrot_price, status, operator_target_nick, trade_expires_at, created_at)
             VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11)`,
            [reqObj.id, reqObj.userId, reqObj.username, reqObj.robloxNick, JSON.stringify(reqObj.items), reqObj.brainrotName, reqObj.brainrotPrice, reqObj.status, reqObj.operatorTargetNick, reqObj.tradeExpiresAt, reqObj.createdAt]
        );
    } else {
        memWithdrawals.push(reqObj);
    }

    const activeQueue = await getActiveWithdrawals();
    if (ADMIN_CHAT_ID) {
        await callTelegramApi('sendMessage', {
            chat_id: ADMIN_CHAT_ID,
            text: `Новая заявка на вывод #${reqObj.id}\nИгрок: @${reqObj.username} (Roblox: ${reqObj.robloxNick})\nПредметы: ${reqObj.brainrotName}`
        });
    }

    res.json({ request: { ...reqObj, position: activeQueue.length } });
});

/* ================= АДМИН-МАРШРУТЫ ================= */
app.post('/api/admin/grant-coins', authMiddleware, adminMiddleware, async (req, res) => {
    const coins = Math.max(1, Math.min(100000, Math.floor(Number(req.body?.coins) || 0)));
    req.user.balance += coins;
    if (req.body?.countAsDeposit) req.user.totalDeposited += coins;
    await saveUser(req.user);
    res.json(await serializeUserState(req.user));
});

app.post('/api/admin/grant-item', authMiddleware, adminMiddleware, async (req, res) => {
    const b = BRAINROTS.find(x => x.id === String(req.body?.brainrotId || ''));
    if (!b) return res.status(404).json({ error: 'Предмет не найден' });
    req.user.inventory.push({
        uid: crypto.randomUUID(),
        brainrotId: b.id,
        withdrawableEligible: true,
        obtainedAt: Date.now()
    });
    await saveUser(req.user);
    res.json(await serializeUserState(req.user));
});

app.get('/api/admin/deposits', authMiddleware, adminMiddleware, async (req, res) => {
    if (pool) {
        const r = await pool.query(`SELECT * FROM deposits ORDER BY created_at DESC LIMIT 50`);
        return res.json({
            deposits: r.rows.map(row => ({
                id: row.id,
                userId: Number(row.user_id),
                username: row.username,
                robloxNick: row.roblox_nick,
                items: row.items,
                totalCoins: Number(row.total_coins),
                status: row.status,
                operatorTargetNick: row.operator_target_nick,
                createdAt: Number(row.created_at)
            }))
        });
    }
    res.json({ deposits: memDeposits.slice(0, 50) });
});

app.post('/api/admin/deposits/assign', authMiddleware, adminMiddleware, async (req, res) => {
    const id = String(req.body?.depositId || '');
    const targetNick = String(req.body?.targetNick || '').trim();
    if (pool) {
        await pool.query(`UPDATE deposits SET operator_target_nick = $2, status = 'waiting_trade' WHERE id = $1`, [id, targetNick]);
    } else {
        const dep = memDeposits.find(d => d.id === id);
        if (dep) {
            dep.operatorTargetNick = targetNick;
            dep.status = 'waiting_trade';
        }
    }
    res.json({ ok: true });
});

app.post('/api/admin/deposits/complete', authMiddleware, adminMiddleware, async (req, res) => {
    const id = String(req.body?.depositId || '');
    if (pool) {
        const r = await pool.query(`SELECT * FROM deposits WHERE id = $1`, [id]);
        if (!r.rows.length || r.rows[0].status === 'completed') {
            return res.status(400).json({ error: 'Заявка уже закрыта или не найдена' });
        }
        const dep = r.rows[0];
        await pool.query(`UPDATE deposits SET status = 'completed' WHERE id = $1`, [id]);
        await pool.query(
            `UPDATE users SET balance = balance + $2, total_deposited = total_deposited + $2 WHERE id = $1`,
            [Number(dep.user_id), Number(dep.total_coins)]
        );
        return res.json({ ok: true });
    }
    const dep = memDeposits.find(d => d.id === id);
    if (!dep || dep.status === 'completed') return res.status(400).json({ error: 'Заявка уже закрыта или не найдена' });
    dep.status = 'completed';
    const targetUser = memUsers.get(dep.userId);
    if (targetUser) {
        targetUser.balance += dep.totalCoins;
        targetUser.totalDeposited += dep.totalCoins;
    }
    res.json({ ok: true });
});

app.get('/api/admin/withdrawals', authMiddleware, adminMiddleware, async (req, res) => {
    const queue = (await getActiveWithdrawals()).map((w, i) => ({ ...w, position: i + 1 }));
    res.json({ withdrawalsEnabled, queue });
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, adminMiddleware, async (req, res) => {
    withdrawalsEnabled = Boolean(req.body?.enabled);
    if (pool) {
        await pool.query(
            `INSERT INTO settings (key, value) VALUES ('withdrawals_enabled', $1)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
            [String(withdrawalsEnabled)]
        );
    }
    res.json({ withdrawalsEnabled });
});

app.post('/api/admin/withdrawals/assign', authMiddleware, adminMiddleware, async (req, res) => {
    const id = String(req.body?.withdrawId || '');
    const targetNick = String(req.body?.targetNick || '').trim();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    if (pool) {
        await pool.query(
            `UPDATE withdrawals SET operator_target_nick = $2, status = 'waiting_trade', trade_expires_at = $3 WHERE id = $1`,
            [id, targetNick, expiresAt]
        );
    } else {
        const w = memWithdrawals.find(x => x.id === id);
        if (w) {
            w.operatorTargetNick = targetNick;
            w.status = 'waiting_trade';
            w.tradeExpiresAt = expiresAt;
        }
    }
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/complete', authMiddleware, adminMiddleware, async (req, res) => {
    const id = String(req.body?.withdrawId || '');
    if (pool) {
        const r = await pool.query(`SELECT * FROM withdrawals WHERE id = $1`, [id]);
        if (!r.rows.length) return res.status(404).json({ error: 'Заявка не найдена' });
        const w = r.rows[0];
        await pool.query(`UPDATE withdrawals SET status = 'completed' WHERE id = $1`, [id]);
        const uRes = await pool.query(`SELECT inventory FROM users WHERE id = $1`, [Number(w.user_id)]);
        if (uRes.rows.length) {
            const removeUids = new Set((w.items || []).map(i => i.uid));
            const nextInv = (uRes.rows[0].inventory || []).filter(i => !removeUids.has(i.uid));
            await pool.query(`UPDATE users SET inventory = $2::jsonb WHERE id = $1`, [Number(w.user_id), JSON.stringify(nextInv)]);
        }
        return res.json({ ok: true });
    }
    const w = memWithdrawals.find(x => x.id === id);
    if (!w) return res.status(404).json({ error: 'Заявка не найдена' });
    w.status = 'completed';
    const targetUser = memUsers.get(w.userId);
    if (targetUser) {
        const removeUids = new Set((w.items || []).map(i => i.uid));
        targetUser.inventory = targetUser.inventory.filter(i => !removeUids.has(i.uid));
    }
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/cancel', authMiddleware, adminMiddleware, async (req, res) => {
    const id = String(req.body?.withdrawId || '');
    if (pool) {
        await pool.query(`UPDATE withdrawals SET status = 'cancelled' WHERE id = $1`, [id]);
    } else {
        const w = memWithdrawals.find(x => x.id === id);
        if (w) w.status = 'cancelled';
    }
    res.json({ ok: true });
});

/* ================= ЗАПУСК СЕРВЕРА ================= */
initDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`BrainAero server listening on port ${PORT}`);
            if (BOT_TOKEN && WEBAPP_URL) {
                callTelegramApi('setWebhook', {
                    url: `${WEBAPP_URL}/telegram-webhook`,
                    secret_token: WEBHOOK_SECRET || undefined
                });
            }
        });
    })
    .catch(err => {
        console.error('Database init error:', err);
        process.exit(1);
    });
