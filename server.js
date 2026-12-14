'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 10000;
const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const WEBHOOK_SECRET = String(process.env.WEBHOOK_SECRET || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || '').trim().replace(/\/+$/, '');

const ADMIN_TG_ID = Number(process.env.ADMIN_TG_ID || 0);
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || ADMIN_TG_ID || '').trim();

function normalizeGithubBaseUrl(rawUrl) {
    let u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    const ghMatch = u.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|tree)\/(.+)$/i);
    if (ghMatch) {
        u = `https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/${ghMatch[3]}`;
    }
    return u.replace(/\/+$/, '');
}

const ASSETS_BASE_URL = normalizeGithubBaseUrl(process.env.ASSETS_BASE_URL);
const EXTRA_ASSETS_BASE_URL = normalizeGithubBaseUrl(process.env.EXTRA_ASSETS_BASE_URL);
const BANNER_URL = String(process.env.BANNER_URL || '').trim();

const REQUIRED_CHANNEL_USERNAME = '@BrainrotAero';
const REQUIRED_NICK_TAG = '@BrainrotAero';
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const CASE_MIN_DROP_RATIO = 0.48;
const CASE_PROFIT_CHANCE = 0.42;
const FREE_CASE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const TRADE_WINDOW_MS = 5 * 60 * 1000;
const ONLINE_TTL_MS = 65 * 1000;

const ROBLOX_NICK_RE = /^[A-Za-z0-9_]{3,20}$/;

if (!BOT_TOKEN) console.error('CRITICAL: BOT_TOKEN is not set');
if (!DATABASE_URL) console.error('CRITICAL: DATABASE_URL is not set');

const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false }
});

/* ================= КАТАЛОГ ПРЕДМЕТОВ И КЕЙСОВ ================= */
const BRAINROTS = [
    { id: 'bunny_base', name: 'Bunny Base', price: 3 },
    { id: 'la_grande_combination', name: 'La Grande Combination', price: 4 },
    { id: 'taco_base', name: 'Taco Base', price: 6 },
    { id: 'nuclearo_dinasauro', name: 'Nuclearo Dinasauro', price: 8 },
    { id: 'summer_base', name: 'Summer Base', price: 10 },
    { id: 'tang_tang_keletang', name: 'Tang Tang Keletang', price: 12 },
    { id: 'rose_base', name: 'Rose Base', price: 14 },
    { id: 'tictac_sahur', name: 'TicTac Sahur', price: 15 },
    { id: 'la_breakfast', name: 'La Breakfast', price: 18 },
    { id: 'ventoliero_pavonero', name: 'Ventoliero Pavonero', price: 21 },
    { id: 'orcaledon', name: 'Orcaledon', price: 25 },
    { id: 'quackini_snackini', name: 'Quackini Snackini', price: 27 },
    { id: 'money_money_puggy', name: 'Money Money Puggy', price: 29 },
    { id: 'lavadarito_spinito', name: 'Lavadarito Spinito', price: 34 },
    { id: 'los_amigos', name: 'Los Amigos', price: 38 },
    { id: 'la_jolly_grande', name: 'La Jolly Grande', price: 41 },
    { id: 'garama_and_madundung', name: 'Garama and Madundung', price: 46 },
    { id: 'gold_gold_gold', name: 'Gold Gold Gold', price: 51 },
    { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58 },
    { id: 'pot_of_gold_base', name: 'Pot Of Gold Base', price: 63 },
    { id: 'burguro_and_fryuro', name: 'Burguro and Fryuro', price: 69 },
    { id: 'celestial_pegasus', name: 'Celestial Pegasus', price: 81 },
    { id: 'noo_examen', name: 'Noo Examen', price: 92 },
    { id: 'capitano_moby', name: 'Capitano Moby', price: 102 },
    { id: 'yes_examine', name: 'Yes Examine', price: 118 },
    { id: 'cerberus', name: 'Cerberus', price: 131 },
    { id: 'cooki_and_milki', name: 'Cooki and Milki', price: 159 },
    { id: 'los_spaghettis', name: 'Los Spaghettis', price: 180 },
    { id: 'jolly_jolly_sahur', name: 'Jolly Jolly Sahur', price: 201 },
    { id: 'ketupat_bros', name: 'Ketupat Bros', price: 245 },
    { id: 'rico_dinero', name: 'Rico Dinero', price: 290 },
    { id: 'steakini_fattini', name: 'Steakini Fattini', price: 340 },
    { id: 'la_casa_boo', name: 'La Casa Boo', price: 410 },
    { id: 'eviledon', name: 'Eviledon', price: 490 },
    { id: 'duggy_bros', name: 'Duggy Bros', price: 610 },
    { id: 'grabatron', name: 'Grabatron', price: 721 },
    { id: 'fragrama_and_chocrama', name: 'Fragrama and Chocrama', price: 810 },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 891 },
    { id: 'ginger_gerat', name: 'Ginger Gerat', price: 1001 },
    { id: 'hydra_dragon_cannelloni', name: 'Hydra Dragon Cannelloni', price: 1120 },
    { id: 'jelly_moby', name: 'Jelly Moby', price: 1201 },
    { id: 'la_supreme_combinasion', name: 'La Supreme Combinasion', price: 1380 },
    { id: 'kraken', name: 'Kraken', price: 1541 }
];

const BRAINROT_MAP = new Map(BRAINROTS.map(b => [b.id, b]));

const WITHDRAWABLE_IDS = [
    'garama_and_madundung',
    'burguro_and_fryuro',
    'cerberus',
    'dragon_cannelloni'
];
const WITHDRAWABLE_SET = new Set(WITHDRAWABLE_IDS);

const DEPOSIT_CATALOG = WITHDRAWABLE_IDS.map(id => BRAINROT_MAP.get(id)).filter(Boolean);
const FREE_CASE_REWARDS = [2, 3, 4, 5];

const CASES = [
    {
        id: 'case_basic',
        name: 'Базовый',
        type: 'paid',
        price: 9,
        barColor: 'linear-gradient(90deg, #157a4c, #22b573)',
        poolIds: [
            'bunny_base', 'la_grande_combination', 'taco_base', 'nuclearo_dinasauro',
            'summer_base', 'tang_tang_keletang', 'rose_base', 'tictac_sahur',
            'la_breakfast', 'ventoliero_pavonero', 'orcaledon', 'quackini_snackini', 'money_money_puggy'
        ]
    },
    {
        id: 'case_autumn',
        name: 'Осенний',
        type: 'paid',
        price: 49,
        barColor: 'linear-gradient(90deg, #b8142a, #ef2b44)',
        poolIds: [
            'orcaledon', 'quackini_snackini', 'money_money_puggy', 'lavadarito_spinito',
            'los_amigos', 'la_jolly_grande', 'garama_and_madundung', 'gold_gold_gold',
            'boppin_bunny', 'pot_of_gold_base', 'burguro_and_fryuro'
        ]
    },
    {
        id: 'case_money',
        name: 'Денежный',
        type: 'paid',
        price: 99,
        barColor: 'linear-gradient(90deg, #157a4c, #ef2b44)',
        poolIds: [
            'gold_gold_gold', 'boppin_bunny', 'pot_of_gold_base', 'burguro_and_fryuro',
            'celestial_pegasus', 'noo_examen', 'capitano_moby', 'yes_examine',
            'cerberus', 'cooki_and_milki', 'los_spaghettis', 'jolly_jolly_sahur'
        ]
    },
    {
        id: 'case_royal',
        name: 'Королевский',
        type: 'paid',
        price: 199,
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        poolIds: [
            'capitano_moby', 'yes_examine', 'cerberus', 'cooki_and_milki',
            'los_spaghettis', 'jolly_jolly_sahur', 'ketupat_bros', 'rico_dinero',
            'steakini_fattini', 'la_casa_boo', 'eviledon'
        ]
    },
    {
        id: 'case_newyear',
        name: 'Новогодний',
        type: 'paid',
        price: 499,
        barColor: 'linear-gradient(90deg, #ef2b44, #4ade80)',
        poolIds: [
            'ketupat_bros', 'rico_dinero', 'steakini_fattini', 'la_casa_boo',
            'eviledon', 'duggy_bros', 'grabatron', 'fragrama_and_chocrama', 'dragon_cannelloni'
        ]
    },
    {
        id: 'case_winter',
        name: 'Зимний',
        type: 'paid',
        price: 1999,
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        poolIds: [
            'fragrama_and_chocrama', 'dragon_cannelloni', 'ginger_gerat',
            'hydra_dragon_cannelloni', 'jelly_moby', 'la_supreme_combinasion', 'kraken'
        ]
    },
    {
        id: 'case_tg',
        name: 'ТГК Кейс',
        type: 'free_tg',
        price: 0,
        barColor: 'linear-gradient(90deg, #157a4c, #4ade80)',
        rewards: FREE_CASE_REWARDS
    },
    {
        id: 'case_nick',
        name: 'Юзернейм Кейс',
        type: 'free_nick',
        price: 0,
        barColor: 'linear-gradient(90deg, #c91c32, #ff8fa0)',
        rewards: FREE_CASE_REWARDS
    }
];

const CASE_MAP = new Map(CASES.map(c => [c.id, c]));

/* ================= ИНИЦИАЛИЗАЦИЯ И БЕЗОПАСНАЯ МИГРАЦИЯ БАЗЫ ДАННЫХ ================= */
async function initDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            tg_id BIGINT PRIMARY KEY,
            username TEXT NOT NULL DEFAULT '',
            first_name TEXT NOT NULL DEFAULT '',
            last_name TEXT NOT NULL DEFAULT '',
            photo_url TEXT NOT NULL DEFAULT '',
            balance INTEGER NOT NULL DEFAULT 0,
            total_deposited INTEGER NOT NULL DEFAULT 0,
            inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
            best_drop JSONB DEFAULT NULL,
            next_tg_case_at BIGINT NOT NULL DEFAULT 0,
            next_nick_case_at BIGINT NOT NULL DEFAULT 0,
            last_seen BIGINT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    const userAlterQueries = [
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT ''`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT ''`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_name TEXT NOT NULL DEFAULT ''`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT ''`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS balance INTEGER NOT NULL DEFAULT 0`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS total_deposited INTEGER NOT NULL DEFAULT 0`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS inventory JSONB NOT NULL DEFAULT '[]'::jsonb`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS best_drop JSONB DEFAULT NULL`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS next_tg_case_at BIGINT NOT NULL DEFAULT 0`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS next_nick_case_at BIGINT NOT NULL DEFAULT 0`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen BIGINT NOT NULL DEFAULT 0`,
        `ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`
    ];
    for (const q of userAlterQueries) {
        await pool.query(q).catch(() => {});
    }

    await pool.query(`
        CREATE TABLE IF NOT EXISTS deposits (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT NOT NULL DEFAULT '',
            roblox_nick TEXT NOT NULL,
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            total_coins INTEGER NOT NULL DEFAULT 0,
            operator_target_nick TEXT NOT NULL DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS withdrawals (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT NOT NULL DEFAULT '',
            roblox_nick TEXT NOT NULL,
            uid TEXT NOT NULL DEFAULT '',
            brainrot_id TEXT NOT NULL DEFAULT '',
            brainrot_name TEXT NOT NULL DEFAULT '',
            brainrot_price INTEGER NOT NULL DEFAULT 0,
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            operator_target_nick TEXT NOT NULL DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'queued',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS promo_codes (
            code TEXT PRIMARY KEY,
            reward_coins INTEGER NOT NULL,
            max_uses INTEGER NOT NULL,
            used_count INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS promo_redemptions (
            code TEXT NOT NULL,
            tg_id BIGINT NOT NULL,
            redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (code, tg_id)
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
    `);
    await pool.query(`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS key TEXT`).catch(() => {});
    await pool.query(`ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS value TEXT NOT NULL DEFAULT 'true'`).catch(() => {});

    await pool.query(`
        INSERT INTO app_settings (key, value)
        VALUES ('withdrawals_enabled', 'true')
        ON CONFLICT (key) DO NOTHING;
    `);
}

/* ================= ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ================= */
function makeId(prefix = 'ID') {
    return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function makeUid() {
    return crypto.randomBytes(8).toString('hex');
}

function isAdminUser(tgId) {
    return ADMIN_TG_ID > 0 && Number(tgId) === ADMIN_TG_ID;
}

function safeParseArray(val) {
    if (Array.isArray(val)) return val;
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }
    return [];
}

function verifyTelegramInitData(initDataRaw) {
    if (!BOT_TOKEN || !initDataRaw || typeof initDataRaw !== 'string') return null;
    try {
        const params = new URLSearchParams(initDataRaw);
        const hash = params.get('hash');
        if (!hash) return null;

        const authDate = Number(params.get('auth_date') || 0);
        if (!authDate || Math.abs(Math.floor(Date.now() / 1000) - authDate) > 86400) {
            return null;
        }

        const pairs = [];
        for (const [k, v] of params.entries()) {
            if (k !== 'hash') pairs.push(`${k}=${v}`);
        }
        pairs.sort();
        const dataCheckString = pairs.join('\n');

        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

        const a = Buffer.from(computedHash, 'hex');
        const b = Buffer.from(hash, 'hex');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

        const userStr = params.get('user');
        if (!userStr) return null;
        const user = JSON.parse(userStr);
        if (!user || !user.id) return null;
        return user;
    } catch {
        return null;
    }
}

async function telegramBotApi(method, payload = {}) {
    if (!BOT_TOKEN) return null;
    try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(8000)
        });
        return await res.json();
    } catch (err) {
        console.error(`Telegram API error (${method}):`, err.message);
        return null;
    }
}

async function notifyTelegramUser(chatId, text) {
    if (!chatId || !BOT_TOKEN) return;
    await telegramBotApi('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
    });
}

async function getWithdrawalsEnabled(client = pool) {
    try {
        const res = await client.query(`SELECT value FROM app_settings WHERE key = 'withdrawals_enabled'`);
        return res.rows[0]?.value !== 'false';
    } catch {
        return true;
    }
}

async function getOnlineCount(client = pool) {
    try {
        const cutoff = Date.now() - ONLINE_TTL_MS;
        const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen >= $1`, [cutoff]);
        return Math.max(1, Number(res.rows[0]?.cnt) || 1);
    } catch {
        return 1;
    }
}

async function ensureAndTouchUser(tgUser, client = pool) {
    const tgId = Number(tgUser.id);
    const username = String(tgUser.username || '').replace(/^@/, '');
    const firstName = String(tgUser.first_name || '');
    const lastName = String(tgUser.last_name || '');
    const photoUrl = String(tgUser.photo_url || '');
    const nowMs = Date.now();

    const existing = await client.query(`SELECT * FROM users WHERE tg_id = $1`, [tgId]);
    if (!existing.rows.length) {
        const inserted = await client.query(`
            INSERT INTO users (
                tg_id, username, first_name, last_name, photo_url,
                balance, total_deposited, inventory, last_seen, updated_at
            )
            VALUES ($1, $2, $3, $4, $5, 0, 0, '[]'::jsonb, $6, NOW())
            RETURNING *;
        `, [tgId, username, firstName, lastName, photoUrl, nowMs]);
        return inserted.rows[0];
    }

    const updated = await client.query(`
        UPDATE users
        SET username = COALESCE(NULLIF($2, ''), username),
            first_name = $3,
            last_name = $4,
            photo_url = COALESCE(NULLIF($5, ''), photo_url),
            last_seen = $6,
            updated_at = NOW()
        WHERE tg_id = $1
        RETURNING *;
    `, [tgId, username, firstName, lastName, photoUrl, nowMs]);

    return updated.rows[0];
}

async function getUserWithdrawalQueueView(tgId, client = pool) {
    const allActive = await client.query(`
        SELECT * FROM withdrawals
        WHERE status IN ('queued', 'waiting_trade')
        ORDER BY created_at ASC
    `);
    const queue = allActive.rows;
    const myRequests = [];
    queue.forEach((row, index) => {
        if (Number(row.tg_id) === Number(tgId)) {
            myRequests.push({
                id: row.id,
                position: index + 1,
                status: row.status,
                robloxNick: row.roblox_nick,
                uid: row.uid,
                brainrotId: row.brainrot_id,
                brainrotName: row.brainrot_name,
                brainrotPrice: Number(row.brainrot_price) || 0,
                items: safeParseArray(row.items),
                operatorTargetNick: row.operator_target_nick || '',
                tradeExpiresAt: Number(row.trade_expires_at) || 0
            });
        }
    });
    return {
        queueLength: queue.length,
        myRequests
    };
}

function normalizeBestDrop(bestDrop) {
    if (!bestDrop || typeof bestDrop !== 'object') return null;
    const freshItem = bestDrop.id ? BRAINROT_MAP.get(bestDrop.id) : null;
    if (freshItem) {
        return {
            id: freshItem.id,
            name: freshItem.name,
            price: freshItem.price
        };
    }
    return bestDrop;
}

async function buildClientState(userRow, client = pool) {
    const tgId = Number(userRow.tg_id);
    const totalDeposited = Number(userRow.total_deposited) || 0;
    const withdrawalsEnabled = await getWithdrawalsEnabled(client);
    const onlineCount = await getOnlineCount(client);
    const { queueLength, myRequests } = await getUserWithdrawalQueueView(tgId, client);

    return {
        tgId,
        username: userRow.username || userRow.first_name || `id${tgId}`,
        photoUrl: userRow.photo_url || '',
        balance: Number(userRow.balance) || 0,
        totalDeposited,
        canWithdrawByDeposit: totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW || isAdminUser(tgId),
        inventory: safeParseArray(userRow.inventory),
        bestDrop: normalizeBestDrop(userRow.best_drop),
        nextTgCaseAt: Number(userRow.next_tg_case_at) || 0,
        nextNickCaseAt: Number(userRow.next_nick_case_at) || 0,
        isAdmin: isAdminUser(tgId),
        onlineCount,
        withdrawalsEnabled,
        queueLength,
        myRequests
    };
}

function rollPaidCaseDrop(c) {
    const minPrice = Math.floor(c.price * CASE_MIN_DROP_RATIO);
    const pool = (c.poolIds || []).map(id => BRAINROT_MAP.get(id)).filter(b => b && b.price >= minPrice);
    if (!pool.length) return BRAINROTS[0];

    const profitPool = pool.filter(b => b.price >= c.price);
    const lossPool = pool.filter(b => b.price < c.price);

    let chosenPool = pool;
    if (profitPool.length && lossPool.length) {
        const roll = crypto.randomInt(0, 10000) / 10000;
        chosenPool = roll < CASE_PROFIT_CHANCE ? profitPool : lossPool;
    }

    const weights = chosenPool.map(b => 1 / Math.pow(Math.max(1, b.price), 1.15));
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    let r = (crypto.randomInt(0, 1000000) / 1000000) * totalWeight;
    for (let i = 0; i < chosenPool.length; i++) {
        r -= weights[i];
        if (r <= 0) return chosenPool[i];
    }
    return chosenPool[chosenPool.length - 1];
}

function rollFreeCaseCoins() {
    return crypto.randomInt(2, 6);
}

/* ================= MIDDLEWARE АУТЕНТИФИКАЦИИ ================= */
app.use(express.json({ limit: '256kb' }));

async function authMiddleware(req, res, next) {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (!tgUser) {
        return res.status(401).json({ error: 'Недействительная сессия Telegram WebApp' });
    }
    try {
        const userRow = await ensureAndTouchUser(tgUser);
        req.tgUser = tgUser;
        req.userRow = userRow;
        next();
    } catch (err) {
        console.error('Auth DB error:', err);
        res.status(500).json({ error: 'Ошибка базы данных при авторизации' });
    }
}

function adminMiddleware(req, res, next) {
    if (!isAdminUser(req.tgUser?.id)) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }
    next();
}

/* ================= ПУБЛИЧНЫЕ И КЛИЕНТСКИЕ РОУТЫ ================= */
app.get('/api/ping', async (req, res) => {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (tgUser) {
        pool.query(`UPDATE users SET last_seen = $2 WHERE tg_id = $1`, [Number(tgUser.id), Date.now()]).catch(() => {});
    }
    res.json({ ok: true, ts: Date.now() });
});

app.get('/api/public-config', (req, res) => {
    res.json({
        assetsBaseUrl: ASSETS_BASE_URL,
        extraAssetsBaseUrl: EXTRA_ASSETS_BASE_URL,
        minDepositForWithdraw: MIN_DEPOSIT_FOR_WITHDRAW,
        rtpFactor: RTP_FACTOR,
        maxUpgradeChance: MAX_UPGRADE_CHANCE,
        caseMinDropRatio: CASE_MIN_DROP_RATIO,
        caseProfitChance: CASE_PROFIT_CHANCE,
        freeCaseCooldownMs: FREE_CASE_COOLDOWN_MS,
        requiredChannelUsername: REQUIRED_CHANNEL_USERNAME,
        requiredNickTag: REQUIRED_NICK_TAG,
        brainrots: BRAINROTS,
        cases: CASES,
        depositCatalog: DEPOSIT_CATALOG,
        withdrawableIds: WITHDRAWABLE_IDS
    });
});

app.get('/api/state', authMiddleware, async (req, res) => {
    try {
        const payload = await buildClientState(req.userRow);
        res.json(payload);
    } catch (err) {
        console.error('/api/state error:', err);
        res.status(500).json({ error: 'Ошибка загрузки состояния профиля' });
    }
});

/* ================= ОТКРЫТИЕ КЕЙСОВ ================= */
app.post('/api/cases/open', authMiddleware, async (req, res) => {
    const caseId = String(req.body?.caseId || '').trim();
    const mult = Math.max(1, Math.min(10, Math.floor(Number(req.body?.mult) || 1)));
    const caseObj = CASE_MAP.get(caseId);
    if (!caseObj) {
        return res.status(400).json({ error: 'Кейс не найден' });
    }

    const tgId = Number(req.tgUser.id);
    const nowMs = Date.now();
    const isFree = caseObj.type === 'free_tg' || caseObj.type === 'free_nick';

    if (isFree) {
        if (caseObj.type === 'free_tg') {
            if (Number(req.userRow.next_tg_case_at) > nowMs) {
                return res.status(400).json({ error: 'ТГК кейс доступен раз в 24 часа' });
            }
            const memberRes = await telegramBotApi('getChatMember', {
                chat_id: REQUIRED_CHANNEL_USERNAME,
                user_id: tgId
            });
            const status = memberRes?.result?.status || '';
            const isSubscribed = ['member', 'administrator', 'creator'].includes(status);
            if (!isSubscribed) {
                return res.status(400).json({ error: `Подпишитесь на канал ${REQUIRED_CHANNEL_USERNAME}` });
            }
        } else if (caseObj.type === 'free_nick') {
            if (Number(req.userRow.next_nick_case_at) > nowMs) {
                return res.status(400).json({ error: 'Юзернейм кейс доступен раз в 24 часа' });
            }
            const chatRes = await telegramBotApi('getChat', { chat_id: tgId });
            const liveFirst = chatRes?.result?.first_name ?? req.tgUser.first_name ?? '';
            const liveLast = chatRes?.result?.last_name ?? req.tgUser.last_name ?? '';
            const fullName = `${liveFirst} ${liveLast}`.toLowerCase();
            if (!fullName.includes(REQUIRED_NICK_TAG.toLowerCase())) {
                return res.status(400).json({ error: `Добавьте ${REQUIRED_NICK_TAG} в имя профиля Telegram` });
            }
        }

        const rewardCoins = rollFreeCaseCoins();
        const nextUnlock = nowMs + FREE_CASE_COOLDOWN_MS;
        const colName = caseObj.type === 'free_tg' ? 'next_tg_case_at' : 'next_nick_case_at';

        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
            const u = curRes.rows[0];
            if (Number(u[colName]) > nowMs) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Кейс ещё на перезарядке' });
            }
            const upd = await client.query(`
                UPDATE users
                SET balance = balance + $2,
                    ${colName} = $3,
                    last_seen = $4,
                    updated_at = NOW()
                WHERE tg_id = $1
                RETURNING *;
            `, [tgId, rewardCoins, nextUnlock, nowMs]);
            await client.query('COMMIT');

            const statePayload = await buildClientState(upd.rows[0]);
            return res.json({
                ...statePayload,
                isFreeCoinDrop: true,
                rewardCoins,
                drops: [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }]
            });
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Free case error:', err);
            return res.status(500).json({ error: 'Ошибка открытия бесплатного кейса' });
        } finally {
            client.release();
        }
    }

    const totalCost = caseObj.price * mult;
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = curRes.rows[0];
        const curBalance = Number(u.balance) || 0;
        const curInv = safeParseArray(u.inventory);

        if (curBalance < totalCost) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Недостаточно монет на балансе' });
        }
        if (curInv.length + mult > 100) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'В инвентаре недостаточно места (макс. 100)' });
        }

        const canWithdrawEligible = (Number(u.total_deposited) || 0) >= MIN_DEPOSIT_FOR_WITHDRAW || isAdminUser(tgId);
        const drops = [];
        const newEntries = [];
        let bestDrop = u.best_drop || null;

        for (let i = 0; i < mult; i++) {
            const dropped = rollPaidCaseDrop(caseObj);
            drops.push({ brainrotId: dropped.id, price: dropped.price });
            newEntries.push({
                uid: makeUid(),
                brainrotId: dropped.id,
                withdrawableEligible: canWithdrawEligible,
                obtainedAt: nowMs
            });
            if (!bestDrop || dropped.price > (Number(bestDrop.price) || 0)) {
                bestDrop = { id: dropped.id, name: dropped.name, price: dropped.price };
            }
        }

        const updatedInv = [...newEntries, ...curInv];
        const balanceAfter = curBalance - totalCost;

        const upd = await client.query(`
            UPDATE users
            SET balance = $2,
                inventory = $3::jsonb,
                best_drop = $4::jsonb,
                last_seen = $5,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, balanceAfter, JSON.stringify(updatedInv), bestDrop ? JSON.stringify(bestDrop) : null, nowMs]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json({
            ...statePayload,
            balanceAfterDebit: balanceAfter,
            drops
        });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Paid case error:', err);
        return res.status(500).json({ error: 'Ошибка открытия кейса' });
    } finally {
        client.release();
    }
});

/* ================= АПГРЕЙДЕР ================= */
app.post('/api/upgrade', authMiddleware, async (req, res) => {
    const sourceUid = String(req.body?.sourceUid || '').trim();
    const targetBrainrotId = String(req.body?.targetBrainrotId || '').trim();
    const targetObj = BRAINROT_MAP.get(targetBrainrotId);
    if (!sourceUid || !targetObj || !Number(targetObj.price)) {
        return res.status(400).json({ error: 'Неверные параметры апгрейда' });
    }

    const tgId = Number(req.tgUser.id);
    const nowMs = Date.now();
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const activeW = await client.query(`
            SELECT 1 FROM withdrawals
            WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')
              AND (uid = $2 OR items @> $3::jsonb)
        `, [tgId, sourceUid, JSON.stringify([{ uid: sourceUid }])]);
        if (activeW.rows.length) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Этот предмет находится в очереди на вывод' });
        }

        const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = curRes.rows[0];
        if (!u) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Пользователь не найден' });
        }

        const inv = [...safeParseArray(u.inventory)];
        const idx = inv.findIndex(item => item && String(item.uid) === sourceUid);
        if (idx === -1) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Предмет не найден в инвентаре' });
        }

        const sourceEntry = inv[idx];
        const sourceObj = BRAINROT_MAP.get(sourceEntry.brainrotId);
        if (!sourceObj || targetObj.price <= sourceObj.price) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Целевой предмет должен быть дороже исходного' });
        }

        const rawChance = (sourceObj.price / targetObj.price) * RTP_FACTOR * 100;
        const chance = Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(rawChance.toFixed(2))));

        const rollPct = crypto.randomInt(0, 10000) / 100;
        const win = rollPct < chance;

        const winArcDeg = Math.max(4, Math.min(350, (chance / 100) * 360));
        let stopDeg;
        if (win) {
            const safeMax = Math.max(2, Math.floor(winArcDeg - 2));
            stopDeg = crypto.randomInt(1, safeMax + 1);
        } else {
            const loseStart = Math.min(357, Math.ceil(winArcDeg + 2));
            stopDeg = crypto.randomInt(loseStart, 360);
        }

        inv.splice(idx, 1);
        let bestDrop = u.best_drop || null;

        if (win) {
            inv.unshift({
                uid: makeUid(),
                brainrotId: targetObj.id,
                withdrawableEligible: Boolean(sourceEntry.withdrawableEligible),
                obtainedAt: nowMs
            });
            if (!bestDrop || targetObj.price > (Number(bestDrop.price) || 0)) {
                bestDrop = { id: targetObj.id, name: targetObj.name, price: targetObj.price };
            }
        }

        const upd = await client.query(`
            UPDATE users
            SET inventory = $2::jsonb,
                best_drop = $3::jsonb,
                last_seen = $4,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, JSON.stringify(inv), bestDrop ? JSON.stringify(bestDrop) : null, nowMs]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json({
            ...statePayload,
            win,
            chance,
            stopDeg
        });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Upgrade error:', err);
        return res.status(500).json({ error: 'Ошибка выполнения апгрейда' });
    } finally {
        client.release();
    }
});

/* ================= ИНВЕНТАРЬ И ПРОМОКОДЫ ================= */
app.post('/api/inventory/sell', authMiddleware, async (req, res) => {
    const uid = String(req.body?.uid || '').trim();
    if (!uid) return res.status(400).json({ error: 'Не указан предмет' });

    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const activeW = await client.query(`
            SELECT 1 FROM withdrawals
            WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')
              AND (uid = $2 OR items @> $3::jsonb)
        `, [tgId, uid, JSON.stringify([{ uid }])]);
        if (activeW.rows.length) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });
        }

        const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = curRes.rows[0];
        const inv = [...safeParseArray(u.inventory)];
        const idx = inv.findIndex(item => item && String(item.uid) === uid);
        if (idx === -1) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Предмет не найден' });
        }

        const b = BRAINROT_MAP.get(inv[idx].brainrotId);
        const gained = b ? b.price : 0;
        inv.splice(idx, 1);

        const upd = await client.query(`
            UPDATE users
            SET balance = balance + $2,
                inventory = $3::jsonb,
                last_seen = $4,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, gained, JSON.stringify(inv), Date.now()]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json({ ...statePayload, gained });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Sell error:', err);
        return res.status(500).json({ error: 'Ошибка продажи предмета' });
    } finally {
        client.release();
    }
});

app.post('/api/inventory/sell-all', authMiddleware, async (req, res) => {
    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const activeW = await client.query(`
            SELECT uid, items FROM withdrawals
            WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')
        `, [tgId]);
        const lockedUids = new Set();
        for (const row of activeW.rows) {
            if (row.uid) lockedUids.add(String(row.uid));
            safeParseArray(row.items).forEach(s => s?.uid && lockedUids.add(String(s.uid)));
        }

        const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = curRes.rows[0];
        const inv = safeParseArray(u.inventory);

        let gained = 0;
        const keptInv = [];
        for (const item of inv) {
            if (item && lockedUids.has(String(item.uid))) {
                keptInv.push(item);
            } else if (item) {
                const b = BRAINROT_MAP.get(item.brainrotId);
                if (b) gained += b.price;
            }
        }

        const upd = await client.query(`
            UPDATE users
            SET balance = balance + $2,
                inventory = $3::jsonb,
                last_seen = $4,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, gained, JSON.stringify(keptInv), Date.now()]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json({ ...statePayload, gained });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Sell all error:', err);
        return res.status(500).json({ error: 'Ошибка массовой продажи' });
    } finally {
        client.release();
    }
});

app.post('/api/promos/redeem', authMiddleware, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code || code.length > 32) {
        return res.status(400).json({ error: 'Введите корректный промокод' });
    }

    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const promoRes = await client.query(`SELECT * FROM promo_codes WHERE code = $1 FOR UPDATE`, [code]);
        if (!promoRes.rows.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Промокод не найден' });
        }

        const promo = promoRes.rows[0];
        if (Number(promo.used_count) >= Number(promo.max_uses)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Лимит активаций промокода исчерпан' });
        }

        const alreadyRes = await client.query(
            `SELECT 1 FROM promo_redemptions WHERE code = $1 AND tg_id = $2`,
            [code, tgId]
        );
        if (alreadyRes.rows.length) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Вы уже активировали этот промокод' });
        }

        const rewardCoins = Number(promo.reward_coins) || 0;
        await client.query(`INSERT INTO promo_redemptions (code, tg_id) VALUES ($1, $2)`, [code, tgId]);
        await client.query(`UPDATE promo_codes SET used_count = used_count + 1 WHERE code = $1`, [code]);

        const upd = await client.query(`
            UPDATE users
            SET balance = balance + $2,
                last_seen = $3,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, rewardCoins, Date.now()]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json({ ...statePayload, code, rewardCoins });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Promo redeem error:', err);
        return res.status(500).json({ error: 'Ошибка активации промокода' });
    } finally {
        client.release();
    }
});

/* ================= ПОПОЛНЕНИЯ И ВЫВОДЫ ================= */
app.post('/api/deposits', authMiddleware, async (req, res) => {
    const robloxNick = String(req.body?.robloxNick || '').trim();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!ROBLOX_NICK_RE.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник Roblox (3–20 символов)' });
    }
    if (!rawItems.length) {
        return res.status(400).json({ error: 'Выберите предметы для пополнения' });
    }

    let totalQty = 0;
    let totalCoins = 0;
    const cleanItems = [];

    for (const raw of rawItems) {
        const b = BRAINROT_MAP.get(String(raw?.id || ''));
        const qty = Math.max(0, Math.min(10, Math.floor(Number(raw?.qty) || 0)));
        if (!b || !WITHDRAWABLE_SET.has(b.id) || qty <= 0) continue;
        totalQty += qty;
        totalCoins += b.price * qty;
        cleanItems.push({ id: b.id, name: b.name, price: b.price, qty });
    }

    if (totalQty === 0 || totalQty > 10 || totalCoins <= 0) {
        return res.status(400).json({ error: 'Можно выбрать от 1 до 10 допустимых предметов' });
    }

    const tgId = Number(req.tgUser.id);
    const username = req.userRow.username || req.userRow.first_name || `id${tgId}`;
    const depId = makeId('DEP');

    try {
        const ins = await pool.query(`
            INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending')
            RETURNING *;
        `, [depId, tgId, username, robloxNick, JSON.stringify(cleanItems), totalCoins]);

        const row = ins.rows[0];
        if (ADMIN_CHAT_ID) {
            const listStr = cleanItems.map(i => `• ${i.name} x${i.qty} (${i.price * i.qty})`).join('\n');
            await notifyTelegramUser(
                ADMIN_CHAT_ID,
                `<b>Новая заявка на пополнение #${depId}</b>\nИгрок: @${username} (<code>${tgId}</code>)\nRoblox: <code>${robloxNick}</code>\nСумма: <b>${totalCoins}</b> монет\n\n${listStr}`
            );
        }

        return res.json({
            deposit: {
                id: row.id,
                robloxNick: row.roblox_nick,
                items: safeParseArray(row.items),
                totalCoins: Number(row.total_coins),
                operatorTargetNick: row.operator_target_nick,
                tradeExpiresAt: Number(row.trade_expires_at),
                status: row.status
            }
        });
    } catch (err) {
        console.error('Create deposit error:', err);
        return res.status(500).json({ error: 'Ошибка создания заявки на пополнение' });
    }
});

app.get('/api/deposits/my', authMiddleware, async (req, res) => {
    const depId = String(req.query?.id || '').trim();
    const tgId = Number(req.tgUser.id);
    try {
        const q = depId
            ? await pool.query(`SELECT * FROM deposits WHERE id = $1 AND tg_id = $2`, [depId, tgId])
            : await pool.query(`SELECT * FROM deposits WHERE tg_id = $1 ORDER BY created_at DESC LIMIT 1`, [tgId]);
        const row = q.rows[0];
        if (!row) return res.json({ deposit: null });
        return res.json({
            deposit: {
                id: row.id,
                robloxNick: row.roblox_nick,
                items: safeParseArray(row.items),
                totalCoins: Number(row.total_coins),
                operatorTargetNick: row.operator_target_nick,
                tradeExpiresAt: Number(row.trade_expires_at),
                status: row.status
            }
        });
    } catch {
        return res.status(500).json({ error: 'Ошибка проверки заявки' });
    }
});

app.post('/api/withdrawals', authMiddleware, async (req, res) => {
    const robloxNick = String(req.body?.robloxNick || '').trim();
    const itemUids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.map(String) : [];

    if (!ROBLOX_NICK_RE.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник Roblox (3–20 символов)' });
    }
    if (!itemUids.length || itemUids.length > 20) {
        return res.status(400).json({ error: 'Выберите предметы для вывода' });
    }

    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();

    try {
        await client.query('BEGIN');
        const enabled = await getWithdrawalsEnabled(client);
        if (!enabled && !isAdminUser(tgId)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Приём заявок на вывод временно приостановлен' });
        }

        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = uRes.rows[0];
        const totalDep = Number(u.total_deposited) || 0;
        if (totalDep < MIN_DEPOSIT_FOR_WITHDRAW && !isAdminUser(tgId)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `Для вывода требуется пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
        }

        const activeW = await client.query(`
            SELECT uid, items FROM withdrawals
            WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')
        `, [tgId]);
        const lockedUids = new Set();
        for (const row of activeW.rows) {
            if (row.uid) lockedUids.add(String(row.uid));
            safeParseArray(row.items).forEach(s => s?.uid && lockedUids.add(String(s.uid)));
        }

        const inv = safeParseArray(u.inventory);
        const uniqueUids = Array.from(new Set(itemUids));
        const selectedItems = [];
        let totalSum = 0;

        for (const uid of uniqueUids) {
            if (lockedUids.has(uid)) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Один из предметов уже в очереди на вывод' });
            }
            const entry = inv.find(i => i && String(i.uid) === uid);
            const b = entry ? BRAINROT_MAP.get(entry.brainrotId) : null;
            if (!entry || !b || !WITHDRAWABLE_SET.has(b.id) || (!entry.withdrawableEligible && !isAdminUser(tgId))) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Выбран недоступный для вывода предмет' });
            }
            selectedItems.push({ uid: entry.uid, id: b.id, name: b.name, price: b.price });
            totalSum += b.price;
        }

        const wId = makeId('WDR');
        const username = u.username || u.first_name || `id${tgId}`;
        const summaryName = selectedItems.length === 1
            ? selectedItems[0].name
            : `${selectedItems[0].name} (+${selectedItems.length - 1} шт.)`;

        await client.query(`
            INSERT INTO withdrawals (
                id, tg_id, username, roblox_nick, uid, brainrot_id, brainrot_name, brainrot_price, items, status
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, 'queued')
        `, [
            wId,
            tgId,
            username,
            robloxNick,
            selectedItems[0].uid,
            selectedItems[0].id,
            summaryName,
            totalSum,
            JSON.stringify(selectedItems)
        ]);

        const qView = await getUserWithdrawalQueueView(tgId, client);
        const createdReq = qView.myRequests.find(r => r.id === wId);

        await client.query('COMMIT');

        if (ADMIN_CHAT_ID) {
            const listStr = selectedItems.map(i => `• ${i.name} (${i.price})`).join('\n');
            await notifyTelegramUser(
                ADMIN_CHAT_ID,
                `<b>Новая заявка на вывод #${wId}</b>\nПозиция: #${createdReq?.position || 1}\nИгрок: @${username} (<code>${tgId}</code>)\nRoblox: <code>${robloxNick}</code>\nСумма: <b>${totalSum}</b>\n\n${listStr}`
            );
        }

        return res.json({ request: createdReq });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Withdrawal create error:', err);
        return res.status(500).json({ error: 'Ошибка постановки в очередь на вывод' });
    } finally {
        client.release();
    }
});

/* ================= АДМИН-ПАНЕЛЬ ================= */
app.get('/api/admin/stats', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const onlineCount = await getOnlineCount();
        const totalRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM users`);
        res.json({
            onlineCount,
            totalUsers: Number(totalRes.rows[0]?.cnt) || 1
        });
    } catch {
        res.status(500).json({ error: 'Ошибка получения статистики' });
    }
});

app.post('/api/admin/grant-coins', authMiddleware, adminMiddleware, async (req, res) => {
    const coins = Math.max(1, Math.min(1000000, Math.floor(Number(req.body?.coins) || 0)));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    if (!coins) return res.status(400).json({ error: 'Некорректная сумма монет' });

    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = curRes.rows[0];
        const newBal = (Number(u.balance) || 0) + coins;
        const newDep = (Number(u.total_deposited) || 0) + (countAsDeposit ? coins : 0);

        const upd = await client.query(`
            UPDATE users
            SET balance = $2,
                total_deposited = $3,
                last_seen = $4,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, newBal, newDep, Date.now()]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json(statePayload);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Admin grant coins error:', err);
        return res.status(500).json({ error: 'Ошибка начисления монет' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/global-grant', authMiddleware, adminMiddleware, async (req, res) => {
    const coins = Math.max(1, Math.min(1000000, Math.floor(Number(req.body?.coins) || 0)));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    if (!coins) return res.status(400).json({ error: 'Некорректная сумма монет' });

    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const updAll = await client.query(`
            UPDATE users
            SET balance = balance + $1,
                total_deposited = total_deposited + $2,
                updated_at = NOW()
        `, [coins, countAsDeposit ? coins : 0]);

        const meRes = await client.query(`SELECT * FROM users WHERE tg_id = $1`, [tgId]);
        await client.query('COMMIT');

        const statePayload = await buildClientState(meRes.rows[0]);
        return res.json({ ...statePayload, affectedUsers: updAll.rowCount || 0 });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Global grant error:', err);
        return res.status(500).json({ error: 'Ошибка массовой выдачи монет' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/global-reset', authMiddleware, adminMiddleware, async (req, res) => {
    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const updAll = await client.query(`
            UPDATE users
            SET balance = 0,
                updated_at = NOW()
        `);
        const meRes = await client.query(`SELECT * FROM users WHERE tg_id = $1`, [tgId]);
        await client.query('COMMIT');

        const statePayload = await buildClientState(meRes.rows[0]);
        return res.json({ ...statePayload, affectedUsers: updAll.rowCount || 0 });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Global reset error:', err);
        return res.status(500).json({ error: 'Ошибка обнуления баланса' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/grant-item', authMiddleware, adminMiddleware, async (req, res) => {
    const brainrotId = String(req.body?.brainrotId || '').trim();
    const b = BRAINROT_MAP.get(brainrotId);
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });

    const tgId = Number(req.tgUser.id);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const curRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
        const u = curRes.rows[0];
        const inv = [...safeParseArray(u.inventory)];
        if (inv.length >= 100) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Инвентарь переполнен (100/100)' });
        }

        inv.unshift({
            uid: makeUid(),
            brainrotId: b.id,
            withdrawableEligible: true,
            obtainedAt: Date.now()
        });

        const upd = await client.query(`
            UPDATE users
            SET inventory = $2::jsonb,
                last_seen = $3,
                updated_at = NOW()
            WHERE tg_id = $1
            RETURNING *;
        `, [tgId, JSON.stringify(inv), Date.now()]);

        await client.query('COMMIT');
        const statePayload = await buildClientState(upd.rows[0]);
        return res.json(statePayload);
    } catch {
        await client.query('ROLLBACK');
        return res.status(500).json({ error: 'Ошибка выдачи предмета' });
    } finally {
        client.release();
    }
});

app.get('/api/admin/promos', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const q = await pool.query(`SELECT * FROM promo_codes ORDER BY created_at DESC`);
        res.json({
            promos: q.rows.map(r => ({
                code: r.code,
                rewardCoins: Number(r.reward_coins),
                maxUses: Number(r.max_uses),
                usedCount: Number(r.used_count)
            }))
        });
    } catch {
        res.status(500).json({ error: 'Ошибка загрузки промокодов' });
    }
});

app.post('/api/admin/promos/create', authMiddleware, adminMiddleware, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const rewardCoins = Math.max(1, Math.min(1000000, Math.floor(Number(req.body?.rewardCoins) || 0)));
    const maxUses = Math.max(1, Math.min(100000, Math.floor(Number(req.body?.maxUses) || 0)));

    if (!code || code.length < 2 || code.length > 32) {
        return res.status(400).json({ error: 'Код должен содержать 2–32 латинских символа или цифры' });
    }
    if (!rewardCoins || !maxUses) {
        return res.status(400).json({ error: 'Укажите корректную награду и число активаций' });
    }

    try {
        await pool.query(`
            INSERT INTO promo_codes (code, reward_coins, max_uses, used_count)
            VALUES ($1, $2, $3, 0)
            ON CONFLICT (code) DO UPDATE
            SET reward_coins = EXCLUDED.reward_coins,
                max_uses = EXCLUDED.max_uses,
                used_count = 0;
        `, [code, rewardCoins, maxUses]);
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'Ошибка создания промокода' });
    }
});

app.post('/api/admin/promos/delete', authMiddleware, adminMiddleware, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    try {
        await pool.query(`DELETE FROM promo_redemptions WHERE code = $1`, [code]);
        await pool.query(`DELETE FROM promo_codes WHERE code = $1`, [code]);
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'Ошибка удаления промокода' });
    }
});

app.get('/api/admin/deposits', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const q = await pool.query(`SELECT * FROM deposits ORDER BY created_at DESC LIMIT 40`);
        res.json({
            deposits: q.rows.map(r => ({
                id: r.id,
                tgId: Number(r.tg_id),
                username: r.username,
                robloxNick: r.roblox_nick,
                items: safeParseArray(r.items),
                totalCoins: Number(r.total_coins),
                operatorTargetNick: r.operator_target_nick,
                tradeExpiresAt: Number(r.trade_expires_at),
                status: r.status
            }))
        });
    } catch {
        res.status(500).json({ error: 'Ошибка загрузки заявок на пополнение' });
    }
});

app.post('/api/admin/deposits/assign', authMiddleware, adminMiddleware, async (req, res) => {
    const depositId = String(req.body?.depositId || '').trim();
    const targetNick = String(req.body?.targetNick || '').trim();
    if (!depositId || !targetNick) return res.status(400).json({ error: 'Укажите ник для трейда' });

    const expiresAt = Date.now() + TRADE_WINDOW_MS;
    try {
        const upd = await pool.query(`
            UPDATE deposits
            SET operator_target_nick = $2,
                trade_expires_at = $3,
                status = 'waiting_trade'
            WHERE id = $1 AND status <> 'completed'
            RETURNING *;
        `, [depositId, targetNick, expiresAt]);

        const row = upd.rows[0];
        if (!row) return res.status(404).json({ error: 'Активная заявка не найдена' });

        await notifyTelegramUser(
            row.tg_id,
            `<b>Заявка на пополнение #${row.id}</b>\nУ вас есть <b>5 минут</b>, чтобы отправить трейд в Roblox на аккаунт: <code>${targetNick}</code>`
        );
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'Ошибка назначения ника' });
    }
});

app.post('/api/admin/deposits/complete', authMiddleware, adminMiddleware, async (req, res) => {
    const depositId = String(req.body?.depositId || '').trim();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const dRes = await client.query(`SELECT * FROM deposits WHERE id = $1 FOR UPDATE`, [depositId]);
        const dep = dRes.rows[0];
        if (!dep || dep.status === 'completed') {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Заявка уже выполнена или не найдена' });
        }

        const coins = Number(dep.total_coins) || 0;
        await client.query(`UPDATE deposits SET status = 'completed' WHERE id = $1`, [depositId]);
        await client.query(`
            UPDATE users
            SET balance = balance + $2,
                total_deposited = total_deposited + $2,
                updated_at = NOW()
            WHERE tg_id = $1
        `, [dep.tg_id, coins]);

        await client.query('COMMIT');
        await notifyTelegramUser(
            dep.tg_id,
            `<b>Пополнение #${dep.id} подтверждено!</b>\nНа ваш игровой баланс начислено <b>+${coins}</b> монет.`
        );
        res.json({ ok: true });
    } catch {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Ошибка подтверждения пополнения' });
    } finally {
        client.release();
    }
});

app.get('/api/admin/withdrawals', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const withdrawalsEnabled = await getWithdrawalsEnabled();
        const q = await pool.query(`
            SELECT * FROM withdrawals
            WHERE status IN ('queued', 'waiting_trade')
            ORDER BY created_at ASC
        `);
        res.json({
            withdrawalsEnabled,
            queue: q.rows.map((r, idx) => ({
                id: r.id,
                position: idx + 1,
                tgId: Number(r.tg_id),
                username: r.username,
                robloxNick: r.roblox_nick,
                uid: r.uid,
                brainrotName: r.brainrot_name,
                brainrotPrice: Number(r.brainrot_price),
                items: safeParseArray(r.items),
                operatorTargetNick: r.operator_target_nick,
                tradeExpiresAt: Number(r.trade_expires_at),
                status: r.status
            }))
        });
    } catch {
        res.status(500).json({ error: 'Ошибка загрузки очереди выводов' });
    }
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, adminMiddleware, async (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    try {
        await pool.query(`
            INSERT INTO app_settings (key, value)
            VALUES ('withdrawals_enabled', $1)
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
        `, [enabled ? 'true' : 'false']);
        res.json({ ok: true, enabled });
    } catch {
        res.status(500).json({ error: 'Ошибка переключения статуса выводов' });
    }
});

app.post('/api/admin/withdrawals/assign', authMiddleware, adminMiddleware, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '').trim();
    const targetNick = String(req.body?.targetNick || '').trim();
    if (!withdrawId || !targetNick) return res.status(400).json({ error: 'Укажите ник для вывода' });

    const expiresAt = Date.now() + TRADE_WINDOW_MS;
    try {
        const upd = await pool.query(`
            UPDATE withdrawals
            SET operator_target_nick = $2,
                trade_expires_at = $3,
                status = 'waiting_trade'
            WHERE id = $1 AND status IN ('queued', 'waiting_trade')
            RETURNING *;
        `, [withdrawId, targetNick, expiresAt]);

        const row = upd.rows[0];
        if (!row) return res.status(404).json({ error: 'Заявка на вывод не найдена' });

        await notifyTelegramUser(
            row.tg_id,
            `<b>Заявка на вывод #${row.id}</b>\nНазначен ник на вывод: <code>${targetNick}</code>.\nКиньте заявку в друзья/трейд в течение 5 минут, чтобы забрать предметы в Roblox!`
        );
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'Ошибка назначения ника' });
    }
});

app.post('/api/admin/withdrawals/complete', authMiddleware, adminMiddleware, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '').trim();
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const wRes = await client.query(`SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE`, [withdrawId]);
        const w = wRes.rows[0];
        if (!w || !['queued', 'waiting_trade'].includes(w.status)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Заявка уже закрыта' });
        }

        const uRes = await client.query(`SELECT * FROM users WHERE tg_id = $1 FOR UPDATE`, [w.tg_id]);
        const u = uRes.rows[0];
        if (u) {
            const toRemove = new Set();
            if (w.uid) toRemove.add(String(w.uid));
            safeParseArray(w.items).forEach(s => s?.uid && toRemove.add(String(s.uid)));
            const nextInv = safeParseArray(u.inventory).filter(it => it && !toRemove.has(String(it.uid)));

            await client.query(`
                UPDATE users
                SET inventory = $2::jsonb,
                    updated_at = NOW()
                WHERE tg_id = $1
            `, [w.tg_id, JSON.stringify(nextInv)]);
        }

        await client.query(`UPDATE withdrawals SET status = 'completed' WHERE id = $1`, [withdrawId]);
        await client.query('COMMIT');

        await notifyTelegramUser(
            w.tg_id,
            `<b>Вывод #${w.id} завершён!</b>\nПредметы переданы в Roblox и списаны из инвентаря.`
        );
        res.json({ ok: true });
    } catch {
        await client.query('ROLLBACK');
        res.status(500).json({ error: 'Ошибка завершения вывода' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/withdrawals/cancel', authMiddleware, adminMiddleware, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '').trim();
    try {
        const upd = await pool.query(`
            UPDATE withdrawals
            SET status = 'cancelled'
            WHERE id = $1 AND status IN ('queued', 'waiting_trade')
            RETURNING *;
        `, [withdrawId]);
        const row = upd.rows[0];
        if (row) {
            await notifyTelegramUser(
                row.tg_id,
                `<b>Заявка на вывод #${row.id} отменена оператором.</b>\nПредметы возвращены в ваш инвентарь.`
            );
        }
        res.json({ ok: true });
    } catch {
        res.status(500).json({ error: 'Ошибка отмены вывода' });
    }
});

/* ================= TELEGRAM BOT WEBHOOK ================= */
app.post('/telegram/webhook', async (req, res) => {
    if (WEBHOOK_SECRET) {
        const incomingSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
        const a = Buffer.from(incomingSecret);
        const b = Buffer.from(WEBHOOK_SECRET);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            return res.sendStatus(403);
        }
    }

    res.sendStatus(200);

    try {
        const msg = req.body?.message;
        if (!msg || !msg.chat?.id) return;
        const text = String(msg.text || '').trim();

        if (text.startsWith('/start')) {
            const caption = [
                '<b>BRAINROT AERO</b>',
                '',
                'Открывай кейсы, прокачивай брейнротов в апгрейдере и собирай топовую коллекцию!'
            ].join('\n');

            const replyMarkup = WEBAPP_URL
                ? {
                    inline_keyboard: [[
                        { text: 'Открыть BrainAero', web_app: { url: WEBAPP_URL } }
                    ]]
                }
                : undefined;

            if (BANNER_URL) {
                await telegramBotApi('sendPhoto', {
                    chat_id: msg.chat.id,
                    photo: BANNER_URL,
                    caption,
                    parse_mode: 'HTML',
                    reply_markup: replyMarkup
                });
            } else {
                await telegramBotApi('sendMessage', {
                    chat_id: msg.chat.id,
                    text: caption,
                    parse_mode: 'HTML',
                    reply_markup: replyMarkup
                });
            }
        }
    } catch (err) {
        console.error('Webhook handler error:', err.message);
    }
});

/* ================= ОТДАЧА INDEX.HTML ================= */
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
});

/* ================= ЗАПУСК СЕРВЕРА ================= */
initDatabase()
    .then(async () => {
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`BrainAero server listening on port ${PORT}`);
        });

        if (BOT_TOKEN && WEBAPP_URL) {
            await telegramBotApi('setWebhook', {
                url: `${WEBAPP_URL}/telegram/webhook`,
                ...(WEBHOOK_SECRET ? { secret_token: WEBHOOK_SECRET } : {})
            });
        }
    })
    .catch((err) => {
        console.error('Failed to initialize database:', err);
        process.exit(1);
    });
