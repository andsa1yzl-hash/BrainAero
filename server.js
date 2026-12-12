// Aero Upgrader — Hardened Server-Authoritative Backend (Normalized Neon PostgreSQL)
// ENV на Render:
// BOT_TOKEN, WEBAPP_URL, DATABASE_URL, ADMIN_TG_ID, WEBHOOK_SECRET,
// ASSETS_BASE_URL, EXTRA_ASSETS_BASE_URL, BANNER_URL

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || `http://localhost:${PORT}`).trim().replace(/\/+$/, '');
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const ADMIN_TG_ID = String(process.env.ADMIN_TG_ID || '').trim();
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || ADMIN_TG_ID).trim();
const WEBHOOK_SECRET = String(process.env.WEBHOOK_SECRET || '').trim();

const ASSETS_BASE_URL = String(process.env.ASSETS_BASE_URL || '/assets/main').trim().replace(/\/+$/, '');
const EXTRA_ASSETS_BASE_URL = String(process.env.EXTRA_ASSETS_BASE_URL || '/assets/extra').trim().replace(/\/+$/, '');
const BANNER_URL = String(process.env.BANNER_URL || `${ASSETS_BASE_URL}/bannner.png`).trim();

const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const INIT_DATA_MAX_AGE_SEC = 43200;
const INIT_DATA_MAX_SKEW_SEC = 60;
const RTP_FACTOR = 0.94;
const CHANCE_CAP = 75;
const MAX_INVENTORY_SIZE = 100;
const TRADE_WINDOW_MS = 5 * 60 * 1000;
const MAX_ACTIVE_DEPOSITS_PER_USER = 2;
const MAX_ACTIVE_WITHDRAWS_PER_USER = 3;
const STARTING_BALANCE = 0;
const ADVENT_TOTAL_DAYS = 18;

if (!DATABASE_URL) {
    console.error('КРИТИЧЕСКАЯ ОШИБКА: DATABASE_URL не задан.');
    process.exit(1);
}
if (!ADMIN_TG_ID || !/^\d+$/.test(ADMIN_TG_ID)) {
    console.error('КРИТИЧЕСКАЯ ОШИБКА: ADMIN_TG_ID должен быть задан числовым Telegram ID.');
    process.exit(1);
}

const cleanConnStr = DATABASE_URL.replace(/([?&])channel_binding=[^&]*(&|$)/, (_, p1, p2) => (p2 === '&' ? p1 : ''));
const pgPool = new Pool({
    connectionString: cleanConnStr,
    ssl: { rejectUnauthorized: true },
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
});
pgPool.on('error', (err) => {
    console.error('Ошибка пула PostgreSQL:', err.message);
});

const assetUrl = (base, relPath) => {
    const cleanRel = String(relPath || '').replace(/^\/+/, '');
    return `${base}/${cleanRel}`;
};

const DRAGON_IMG = assetUrl(EXTRA_ASSETS_BASE_URL, 'dragoncannelloni.png');
const COIN_IMG = assetUrl(ASSETS_BASE_URL, 'Moneta.png');
const LOGO_IMG = assetUrl(ASSETS_BASE_URL, 'BrainAeroLooogo.png');
const ADVENT_IMG = assetUrl(ASSETS_BASE_URL, 'Advent.png');

// =========================================================================
// КАТАЛОГ ПРЕДМЕТОВ, КЕЙСОВ И ПОПОЛНЕНИЙ
// =========================================================================
const BRAINROTS = [
    { id: 'la_grande', name: 'La Grande Combination', price: 4, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'lagrande.webp') },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 8, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'nuclearo.png') },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 12, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'tangtang.png') },
    { id: 'tictac_sahur', name: 'TicTac Sahur', price: 15, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'tictacsahur.png') },
    { id: 'ventoliero', name: 'Ventoliero Pavonero', price: 21, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'ventolieropavlino.png') },
    { id: 'orcaledon', name: 'Orcaledon', price: 25, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'orcaledon.png') },
    { id: 'money_puggy', name: 'Money Money Puggy', price: 29, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'moneymoneypuggy.png') },
    { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'lavadorito.png') },
    { id: 'la_jolly_grande', name: 'La Jolly Grande', price: 41, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'lajollygrande.png') },
    { id: 'garama', name: 'Garama and Madundung', price: 46, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'garama.png') },
    { id: 'gold_gold_gold', name: 'Gold Gold Gold', price: 51, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'goldgoldgold.png') },
    { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'bupinbani.png') },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 69, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'burguru.png') },
    { id: 'celestial_pegasus', name: 'Celestial Pegasus', price: 81, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'celestialpegasus.png') },
    { id: 'capitano_moby', name: 'Capitano Moby', price: 102, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'capitano.png') },
    { id: 'cerberus', name: 'Cerberus', price: 131, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'cerberus.png') },
    { id: 'cooki_and_milki', name: 'Cooki and Milki', price: 159, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'cookiandmilki.png') },
    { id: 'jolly_jolly_sahur', name: 'Jolly Jolly Sahur', price: 201, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'jollyjollysahur.png') },
    { id: 'los_amigos_orig', name: 'Los Amigos', price: 241, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'losamigos.png') },
    { id: 'rico_dinero', name: 'Rico Dinero', price: 290, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'ricodinero2.png') },
    { id: 'steakini_fattini', name: 'Steakini Fattini', price: 340, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'stekinifatini.png') },
    { id: 'la_casa_boo', name: 'La Casa Boo', price: 410, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'lacasaboo2.png') },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 640, img: DRAGON_IMG },
    { id: 'rose_base', name: 'Rose Base', price: 2, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/RoseBase.webp') },
    { id: 'summer_base', name: 'Summer Base', price: 4, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/SummerBase.webp') },
    { id: 'taco_base', name: 'Taco Base', price: 6, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/TacoBase.webp') },
    { id: 'pot_of_gold_base', name: 'Pot Of Gold Base', price: 9, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/PotOfGoldBase.webp') },
    { id: 'bunny_base', name: 'Bunny Base', price: 13, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/BunnyBase.webp') },
    { id: 'yes_my_examen', name: 'Yes my Examen', price: 28, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/YesExamine.webp') },
    { id: 'los_amigos_new', name: 'Los Amigos', price: 121, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/LosAmigos.webp') },
    { id: 'noo_my_examen', name: 'Noo my Examen', price: 123, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/NooExamen.webp') },
    { id: 'quackini_snakini', name: 'Quackini Snakini', price: 291, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/QuackiniSnakini.webp') },
    { id: 'la_breakfast', name: 'La Breakfast Combinasion', price: 921, img: assetUrl(ASSETS_BASE_URL, 'Brainrots/LaBreakfast.webp') }
];
const BRAINROT_MAP = new Map(BRAINROTS.map(b => [b.id, b]));

const CASES_DATA = [
    { id: 'base_case', name: 'Базовый кейс', price: 9, img: assetUrl(ASSETS_BASE_URL, 'cases/Base_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #157a4c)', locked: false, poolIds: ['la_grande', 'summer_base', 'taco_base', 'nuclearo', 'pot_of_gold_base', 'tang_tang', 'bunny_base', 'tictac_sahur'] },
    { id: 'autumn_case', name: 'Осенний кейс', price: 49, img: assetUrl(ASSETS_BASE_URL, 'cases/Autumn_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #22b573)', locked: false, poolIds: ['ventoliero', 'orcaledon', 'yes_my_examen', 'money_puggy', 'lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro'] },
    { id: 'money_case', name: 'Денежный кейс', price: 99, img: assetUrl(ASSETS_BASE_URL, 'cases/Money_case.png'), barColor: 'linear-gradient(90deg, #157a4c, #c91c32)', locked: false, poolIds: ['lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus'] },
    { id: 'king_case', name: 'Королевский кейс', price: 199, img: assetUrl(ASSETS_BASE_URL, 'cases/King_case.png'), barColor: 'linear-gradient(90deg, #ef2b44, #157a4c, #ef2b44)', locked: false, poolIds: ['burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini'] },
    { id: 'newyear_case', name: 'Новогодний кейс', price: 499, img: assetUrl(ASSETS_BASE_URL, 'cases/NewYear_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #22b573, #c91c32)', locked: false, poolIds: ['jolly_jolly_sahur', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'dragon_cannelloni', 'la_breakfast'] },
    { id: 'winter_case', name: 'Зимний кейс', price: 1999, img: assetUrl(ASSETS_BASE_URL, 'cases/Winter_case.png'), barColor: 'linear-gradient(90deg, #22b573, #c91c32, #22b573)', locked: false, poolIds: ['dragon_cannelloni', 'la_breakfast'] },
    { id: 'telegram_case', name: 'ТГК кейс', price: 1, img: assetUrl(ASSETS_BASE_URL, 'cases/Telegram_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #157a4c)', locked: true, poolIds: [] },
    { id: 'user_case', name: 'Юзернейм кейс', price: 2, img: assetUrl(ASSETS_BASE_URL, 'cases/User_case.png'), barColor: 'linear-gradient(90deg, #157a4c, #c91c32)', locked: true, poolIds: [] }
];
const CASE_MAP = new Map(CASES_DATA.map(c => [c.id, c]));

const DEPOSIT_CATALOG = [
    { id: 'dep_garama', name: 'Garama and Madundung', price: 51, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'garama.png') },
    { id: 'dep_cerberus', name: 'Cerberus', price: 121, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'cerberus.png') },
    { id: 'dep_capitano', name: 'Capitano Moby', price: 110, img: assetUrl(EXTRA_ASSETS_BASE_URL, 'capitano.png') },
    { id: 'dep_dragon', name: 'Dragon Cannelloni', price: 950, img: DRAGON_IMG }
];
const DEPOSIT_BY_ID = new Map(DEPOSIT_CATALOG.map(d => [d.id, d]));

const WITHDRAW_ALLOWED_IDS = new Set(['garama', 'burguro', 'cerberus', 'dragon_cannelloni']);

// =========================================================================
// ЛОГИКА АДВЕНТ-КАЛЕНДАРЯ (18 ДНЕЙ ДО 31 ДЕКАБРЯ)
// =========================================================================
function getCurrentAdventState(now = new Date()) {
    const mskMs = now.getTime() + 3 * 3600 * 1000;
    const msk = new Date(mskMs);
    const month = msk.getUTCMonth(); // 11 = декабрь
    const dayOfMonth = msk.getUTCDate();

    let unlockedDay = 0;
    if (month === 11) {
        if (dayOfMonth <= 14) {
            unlockedDay = 1;
        } else if (dayOfMonth <= 31) {
            unlockedDay = Math.min(ADVENT_TOTAL_DAYS, dayOfMonth - 13);
        }
    } else if (month === 0) {
        unlockedDay = 0; // Новый год уже наступил, адвент завершён
    } else {
        unlockedDay = 1;
    }

    const daysMeta = Array.from({ length: ADVENT_TOTAL_DAYS }, (_, idx) => {
        const day = idx + 1;
        const calDate = `${13 + day} дек.`;
        let rewardLabel = '2 м.';
        let isRandom = false;
        if (day <= 5) {
            rewardLabel = '2 монеты';
        } else if (day <= 10) {
            rewardLabel = '3 монеты';
        } else {
            rewardLabel = '2–5 монет';
            isRandom = true;
        }
        return { day, calDate, rewardLabel, isRandom };
    });

    return {
        totalDays: ADVENT_TOTAL_DAYS,
        unlockedDay,
        daysMeta
    };
}

function rollAdventReward(day) {
    if (day >= 1 && day <= 5) return 2;
    if (day >= 6 && day <= 10) return 3;
    if (day >= 11 && day <= 18) return crypto.randomInt(2, 6); // от 2 до 5 включительно
    return 0;
}

// =========================================================================
// ИНИЦИАЛИЗАЦИЯ НОРМАЛИЗОВАННЫХ ТАБЛИЦ POSTGRESQL
// =========================================================================
async function initDatabase() {
    const client = await pgPool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS users (
                tg_id TEXT PRIMARY KEY,
                username TEXT NOT NULL DEFAULT '',
                balance INTEGER NOT NULL DEFAULT 0,
                total_deposited INTEGER NOT NULL DEFAULT 0,
                first_deposit_at TIMESTAMPTZ NULL,
                inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
                best_drop JSONB NULL,
                advent_claims JSONB NOT NULL DEFAULT '{}'::jsonb,
                last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            ALTER TABLE users ADD COLUMN IF NOT EXISTS advent_claims JSONB NOT NULL DEFAULT '{}'::jsonb;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
            CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users (last_seen_at);

            CREATE TABLE IF NOT EXISTS bot_users (
                tg_id TEXT PRIMARY KEY,
                username TEXT NOT NULL DEFAULT '',
                chat_id TEXT NOT NULL,
                started_at TIMESTAMPTZ NULL
            );

            CREATE TABLE IF NOT EXISTS deposits (
                id TEXT PRIMARY KEY,
                tg_id TEXT NOT NULL,
                username TEXT NOT NULL DEFAULT '',
                roblox_nick TEXT NOT NULL,
                items JSONB NOT NULL DEFAULT '[]'::jsonb,
                total_coins INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending_operator',
                operator_target_nick TEXT NOT NULL DEFAULT '',
                trade_expires_at BIGINT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                completed_at TIMESTAMPTZ NULL
            );
            CREATE INDEX IF NOT EXISTS idx_deposits_tg_status ON deposits (tg_id, status);

            CREATE TABLE IF NOT EXISTS withdraw_queue (
                id TEXT PRIMARY KEY,
                seq BIGSERIAL,
                tg_id TEXT NOT NULL,
                username TEXT NOT NULL DEFAULT '',
                roblox_nick TEXT NOT NULL,
                items JSONB NOT NULL DEFAULT '[]'::jsonb,
                total_price INTEGER NOT NULL,
                status TEXT NOT NULL DEFAULT 'queued',
                operator_target_nick TEXT NOT NULL DEFAULT '',
                trade_expires_at BIGINT NULL,
                cancel_reason TEXT NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                completed_at TIMESTAMPTZ NULL,
                cancelled_at TIMESTAMPTZ NULL
            );
            CREATE INDEX IF NOT EXISTS idx_withdraw_status_seq ON withdraw_queue (status, seq);
            CREATE INDEX IF NOT EXISTS idx_withdraw_tg ON withdraw_queue (tg_id);

            CREATE TABLE IF NOT EXISTS app_settings (
                id INTEGER PRIMARY KEY,
                withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE,
                deposits_enabled BOOLEAN NOT NULL DEFAULT TRUE
            );
            ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS deposits_enabled BOOLEAN NOT NULL DEFAULT TRUE;
            INSERT INTO app_settings (id, withdrawals_enabled, deposits_enabled)
            VALUES (1, TRUE, TRUE)
            ON CONFLICT (id) DO NOTHING;
        `);
        console.log('Нормализованная схема PostgreSQL инициализирована.');
    } finally {
        client.release();
    }
}

// =========================================================================
// MIDDLEWARE БЕЗОПАСНОСТИ: ЖЁСТКИЙ CORS, CSP С NONCE, ISOLATED STATIC
// =========================================================================
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

const ALLOWED_ORIGINS = new Set([
    WEBAPP_URL,
    'https://web.telegram.org'
].filter(Boolean));

app.use((req, res, next) => {
    const nonce = crypto.randomBytes(16).toString('base64');
    res.locals.cspNonce = nonce;

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; " +
        `script-src 'self' 'nonce-${nonce}' https://telegram.org; " +
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
        "font-src 'self' https://fonts.gstatic.com; " +
        "img-src 'self' data: https:; " +
        `connect-src 'self' ${WEBAPP_URL}; ` +
        "object-src 'none'; " +
        "base-uri 'self'; " +
        "frame-ancestors https://web.telegram.org https://*.telegram.org;"
    );

    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-telegram-init-data');
    if (req.method === 'OPTIONS') {
        return origin && !ALLOWED_ORIGINS.has(origin) ? res.sendStatus(403) : res.sendStatus(204);
    }
    return next();
});

const rateBuckets = new Map();
const MAX_RATE_BUCKETS = 10000;
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
    }
}, 30000).unref();

function createRateLimiter(windowMs, maxRequests, scope = 'api') {
    return (req, res, next) => {
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        const verified = resolveVerifiedUser(req);
        const actor = verified ? `tg:${verified.id}` : `ip:${ip}`;
        const key = `${scope}:${actor}`;
        const now = Date.now();

        let entry = rateBuckets.get(key);
        if (!entry || now > entry.resetAt) {
            if (rateBuckets.size >= MAX_RATE_BUCKETS) {
                const firstKey = rateBuckets.keys().next().value;
                if (firstKey) rateBuckets.delete(firstKey);
            }
            entry = { count: 1, resetAt: now + windowMs };
            rateBuckets.set(key, entry);
            return next();
        }
        if (entry.count >= maxRequests) {
            return res.status(429).json({ error: 'Слишком много запросов. Подождите немного.' });
        }
        entry.count += 1;
        return next();
    };
}

app.use('/api/', createRateLimiter(10000, 45, 'api_general'));
app.use('/telegram/webhook', createRateLimiter(10000, 40, 'tg_webhook'));

const PUBLIC_DIR = path.join(__dirname, 'public');
if (fs.existsSync(PUBLIC_DIR)) {
    app.use(express.static(PUBLIC_DIR, { index: false, dotfiles: 'deny' }));
}

app.get('/api/ping', (req, res) => {
    res.json({ ok: true, ts: Date.now() });
});

app.get('/api/public-config', (req, res) => {
    const advent = getCurrentAdventState();
    res.json({
        ok: true,
        minDepositForWithdraw: MIN_DEPOSIT_FOR_WITHDRAW,
        rtpFactor: RTP_FACTOR,
        maxUpgradeChance: CHANCE_CAP,
        coinImg: COIN_IMG,
        logoImg: LOGO_IMG,
        adventImg: ADVENT_IMG,
        adventTotalDays: advent.totalDays,
        adventDaysMeta: advent.daysMeta,
        brainrots: BRAINROTS,
        cases: CASES_DATA,
        depositCatalog: DEPOSIT_CATALOG,
        withdrawableIds: Array.from(WITHDRAW_ALLOWED_IDS)
    });
});

// =========================================================================
// ПРОВЕРКА ПОДПИСИ TELEGRAM WEBAPP INITDATA
// =========================================================================
function verifyTelegramWebAppData(initData) {
    if (!BOT_TOKEN || !initData || typeof initData !== 'string') return null;
    try {
        const urlParams = new URLSearchParams(initData);
        const hash = urlParams.get('hash');
        const authDateStr = urlParams.get('auth_date');
        if (!hash || !authDateStr || !/^[a-f0-9]{64}$/i.test(hash)) return null;

        const authDate = Number(authDateStr);
        const nowSec = Math.floor(Date.now() / 1000);
        if (!Number.isFinite(authDate) || authDate <= 0) return null;
        if (authDate > nowSec + INIT_DATA_MAX_SKEW_SEC || nowSec - authDate > INIT_DATA_MAX_AGE_SEC) {
            return null;
        }

        urlParams.delete('hash');
        const dataCheckString = Array.from(urlParams.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => `${k}=${v}`)
            .join('\n');

        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

        const hashBuf = Buffer.from(hash, 'hex');
        const calcBuf = Buffer.from(calculatedHash, 'hex');
        if (hashBuf.length !== calcBuf.length || !crypto.timingSafeEqual(hashBuf, calcBuf)) {
            return null;
        }

        const userRaw = urlParams.get('user');
        return userRaw ? JSON.parse(userRaw) : null;
    } catch {
        return null;
    }
}

function resolveVerifiedUser(req) {
    const initData = req.headers['x-telegram-init-data'] || '';
    const verifiedUser = verifyTelegramWebAppData(initData);
    if (!verifiedUser || !verifiedUser.id) return null;

    const tgId = String(verifiedUser.id).trim();
    if (!/^\d+$/.test(tgId)) return null;

    const cleanUsername = String(verifiedUser.username || '').replace(/^@/, '').trim();
    const displayName = cleanUsername || `tg_${tgId}`;

    return {
        id: tgId,
        username: cleanUsername,
        displayName
    };
}

const isAdminIdentity = (identity) => Boolean(identity && identity.id === ADMIN_TG_ID);

function sanitizeRobloxNick(nick) {
    const clean = String(nick || '').trim();
    return /^[A-Za-z0-9_]{3,20}$/.test(clean) ? clean : null;
}

// =========================================================================
// ХЕЛПЕРЫ POSTGRESQL И ЭКОНОМИКИ
// =========================================================================
async function withTx(fn) {
    const client = await pgPool.connect();
    try {
        await client.query('BEGIN');
        const res = await fn(client);
        await client.query('COMMIT');
        return res;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

async function expireStaleTrades(client) {
    const now = Date.now();
    await client.query(
        `UPDATE withdraw_queue
         SET status = 'cancelled', cancelled_at = NOW(), cancel_reason = 'Истекло 5-минутное окно отправки трейда'
         WHERE status = 'waiting_trade' AND trade_expires_at IS NOT NULL AND trade_expires_at < $1`,
        [now]
    );
    await client.query(
        `UPDATE deposits
         SET status = 'expired'
         WHERE status = 'waiting_trade' AND trade_expires_at IS NOT NULL AND trade_expires_at < $1`,
        [now]
    );
    await client.query(`DELETE FROM withdraw_queue WHERE status IN ('completed', 'cancelled') AND created_at < NOW() - INTERVAL '30 days'`);
    await client.query(`DELETE FROM deposits WHERE status IN ('completed', 'expired') AND created_at < NOW() - INTERVAL '30 days'`);
}

async function getOrLockUser(client, identity) {
    await client.query(
        `INSERT INTO users (tg_id, username, balance, total_deposited, inventory, advent_claims, last_seen_at)
         VALUES ($1, $2, $3, 0, '[]'::jsonb, '{}'::jsonb, NOW())
         ON CONFLICT (tg_id) DO NOTHING`,
        [identity.id, identity.username || '', STARTING_BALANCE]
    );
    const res = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [identity.id]);
    const row = res.rows[0];
    if (identity.username && row.username !== identity.username) {
        await client.query('UPDATE users SET username = $1, last_seen_at = NOW() WHERE tg_id = $2', [identity.username, identity.id]);
        row.username = identity.username;
    } else {
        await client.query('UPDATE users SET last_seen_at = NOW() WHERE tg_id = $1', [identity.id]);
    }
    row.inventory = Array.isArray(row.inventory) ? row.inventory : [];
    row.advent_claims = (row.advent_claims && typeof row.advent_claims === 'object' && !Array.isArray(row.advent_claims)) ? row.advent_claims : {};
    return row;
}

async function getActiveWithdrawalsMap(client) {
    const res = await client.query(
        `SELECT * FROM withdraw_queue WHERE status IN ('queued', 'waiting_trade') ORDER BY seq ASC`
    );
    const rows = res.rows;
    const queuedUids = new Set();
    rows.forEach((r, idx) => {
        r.position = idx + 1;
        if (Array.isArray(r.items)) {
            r.items.forEach(it => it?.uid && queuedUids.add(String(it.uid)));
        }
    });
    return { activeRows: rows, queuedUids };
}

async function hasQualifyingDeposit(client, identity) {
    if (isAdminIdentity(identity)) return true;
    const res = await client.query(
        `SELECT total_deposited, first_deposit_at FROM users WHERE tg_id = $1`,
        [identity.id]
    );
    const u = res.rows[0];
    if (!u) return false;
    return Number(u.total_deposited) >= MIN_DEPOSIT_FOR_WITHDRAW && Boolean(u.first_deposit_at);
}

function updateBestDropObj(currentBest, brainrot) {
    if (!brainrot) return currentBest;
    if (!currentBest || brainrot.price > (Number(currentBest.price) || 0)) {
        return { id: brainrot.id, name: brainrot.name, price: brainrot.price, img: brainrot.img };
    }
    return currentBest;
}

async function buildPlayerState(client, identity, userRow) {
    const settingsRes = await client.query('SELECT withdrawals_enabled, deposits_enabled FROM app_settings WHERE id = 1');
    const withdrawalsEnabled = settingsRes.rows[0] ? Boolean(settingsRes.rows[0].withdrawals_enabled) : true;
    const depositsEnabled = settingsRes.rows[0] ? Boolean(settingsRes.rows[0].deposits_enabled) : true;
    const { activeRows } = await getActiveWithdrawalsMap(client);

    const myReqRes = await client.query(
        `SELECT * FROM withdraw_queue WHERE tg_id = $1 ORDER BY seq DESC LIMIT 20`,
        [identity.id]
    );
    const myRequests = myReqRes.rows.map(r => {
        const activeMatch = activeRows.find(a => a.id === r.id);
        const itemsList = Array.isArray(r.items) ? r.items : [];
        const summaryTitle = itemsList.length <= 1
            ? (itemsList[0]?.name || 'Предмет')
            : `${itemsList[0]?.name || 'Предмет'} и ещё ${itemsList.length - 1}`;
        return {
            id: r.id,
            robloxNick: r.roblox_nick,
            uid: itemsList[0]?.uid || '',
            brainrotName: summaryTitle,
            brainrotPrice: Number(r.total_price) || 0,
            items: itemsList,
            status: r.status,
            operatorTargetNick: r.operator_target_nick || '',
            tradeExpiresAt: r.trade_expires_at ? Number(r.trade_expires_at) : null,
            position: activeMatch ? activeMatch.position : null
        };
    });

    const canWithdraw = await hasQualifyingDeposit(client, identity);
    const advent = getCurrentAdventState();

    return {
        ok: true,
        username: identity.displayName,
        balance: Math.max(0, Number(userRow.balance) || 0),
        inventory: Array.isArray(userRow.inventory) ? userRow.inventory : [],
        bestDrop: userRow.best_drop || null,
        totalDeposited: Math.max(0, Number(userRow.total_deposited) || 0),
        canWithdrawByDeposit: canWithdraw,
        isAdmin: isAdminIdentity(identity),
        withdrawalsEnabled,
        depositsEnabled,
        queueLength: activeRows.length,
        myRequests,
        adventUnlockedDay: advent.unlockedDay,
        adventClaims: userRow.advent_claims || {}
    };
}

// =========================================================================
// СЕРВЕРНЫЙ RNG
// =========================================================================
function getValidCasePool(caseObj) {
    return (caseObj.poolIds || [])
        .map(id => BRAINROT_MAP.get(id))
        .filter(b => b && b.price >= Math.floor(caseObj.price * 0.35));
}

function rollCaseDrop(caseObj) {
    const pool = getValidCasePool(caseObj);
    if (!pool.length) return null;
    const weights = pool.map(b => {
        const ratio = Math.max(0.15, b.price / Math.max(1, caseObj.price));
        return Math.max(1, Math.round(10000 / Math.pow(ratio, 1.38)));
    });
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    let ticket = crypto.randomInt(0, totalWeight);
    for (let i = 0; i < pool.length; i++) {
        if (ticket < weights[i]) return pool[i];
        ticket -= weights[i];
    }
    return pool[0];
}

function computeUpgradeChance(sourcePrice, targetPrice) {
    if (!sourcePrice || !targetPrice || targetPrice <= sourcePrice) return 0;
    const raw = (sourcePrice / targetPrice) * RTP_FACTOR * 100;
    return Math.max(1, Math.min(CHANCE_CAP, Number(raw.toFixed(2))));
}

// =========================================================================
// TELEGRAM BOT API
// =========================================================================
async function setupTelegramWebhook() {
    if (!BOT_TOKEN || !WEBHOOK_SECRET || !WEBAPP_URL.startsWith('https://')) {
        console.warn('Webhook не установлен: проверьте BOT_TOKEN, WEBHOOK_SECRET и https:// в WEBAPP_URL');
        return;
    }
    const webhookUrl = `${WEBAPP_URL}/telegram/webhook`;
    try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: webhookUrl,
                allowed_updates: ['message'],
                secret_token: WEBHOOK_SECRET
            }),
            signal: AbortSignal.timeout(8000)
        });
        const data = await res.json();
        if (data?.ok) console.log(`Webhook зарегистрирован: ${webhookUrl}`);
        else console.error('Ошибка setWebhook:', data);
    } catch (err) {
        console.error('Сбой setWebhook:', err.message);
    }
}

async function sendTelegramMessage(chatId, text, extra = {}) {
    if (!BOT_TOKEN || !chatId) return;
    try {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text, ...extra }),
            signal: AbortSignal.timeout(8000)
        });
    } catch (e) {
        console.error('Ошибка sendMessage:', e.message);
    }
}

async function getBotChatId(client, tgId) {
    if (!tgId) return null;
    const res = await client.query('SELECT chat_id FROM bot_users WHERE tg_id = $1', [String(tgId)]);
    return res.rows[0]?.chat_id || null;
}

// =========================================================================
// API ЭНДПОИНТЫ ИГРЫ И АДВЕНТ-КАЛЕНДАРЯ
// =========================================================================
app.get('/api/state', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    try {
        const payload = await withTx(async (client) => {
            await expireStaleTrades(client);
            const userRow = await getOrLockUser(client, identity);
            return buildPlayerState(client, identity, userRow);
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/state:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/advent/claim', createRateLimiter(5000, 10, 'advent_claim'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const day = Math.round(Number(req.body?.day || 0));
    if (!Number.isInteger(day) || day < 1 || day > ADVENT_TOTAL_DAYS) {
        return res.status(400).json({ error: 'Некорректный день календаря' });
    }

    const advent = getCurrentAdventState();
    if (advent.unlockedDay <= 0) {
        return res.status(400).json({ error: 'Новогодний адвент-календарь уже завершился' });
    }
    if (day > advent.unlockedDay) {
        return res.status(400).json({ error: 'Этот день календаря ещё не наступил' });
    }

    try {
        const result = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);
            const claims = userRow.advent_claims || {};
            if (claims[String(day)] !== undefined) {
                return { status: 400, payload: { error: `Награда за день #${day} уже получена` } };
            }

            const reward = rollAdventReward(day);
            claims[String(day)] = reward;
            userRow.advent_claims = claims;
            userRow.balance += reward;

            await client.query(
                `UPDATE users SET balance = $1, advent_claims = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [userRow.balance, JSON.stringify(userRow.advent_claims), identity.id]
            );

            return {
                status: 200,
                payload: {
                    ...(await buildPlayerState(client, identity, userRow)),
                    claimedDay: day,
                    reward
                }
            };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/advent/claim:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/cases/open', createRateLimiter(5000, 10, 'cases_open'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const caseObj = CASE_MAP.get(String(req.body?.caseId || ''));
    const mult = Math.round(Number(req.body?.mult ?? 1));
    if (!caseObj || caseObj.locked || !caseObj.poolIds.length) {
        return res.status(400).json({ error: 'Кейс недоступен' });
    }
    if (![1, 2, 3, 5, 10].includes(mult)) {
        return res.status(400).json({ error: 'Некорректное количество кейсов' });
    }

    try {
        const result = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);
            const totalCost = caseObj.price * mult;
            if (userRow.balance < totalCost) {
                return { status: 400, payload: { error: `Недостаточно монет (нужно ${totalCost})` } };
            }
            if (userRow.inventory.length + mult > MAX_INVENTORY_SIZE) {
                return { status: 400, payload: { error: `Инвентарь заполнен (макс. ${MAX_INVENTORY_SIZE})` } };
            }

            const eligibleForWithdraw = Boolean(userRow.first_deposit_at) || isAdminIdentity(identity);
            userRow.balance -= totalCost;
            const balanceAfterDebit = userRow.balance;
            const drops = [];

            for (let i = 0; i < mult; i++) {
                const drop = rollCaseDrop(caseObj);
                if (!drop) return { status: 500, payload: { error: 'Ошибка генерации дропа' } };
                const entry = {
                    uid: crypto.randomBytes(6).toString('hex'),
                    brainrotId: drop.id,
                    withdrawableEligible: eligibleForWithdraw
                };
                userRow.inventory.unshift(entry);
                userRow.best_drop = updateBestDropObj(userRow.best_drop, drop);
                drops.push({ uid: entry.uid, brainrotId: drop.id, name: drop.name, price: drop.price, img: drop.img });
            }

            await client.query(
                `UPDATE users SET balance = $1, inventory = $2::jsonb, best_drop = $3::jsonb, updated_at = NOW() WHERE tg_id = $4`,
                [userRow.balance, JSON.stringify(userRow.inventory), JSON.stringify(userRow.best_drop), identity.id]
            );

            return {
                status: 200,
                payload: { ...(await buildPlayerState(client, identity, userRow)), balanceAfterDebit, drops }
            };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/cases/open:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/upgrade', createRateLimiter(5000, 12, 'upgrade'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const { sourceUid, targetBrainrotId } = req.body || {};
    if (!sourceUid || !targetBrainrotId) {
        return res.status(400).json({ error: 'Выберите исходный и целевой предмет' });
    }

    try {
        const result = await withTx(async (client) => {
            await expireStaleTrades(client);
            const userRow = await getOrLockUser(client, identity);
            const { queuedUids } = await getActiveWithdrawalsMap(client);

            if (queuedUids.has(String(sourceUid))) {
                return { status: 400, payload: { error: 'Предмет находится в очереди на вывод' } };
            }

            const invIdx = userRow.inventory.findIndex(it => it.uid === String(sourceUid));
            if (invIdx === -1) return { status: 404, payload: { error: 'Предмет не найден' } };

            const srcItem = userRow.inventory[invIdx];
            const sourceBrainrot = BRAINROT_MAP.get(srcItem.brainrotId);
            const targetBrainrot = BRAINROT_MAP.get(String(targetBrainrotId));
            if (!sourceBrainrot || !targetBrainrot || targetBrainrot.price <= sourceBrainrot.price) {
                return { status: 400, payload: { error: 'Некорректные параметры апгрейда' } };
            }

            const chance = computeUpgradeChance(sourceBrainrot.price, targetBrainrot.price);
            const roll = crypto.randomInt(0, 1000000) / 10000;
            const win = roll < chance;
            const winLimit = (chance / 100) * 360;
            const stopDeg = win
                ? (2 + (crypto.randomInt(0, 10000) / 10000) * Math.max(1, winLimit - 4))
                : (winLimit + 2 + (crypto.randomInt(0, 10000) / 10000) * Math.max(1, 360 - winLimit - 4));

            if (win) {
                const inheritEligible = Boolean(srcItem.withdrawableEligible) || Boolean(userRow.first_deposit_at) || isAdminIdentity(identity);
                userRow.inventory[invIdx] = {
                    uid: crypto.randomBytes(6).toString('hex'),
                    brainrotId: targetBrainrot.id,
                    withdrawableEligible: inheritEligible
                };
                userRow.best_drop = updateBestDropObj(userRow.best_drop, targetBrainrot);
            } else {
                userRow.inventory.splice(invIdx, 1);
            }

            await client.query(
                `UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [JSON.stringify(userRow.inventory), JSON.stringify(userRow.best_drop), identity.id]
            );

            return {
                status: 200,
                payload: {
                    ...(await buildPlayerState(client, identity, userRow)),
                    win,
                    chance,
                    stopDeg: Number(stopDeg.toFixed(2))
                }
            };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/upgrade:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/inventory/sell', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const uid = String(req.body?.uid || '');
    if (!uid) return res.status(400).json({ error: 'Не передан ID предмета' });

    try {
        const result = await withTx(async (client) => {
            await expireStaleTrades(client);
            const userRow = await getOrLockUser(client, identity);
            const { queuedUids } = await getActiveWithdrawalsMap(client);
            if (queuedUids.has(uid)) {
                return { status: 400, payload: { error: 'Предмет стоит в очереди на вывод' } };
            }
            const idx = userRow.inventory.findIndex(it => it.uid === uid);
            if (idx === -1) return { status: 404, payload: { error: 'Предмет не найден' } };

            const b = BRAINROT_MAP.get(userRow.inventory[idx].brainrotId);
            const gained = b ? b.price : 0;
            userRow.inventory.splice(idx, 1);
            userRow.balance += gained;

            await client.query(
                `UPDATE users SET balance = $1, inventory = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [userRow.balance, JSON.stringify(userRow.inventory), identity.id]
            );
            return { status: 200, payload: { ...(await buildPlayerState(client, identity, userRow)), gained } };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/inventory/sell:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/inventory/sell-all', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    try {
        const result = await withTx(async (client) => {
            await expireStaleTrades(client);
            const userRow = await getOrLockUser(client, identity);
            const { queuedUids } = await getActiveWithdrawalsMap(client);

            let gained = 0;
            let soldCount = 0;
            const kept = [];
            for (const item of userRow.inventory) {
                if (queuedUids.has(String(item.uid))) {
                    kept.push(item);
                } else {
                    const b = BRAINROT_MAP.get(item.brainrotId);
                    gained += b ? b.price : 0;
                    soldCount += 1;
                }
            }
            if (!soldCount) return { status: 400, payload: { error: 'Нет доступных для продажи предметов' } };

            userRow.inventory = kept;
            userRow.balance += gained;
            await client.query(
                `UPDATE users SET balance = $1, inventory = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [userRow.balance, JSON.stringify(userRow.inventory), identity.id]
            );
            return { status: 200, payload: { ...(await buildPlayerState(client, identity, userRow)), gained, soldCount } };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/inventory/sell-all:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// АДМИН-ДЕЙСТВИЯ, СТАТИСТИКА ОНЛАЙНА И ВКЛЮЧЕНИЕ ПОПОЛНЕНИЙ
// =========================================================================
app.get('/api/admin/overview', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    try {
        const data = await withTx(async (client) => {
            const settingsRes = await client.query('SELECT withdrawals_enabled, deposits_enabled FROM app_settings WHERE id = 1');
            const onlineRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen_at > NOW() - INTERVAL '2 minutes'`);
            const active24Res = await client.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen_at > NOW() - INTERVAL '24 hours'`);
            const totalUsersRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM users`);
            const botUsersRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM bot_users WHERE started_at IS NOT NULL`);

            return {
                ok: true,
                withdrawalsEnabled: Boolean(settingsRes.rows[0]?.withdrawals_enabled),
                depositsEnabled: Boolean(settingsRes.rows[0]?.deposits_enabled),
                onlineNow: onlineRes.rows[0]?.cnt || 0,
                active24h: active24Res.rows[0]?.cnt || 0,
                totalWebappUsers: totalUsersRes.rows[0]?.cnt || 0,
                totalBotUsers: botUsersRes.rows[0]?.cnt || 0
            };
        });
        return res.json(data);
    } catch (err) {
        console.error('Ошибка /api/admin/overview:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/toggle', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    try {
        const depositsEnabled = await withTx(async (client) => {
            const curRes = await client.query('SELECT deposits_enabled FROM app_settings WHERE id = 1 FOR UPDATE');
            const nextVal = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !curRes.rows[0]?.deposits_enabled;
            await client.query('UPDATE app_settings SET deposits_enabled = $1 WHERE id = 1', [nextVal]);
            return nextVal;
        });
        return res.json({ ok: true, depositsEnabled });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits/toggle:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/grant-coins', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const amount = Math.round(Number(req.body?.coins ?? 0));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    if (amount <= 0 || amount > 1000000) return res.status(400).json({ error: 'Некорректная сумма' });

    try {
        const payload = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);
            userRow.balance += amount;
            if (countAsDeposit) {
                userRow.total_deposited += amount;
                userRow.first_deposit_at = userRow.first_deposit_at || new Date().toISOString();
            }
            await client.query(
                `UPDATE users SET balance = $1, total_deposited = $2, first_deposit_at = COALESCE(first_deposit_at, $3), updated_at = NOW() WHERE tg_id = $4`,
                [userRow.balance, userRow.total_deposited, countAsDeposit ? new Date().toISOString() : null, identity.id]
            );
            return buildPlayerState(client, identity, userRow);
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/grant-coins:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/grant-item', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const b = BRAINROT_MAP.get(String(req.body?.brainrotId || ''));
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });

    try {
        const result = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);
            if (userRow.inventory.length >= MAX_INVENTORY_SIZE) {
                return { status: 400, payload: { error: 'Инвентарь переполнен' } };
            }
            userRow.inventory.unshift({
                uid: crypto.randomBytes(6).toString('hex'),
                brainrotId: b.id,
                withdrawableEligible: true
            });
            userRow.best_drop = updateBestDropObj(userRow.best_drop, b);
            await client.query(
                `UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [JSON.stringify(userRow.inventory), JSON.stringify(userRow.best_drop), identity.id]
            );
            return { status: 200, payload: await buildPlayerState(client, identity, userRow) };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/admin/grant-item:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// СИСТЕМА ПОПОЛНЕНИЙ
// =========================================================================
function calculateDepositItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 10) return null;
    const safeItems = [];
    let totalCoins = 0;
    let totalQty = 0;

    for (const raw of rawItems) {
        if (!raw || typeof raw !== 'object') return null;
        const qty = Math.round(Number(raw.qty) || 0);
        if (qty < 1 || qty > 10) return null;
        totalQty += qty;
        if (totalQty > 10) return null;

        const cat = DEPOSIT_BY_ID.get(String(raw.id || ''));
        if (!cat) return null;
        safeItems.push({ id: cat.id, name: cat.name, unitPrice: cat.price, qty });
        totalCoins += cat.price * qty;
    }
    return totalCoins > 0 ? { safeItems, totalCoins } : null;
}

app.post('/api/deposits', createRateLimiter(60000, 4, 'deposits_create'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const cleanNick = sanitizeRobloxNick(req.body?.robloxNick);
    if (!cleanNick) return res.status(400).json({ error: 'Некорректный ник в Roblox (3–20 символов: A-Za-z0-9_)' });

    const computed = calculateDepositItems(req.body?.items);
    if (!computed) return res.status(400).json({ error: 'Выберите корректные предметы из каталога пополнения' });

    try {
        const out = await withTx(async (client) => {
            await expireStaleTrades(client);

            const settingsRes = await client.query('SELECT deposits_enabled FROM app_settings WHERE id = 1 FOR SHARE');
            if (settingsRes.rows[0] && !settingsRes.rows[0].deposits_enabled && !isAdminIdentity(identity)) {
                return { status: 403, error: 'Приём пополнений временно закрыт оператором' };
            }

            await getOrLockUser(client, identity);

            const activeCountRes = await client.query(
                `SELECT COUNT(*)::int AS cnt FROM deposits WHERE tg_id = $1 AND status IN ('pending_operator', 'waiting_trade')`,
                [identity.id]
            );
            if ((activeCountRes.rows[0]?.cnt || 0) >= MAX_ACTIVE_DEPOSITS_PER_USER) {
                return { status: 429, error: `У вас уже есть ${MAX_ACTIVE_DEPOSITS_PER_USER} активные заявки на пополнение.` };
            }

            const depId = crypto.randomBytes(4).toString('hex').toUpperCase();
            await client.query(
                `INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status)
                 VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending_operator')`,
                [depId, identity.id, identity.displayName, cleanNick, JSON.stringify(computed.safeItems), computed.totalCoins]
            );

            return {
                status: 200,
                deposit: {
                    id: depId,
                    robloxNick: cleanNick,
                    items: computed.safeItems,
                    totalCoins: computed.totalCoins,
                    status: 'pending_operator',
                    operatorTargetNick: ''
                }
            };
        });

        if (out.status !== 200) return res.status(out.status).json({ error: out.error });

        const lines = computed.safeItems.map(i => `- x${i.qty} ${i.name} (${i.unitPrice * i.qty} м.)`).join('\n');
        await sendTelegramMessage(
            ADMIN_CHAT_ID,
            `Новая заявка на пополнение #${out.deposit.id}\n${lines}\nИтого монет: ${computed.totalCoins}\nИгрок: @${identity.displayName} (ID: ${identity.id})\nRoblox ник: ${cleanNick}`
        );

        return res.json({ ok: true, deposit: out.deposit });
    } catch (err) {
        console.error('Ошибка /api/deposits:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/deposits/my', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Требуется действующий Telegram initData' });

    const id = String(req.query.id || '').trim();
    if (!id) return res.json({ deposit: null });

    try {
        const deposit = await withTx(async (client) => {
            await expireStaleTrades(client);
            const r = await client.query(`SELECT * FROM deposits WHERE id = $1 AND tg_id = $2`, [id, identity.id]);
            const row = r.rows[0];
            if (!row) return null;
            return {
                id: row.id,
                robloxNick: row.roblox_nick,
                items: row.items,
                totalCoins: row.total_coins,
                status: row.status,
                operatorTargetNick: row.operator_target_nick || '',
                tradeExpiresAt: row.trade_expires_at ? Number(row.trade_expires_at) : null
            };
        });
        return res.json({ deposit });
    } catch (err) {
        console.error('Ошибка /api/deposits/my:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/deposits', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    try {
        const deposits = await withTx(async (client) => {
            await expireStaleTrades(client);
            const r = await client.query(`SELECT * FROM deposits ORDER BY created_at DESC LIMIT 80`);
            return r.rows.map(row => ({
                id: row.id,
                username: row.username,
                robloxNick: row.roblox_nick,
                items: row.items,
                totalCoins: row.total_coins,
                status: row.status,
                operatorTargetNick: row.operator_target_nick || ''
            }));
        });
        return res.json({ ok: true, deposits });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/assign', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const { depositId, targetNick } = req.body || {};
    const cleanTarget = sanitizeRobloxNick(targetNick);
    if (!depositId || !cleanTarget) return res.status(400).json({ error: 'Укажите ID заявки и корректный ник' });

    try {
        const out = await withTx(async (client) => {
            const r = await client.query(`SELECT * FROM deposits WHERE id = $1 FOR UPDATE`, [String(depositId)]);
            const dep = r.rows[0];
            if (!dep) return { status: 404, error: 'Заявка не найдена' };
            if (dep.status === 'completed') return { status: 400, error: 'Заявка уже завершена' };

            const expiresAt = Date.now() + TRADE_WINDOW_MS;
            await client.query(
                `UPDATE deposits SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3`,
                [cleanTarget, expiresAt, dep.id]
            );
            return { status: 200, playerChatId: await getBotChatId(client, dep.tg_id) };
        });

        if (out.status !== 200) return res.status(out.status).json({ error: out.error });
        if (out.playerChatId) {
            await sendTelegramMessage(out.playerChatId, `У вас есть 5 минут чтобы отправить трейд на аккаунт ${cleanTarget}`);
        }
        return res.json({ ok: true });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits/assign:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/complete', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const depositId = String(req.body?.depositId || '');
    if (!depositId) return res.status(400).json({ error: 'Не передан ID заявки' });

    try {
        const out = await withTx(async (client) => {
            const r = await client.query(`SELECT * FROM deposits WHERE id = $1 FOR UPDATE`, [depositId]);
            const dep = r.rows[0];
            if (!dep) return { status: 404, error: 'Заявка не найдена' };
            if (dep.status === 'completed') return { status: 200, newlyCompleted: false };

            const finalCoins = Math.max(0, Number(dep.total_coins) || 0);
            await client.query(
                `UPDATE deposits SET status = 'completed', completed_at = NOW() WHERE id = $1`,
                [dep.id]
            );

            await client.query(
                `INSERT INTO users (tg_id, username, balance, total_deposited, first_deposit_at, inventory)
                 VALUES ($1, $2, $3, $3, NOW(), '[]'::jsonb)
                 ON CONFLICT (tg_id) DO UPDATE SET
                    balance = users.balance + $3,
                    total_deposited = users.total_deposited + $3,
                    first_deposit_at = COALESCE(users.first_deposit_at, NOW()),
                    updated_at = NOW()`,
                [dep.tg_id, dep.username || '', finalCoins]
            );

            return {
                status: 200,
                newlyCompleted: true,
                finalCoins,
                playerChatId: await getBotChatId(client, dep.tg_id)
            };
        });

        if (out.status !== 200) return res.status(out.status).json({ error: out.error });
        if (out.newlyCompleted && out.playerChatId) {
            await sendTelegramMessage(out.playerChatId, `Пополнение успешно! На ваш баланс начислено ${out.finalCoins} монет.`);
        }
        return res.json({ ok: true });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits/complete:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// СИСТЕМА ВЫВОДОВ И ОЧЕРЕДИ
// =========================================================================
app.get('/api/withdrawals/status', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    try {
        const payload = await withTx(async (client) => {
            await expireStaleTrades(client);
            const userRow = await getOrLockUser(client, identity);
            return buildPlayerState(client, identity, userRow);
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/withdrawals/status:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/withdrawals', createRateLimiter(60000, 5, 'withdraw_create'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const cleanNick = sanitizeRobloxNick(req.body?.robloxNick);
    const rawUids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.slice(0, 20).map(u => String(u || '').trim()).filter(Boolean) : [];
    if (!cleanNick) return res.status(400).json({ error: 'Некорректный ник в Roblox (3–20 символов: A-Za-z0-9_)' });
    if (!rawUids.length) return res.status(400).json({ error: 'Выберите предметы для вывода' });

    try {
        const result = await withTx(async (client) => {
            await expireStaleTrades(client);

            const settingsRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1 FOR SHARE');
            if (!settingsRes.rows[0]?.withdrawals_enabled) {
                return { status: 403, payload: { error: 'Выводы сейчас закрыты администратором' } };
            }

            const userRow = await getOrLockUser(client, identity);
            const canW = await hasQualifyingDeposit(client, identity);
            if (!canW) {
                return { status: 403, payload: { error: `Вывод доступен только после пополнения от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` } };
            }

            const { activeRows, queuedUids } = await getActiveWithdrawalsMap(client);
            const myActiveCount = activeRows.filter(r => r.tg_id === identity.id).length;
            if (myActiveCount >= MAX_ACTIVE_WITHDRAWS_PER_USER) {
                return { status: 429, payload: { error: `Достигнут лимит активных заявок на вывод (${MAX_ACTIVE_WITHDRAWS_PER_USER})` } };
            }

            const seen = new Set();
            const verifiedItems = [];
            for (const uid of rawUids) {
                if (seen.has(uid)) return { status: 400, payload: { error: 'Дублирующиеся предметы' } };
                seen.add(uid);
                if (queuedUids.has(uid)) return { status: 400, payload: { error: 'Один из предметов уже в очереди' } };

                const invEntry = userRow.inventory.find(e => e.uid === uid);
                if (!invEntry) return { status: 400, payload: { error: 'Предмет не найден в инвентаре' } };

                if (!invEntry.withdrawableEligible && !isAdminIdentity(identity)) {
                    return { status: 400, payload: { error: 'Предмет получен до первого пополнения и не подлежит выводу' } };
                }

                const b = BRAINROT_MAP.get(invEntry.brainrotId);
                if (!b || !WITHDRAW_ALLOWED_IDS.has(b.id)) {
                    return { status: 400, payload: { error: 'Этот предмет недоступен для вывода' } };
                }
                verifiedItems.push({ uid: invEntry.uid, brainrotId: b.id, name: b.name, price: b.price });
            }

            const totalPrice = verifiedItems.reduce((s, it) => s + it.price, 0);
            const reqId = crypto.randomBytes(4).toString('hex').toUpperCase();

            await client.query(
                `INSERT INTO withdraw_queue (id, tg_id, username, roblox_nick, items, total_price, status)
                 VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'queued')`,
                [reqId, identity.id, identity.displayName, cleanNick, JSON.stringify(verifiedItems), totalPrice]
            );

            const updatedMap = await getActiveWithdrawalsMap(client);
            const position = updatedMap.activeRows.findIndex(r => r.id === reqId) + 1;
            const summaryTitle = verifiedItems.length === 1
                ? verifiedItems[0].name
                : `${verifiedItems[0].name} и ещё ${verifiedItems.length - 1}`;

            return {
                status: 200,
                verifiedItems,
                payload: {
                    ok: true,
                    request: { id: reqId, position, brainrotName: summaryTitle },
                    queueLength: updatedMap.activeRows.length
                }
            };
        });

        if (result.status === 200) {
            const lines = result.verifiedItems.map(i => `- ${i.name} (${i.price} м.)`).join('\n');
            await sendTelegramMessage(
                ADMIN_CHAT_ID,
                `Новая заявка на вывод #${result.payload.request.id}\n${lines}\nИгрок: @${identity.displayName} (ID: ${identity.id}) | Roblox: ${cleanNick}\nПозиция в очереди: #${result.payload.request.position}`
            );
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/withdrawals:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/withdrawals', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    try {
        const payload = await withTx(async (client) => {
            await expireStaleTrades(client);
            const settingsRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1');
            const { activeRows } = await getActiveWithdrawalsMap(client);
            return {
                ok: true,
                withdrawalsEnabled: Boolean(settingsRes.rows[0]?.withdrawals_enabled),
                queueLength: activeRows.length,
                queue: activeRows.map(r => {
                    const itemsList = Array.isArray(r.items) ? r.items : [];
                    return {
                        id: r.id,
                        position: r.position,
                        username: r.username,
                        robloxNick: r.roblox_nick,
                        brainrotName: itemsList[0]?.name || 'Предмет',
                        brainrotPrice: Number(r.total_price) || 0,
                        items: itemsList,
                        status: r.status,
                        operatorTargetNick: r.operator_target_nick || '',
                        tradeExpiresAt: r.trade_expires_at ? Number(r.trade_expires_at) : null
                    };
                })
            };
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/toggle', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    try {
        const withdrawalsEnabled = await withTx(async (client) => {
            const curRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1 FOR UPDATE');
            const nextVal = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !curRes.rows[0]?.withdrawals_enabled;
            await client.query('UPDATE app_settings SET withdrawals_enabled = $1 WHERE id = 1', [nextVal]);
            return nextVal;
        });
        return res.json({ ok: true, withdrawalsEnabled });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/toggle:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/assign', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const { withdrawId, targetNick } = req.body || {};
    const cleanTarget = sanitizeRobloxNick(targetNick);
    if (!withdrawId || !cleanTarget) return res.status(400).json({ error: 'Укажите ID вывода и корректный ник' });

    try {
        const out = await withTx(async (client) => {
            const r = await client.query(`SELECT * FROM withdraw_queue WHERE id = $1 FOR UPDATE`, [String(withdrawId)]);
            const item = r.rows[0];
            if (!item) return { status: 404, error: 'Заявка не найдена' };
            if (!['queued', 'waiting_trade'].includes(item.status)) {
                return { status: 400, error: 'Заявка уже закрыта' };
            }
            const expiresAt = Date.now() + TRADE_WINDOW_MS;
            await client.query(
                `UPDATE withdraw_queue SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3`,
                [cleanTarget, expiresAt, item.id]
            );
            return { status: 200, playerChatId: await getBotChatId(client, item.tg_id) };
        });

        if (out.status !== 200) return res.status(out.status).json({ error: out.error });
        if (out.playerChatId) {
            await sendTelegramMessage(
                out.playerChatId,
                `Назначен ник на вывод: ${cleanTarget}\nКинь заявку чтобы вывести браинрота в роблокс`
            );
        }
        return res.json({ ok: true });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/assign:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/complete', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const withdrawId = String(req.body?.withdrawId || '');
    if (!withdrawId) return res.status(400).json({ error: 'Не передан ID вывода' });

    try {
        const out = await withTx(async (client) => {
            const r = await client.query(`SELECT * FROM withdraw_queue WHERE id = $1 FOR UPDATE`, [withdrawId]);
            const item = r.rows[0];
            if (!item) return { status: 404, error: 'Заявка не найдена' };
            if (item.status === 'completed') return { status: 200, newlyCompleted: false };

            await client.query(`UPDATE withdraw_queue SET status = 'completed', completed_at = NOW() WHERE id = $1`, [item.id]);

            const uRes = await client.query(`SELECT inventory FROM users WHERE tg_id = $1 FOR UPDATE`, [item.tg_id]);
            if (uRes.rows[0] && Array.isArray(uRes.rows[0].inventory)) {
                const removeUids = new Set((Array.isArray(item.items) ? item.items : []).map(it => String(it.uid)));
                const nextInv = uRes.rows[0].inventory.filter(it => !removeUids.has(String(it.uid)));
                await client.query(`UPDATE users SET inventory = $1::jsonb, updated_at = NOW() WHERE tg_id = $2`, [JSON.stringify(nextInv), item.tg_id]);
            }

            const { activeRows } = await getActiveWithdrawalsMap(client);
            const nextPlayer = activeRows.length > 0 && activeRows[0].status === 'queued' ? activeRows[0] : null;
            const summaryTitle = Array.isArray(item.items) && item.items.length > 0 ? item.items.map(i => i.name).join(', ') : 'предметы';

            return {
                status: 200,
                newlyCompleted: true,
                summaryTitle,
                playerChatId: await getBotChatId(client, item.tg_id),
                nextChatId: nextPlayer ? await getBotChatId(client, nextPlayer.tg_id) : null
            };
        });

        if (out.status !== 200) return res.status(out.status).json({ error: out.error });
        if (out.newlyCompleted) {
            if (out.playerChatId) {
                await sendTelegramMessage(out.playerChatId, `Вывод (${out.summaryTitle}) успешно завершён.`);
            }
            if (out.nextChatId) {
                await sendTelegramMessage(out.nextChatId, `Очередь сдвинулась: вы следующий (#1) на вывод. Ожидайте ник для трейда.`);
            }
        }
        return res.json({ ok: true });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/complete:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/cancel', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) return res.status(403).json({ error: 'Доступ запрещён' });

    const withdrawId = String(req.body?.withdrawId || '');
    if (!withdrawId) return res.status(400).json({ error: 'Не передан ID вывода' });

    try {
        const out = await withTx(async (client) => {
            const r = await client.query(`SELECT * FROM withdraw_queue WHERE id = $1 FOR UPDATE`, [withdrawId]);
            const item = r.rows[0];
            if (!item) return { status: 404, error: 'Заявка не найдена' };
            if (!['queued', 'waiting_trade'].includes(item.status)) {
                return { status: 200, newlyCancelled: false };
            }
            await client.query(`UPDATE withdraw_queue SET status = 'cancelled', cancelled_at = NOW() WHERE id = $1`, [item.id]);
            return { status: 200, newlyCancelled: true, playerChatId: await getBotChatId(client, item.tg_id) };
        });

        if (out.status !== 200) return res.status(out.status).json({ error: out.error });
        if (out.newlyCancelled && out.playerChatId) {
            await sendTelegramMessage(out.playerChatId, `Заявка на вывод отменена оператором. Предметы остаются в вашем инвентаре.`);
        }
        return res.json({ ok: true });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/cancel:', err.message);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// WEBHOOK ДЛЯ TELEGRAM-БОТА (С ФОЛБЭКОМ ОТПРАВКИ)
// =========================================================================
function isValidTelegramWebhookSecret(req) {
    if (!BOT_TOKEN || !WEBHOOK_SECRET) return false;
    const headerToken = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (!headerToken) return false;
    const a = Buffer.from(headerToken, 'utf8');
    const b = Buffer.from(WEBHOOK_SECRET, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.post('/telegram/webhook', async (req, res) => {
    if (!isValidTelegramWebhookSecret(req)) {
        return res.status(401).json({ error: 'Неверный secret token' });
    }
    res.sendStatus(200);
    if (!BOT_TOKEN) return;

    const message = req.body?.message;
    if (!message || message.chat?.type !== 'private' || !message.from?.id) return;

    const tgId = String(message.from.id).trim();
    const chatId = String(message.chat.id).trim();
    const tgUsername = String(message.from.username || '').replace(/^@/, '').trim();
    const displayName = tgUsername ? `@${tgUsername}` : (message.from.first_name || `tg_${tgId}`);
    const isStart = typeof message.text === 'string' && message.text.trim().startsWith('/start');

    try {
        const info = await withTx(async (client) => {
            const existing = await client.query(`SELECT started_at FROM bot_users WHERE tg_id = $1 FOR UPDATE`, [tgId]);
            const isNew = !existing.rows[0]?.started_at;

            await client.query(
                `INSERT INTO bot_users (tg_id, username, chat_id, started_at)
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (tg_id) DO UPDATE SET
                    username = EXCLUDED.username,
                    chat_id = EXCLUDED.chat_id,
                    started_at = COALESCE(bot_users.started_at, EXCLUDED.started_at)`,
                [tgId, tgUsername, chatId, isStart ? new Date().toISOString() : null]
            );

            const cntRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM bot_users WHERE started_at IS NOT NULL`);
            return { isNew, totalUsers: cntRes.rows[0]?.cnt || 0 };
        });

        if (isStart) {
            if (ADMIN_CHAT_ID && tgId !== ADMIN_TG_ID) {
                const note = info.isNew ? 'первый раз зашёл' : 'повторно зашёл';
                await sendTelegramMessage(
                    ADMIN_CHAT_ID,
                    `Зашел ${displayName} (ID: ${tgId})\n${note}\nВсего пользователей: ${info.totalUsers}`
                );
            }
            const replyMarkup = {
                inline_keyboard: [[{ text: 'Открыть BrainAero', web_app: { url: WEBAPP_URL } }]]
            };
            const welcomeText = 'Добро пожаловать в BrainAero! Нажмите кнопку ниже, чтобы запустить приложение';

            let photoSent = false;
            if (BANNER_URL && /^https?:\/\//i.test(BANNER_URL)) {
                try {
                    const photoRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            chat_id: chatId,
                            photo: BANNER_URL,
                            caption: welcomeText,
                            reply_markup: replyMarkup
                        }),
                        signal: AbortSignal.timeout(10000)
                    });
                    const photoData = await photoRes.json();
                    if (photoData?.ok) {
                        photoSent = true;
                    }
                } catch {}
            }

            if (!photoSent) {
                await sendTelegramMessage(chatId, welcomeText, { reply_markup: replyMarkup });
            }
        }
    } catch (e) {
        console.error('Ошибка обработки /telegram/webhook:', e.message);
    }
});

const INDEX_HTML_PATH = path.join(__dirname, 'index.html');
app.get('/', (req, res) => {
    try {
        const rawHtml = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
        const withNonce = rawHtml.replace('<script data-app-script>', `<script nonce="${res.locals.cspNonce}">`);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(withNonce);
    } catch (e) {
        console.error('Ошибка чтения index.html:', e.message);
        return res.status(500).send('Ошибка загрузки приложения');
    }
});

app.use((err, req, res, next) => {
    console.error('Необработанная ошибка:', err.message);
    if (res.headersSent) return next(err);
    return res.status(err.status || 500).json({ error: 'Ошибка обработки запроса' });
});

initDatabase()
    .then(() => {
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Сервер запущен на порту ${PORT}`);
            setupTelegramWebhook();
        });
    })
    .catch((err) => {
        console.error('Критическая ошибка БД:', err.message);
        process.exit(1);
    });
