// Aero Upgrader — Full Server-Authoritative Telegram WebApp & Bot Backend (Neon PostgreSQL)
// Запуск: BOT_TOKEN=ваш_токен_бота WEBAPP_URL=https://ваш-домен.com DATABASE_URL=postgresql://... ADMIN_TG_ID=ваш_id node server.js

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN ? String(process.env.BOT_TOKEN).trim() : '';
const WEBAPP_URL = process.env.WEBAPP_URL ? String(process.env.WEBAPP_URL).trim() : `http://localhost:${PORT}`;
const DATABASE_URL = process.env.DATABASE_URL ? String(process.env.DATABASE_URL).trim() : '';
const ADMIN_USERNAME = 'Saintezz7';
const ADMIN_TG_ID = process.env.ADMIN_TG_ID ? String(process.env.ADMIN_TG_ID).trim() : '';
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID ? String(process.env.ADMIN_CHAT_ID).trim() : '';

const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(DATA_DIR, 'database.json');

const BANNER_URL = 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/bannner.png';
const DRAGON_IMG = 'https://github.com/forerer-afk/brainroterX/blob/main/dragoncannelloni.png?raw=true';

const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const INIT_DATA_MAX_AGE_SEC = 86400; // 24 часа
const INIT_DATA_MAX_SKEW_SEC = 60;   // допуск на рассинхрон часов
const RTP_FACTOR = 0.94;
const CHANCE_CAP = 75;
const MAX_INVENTORY_SIZE = 100;
const TRADE_WINDOW_MS = 5 * 60 * 1000;

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET
    ? String(process.env.WEBHOOK_SECRET).trim()
    : (BOT_TOKEN
        ? crypto.createHmac('sha256', BOT_TOKEN).update('BrainAeroWebhookSecretV2').digest('hex')
        : '');

// =========================================================================
// ПОДКЛЮЧЕНИЕ К NEON POSTGRESQL
// =========================================================================
let pgPool = null;
if (DATABASE_URL) {
    const cleanConnStr = DATABASE_URL.replace(/([?&])channel_binding=[^&]*(&|$)/, (_, p1, p2) => (p2 === '&' ? p1 : ''));
    pgPool = new Pool({
        connectionString: cleanConnStr,
        ssl: { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000
    });
    pgPool.on('error', (err) => {
        console.error('Неожиданная ошибка пула PostgreSQL (Neon):', err);
    });
}

function getDefaultDB() {
    return {
        users: {},
        botUsers: {},
        deposits: [],
        withdrawQueue: [],
        withdrawalsEnabled: true
    };
}

function normalizeDB(raw) {
    const db = raw && typeof raw === 'object' ? raw : getDefaultDB();
    if (!db.users || typeof db.users !== 'object') db.users = {};
    if (!db.botUsers || typeof db.botUsers !== 'object') db.botUsers = {};
    if (!Array.isArray(db.deposits)) db.deposits = [];
    if (!Array.isArray(db.withdrawQueue)) db.withdrawQueue = [];
    if (typeof db.withdrawalsEnabled !== 'boolean') db.withdrawalsEnabled = true;
    return db;
}

async function initDatabase() {
    if (!pgPool) {
        ensureStorageDir();
        console.warn('DATABASE_URL не задан — используется локальный файл database.json');
        return;
    }

    const client = await pgPool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS app_state (
                id INTEGER PRIMARY KEY,
                payload JSONB NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        const initialPayload = getDefaultDB();
        await client.query(
            `INSERT INTO app_state (id, payload, updated_at)
             VALUES (1, $1::jsonb, NOW())
             ON CONFLICT (id) DO NOTHING;`,
            [JSON.stringify(initialPayload)]
        );
        console.log('Neon PostgreSQL успешно подключён и инициализирован');
    } finally {
        client.release();
    }
}

// =========================================================================
// СЕРВЕРНЫЙ КАТАЛОГ БРЕЙНРОТОВ, КЕЙСОВ И ПОПОЛНЕНИЙ
// =========================================================================
const BRAINROTS = [
    { id: 'la_grande', name: 'La Grande Combination', price: 4, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lagrande.webp?raw=true' },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 8, img: 'https://github.com/forerer-afk/brainroterX/blob/main/nuclearo.png?raw=true' },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 12, img: 'https://github.com/forerer-afk/brainroterX/blob/main/tangtang.png?raw=true' },
    { id: 'tictac_sahur', name: 'TicTac Sahur', price: 15, img: 'https://github.com/forerer-afk/brainroterX/blob/main/tictacsahur.png?raw=true' },
    { id: 'ventoliero', name: 'Ventoliero Pavonero', price: 21, img: 'https://github.com/forerer-afk/brainroterX/blob/main/ventolieropavlino.png?raw=true' },
    { id: 'orcaledon', name: 'Orcaledon', price: 25, img: 'https://github.com/forerer-afk/brainroterX/blob/main/orcaledon.png?raw=true' },
    { id: 'money_puggy', name: 'Money Money Puggy', price: 29, img: 'https://github.com/forerer-afk/brainroterX/blob/main/moneymoneypuggy.png?raw=true' },
    { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lavadorito.png?raw=true' },
    { id: 'la_jolly_grande', name: 'La Jolly Grande', price: 41, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lajollygrande.png?raw=true' },
    { id: 'garama', name: 'Garama and Madundung', price: 46, img: 'https://github.com/forerer-afk/brainroterX/blob/main/garama.png?raw=true' },
    { id: 'gold_gold_gold', name: 'Gold Gold Gold', price: 51, img: 'https://github.com/forerer-afk/brainroterX/blob/main/goldgoldgold.png?raw=true' },
    { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58, img: 'https://github.com/forerer-afk/brainroterX/blob/main/bupinbani.png?raw=true' },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 69, img: 'https://github.com/forerer-afk/brainroterX/blob/main/burguru.png?raw=true' },
    { id: 'celestial_pegasus', name: 'Celestial Pegasus', price: 81, img: 'https://github.com/forerer-afk/brainroterX/blob/main/celestialpegasus.png?raw=true' },
    { id: 'capitano_moby', name: 'Capitano Moby', price: 102, img: 'https://github.com/forerer-afk/brainroterX/blob/main/capitano.png?raw=true' },
    { id: 'cerberus', name: 'Cerberus', price: 131, img: 'https://github.com/forerer-afk/brainroterX/blob/main/cerberus.png?raw=true' },
    { id: 'cooki_and_milki', name: 'Cooki and Milki', price: 159, img: 'https://github.com/forerer-afk/brainroterX/blob/main/cookiandmilki.png?raw=true' },
    { id: 'jolly_jolly_sahur', name: 'Jolly Jolly Sahur', price: 201, img: 'https://github.com/forerer-afk/brainroterX/blob/main/jollyjollysahur.png?raw=true' },
    { id: 'los_amigos_orig', name: 'Los Amigos', price: 241, img: 'https://github.com/forerer-afk/brainroterX/blob/main/losamigos.png?raw=true' },
    { id: 'rico_dinero', name: 'Rico Dinero', price: 290, img: 'https://github.com/forerer-afk/brainroterX/blob/main/ricodinero2.png?raw=true' },
    { id: 'steakini_fattini', name: 'Steakini Fattini', price: 340, img: 'https://github.com/forerer-afk/brainroterX/blob/main/stekinifatini.png?raw=true' },
    { id: 'la_casa_boo', name: 'La Casa Boo', price: 410, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lacasaboo2.png?raw=true' },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 640, img: DRAGON_IMG },
    { id: 'rose_base', name: 'Rose Base', price: 2, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/RoseBase.webp?raw=true' },
    { id: 'summer_base', name: 'Summer Base', price: 4, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/SummerBase.webp?raw=true' },
    { id: 'taco_base', name: 'Taco Base', price: 6, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/TacoBase.webp?raw=true' },
    { id: 'pot_of_gold_base', name: 'Pot Of Gold Base', price: 9, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/PotOfGoldBase.webp?raw=true' },
    { id: 'bunny_base', name: 'Bunny Base', price: 13, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/BunnyBase.webp?raw=true' },
    { id: 'yes_my_examen', name: 'Yes my Examen', price: 28, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/YesExamine.webp?raw=true' },
    { id: 'los_amigos_new', name: 'Los Amigos', price: 121, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/LosAmigos.webp?raw=true' },
    { id: 'noo_my_examen', name: 'Noo my Examen', price: 123, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/NooExamen.webp?raw=true' },
    { id: 'quackini_snakini', name: 'Quackini Snakini', price: 291, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/QuackiniSnakini.webp?raw=true' },
    { id: 'la_breakfast', name: 'La Breakfast Combinasion', price: 921, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/LaBreakfast.webp?raw=true' }
];

const BRAINROT_MAP = new Map(BRAINROTS.map(b => [b.id, b]));

const CASES_DATA = [
    {
        id: 'base_case',
        name: 'Базовый кейс',
        price: 9,
        locked: false,
        poolIds: ['la_grande', 'summer_base', 'taco_base', 'nuclearo', 'pot_of_gold_base', 'tang_tang', 'bunny_base', 'tictac_sahur']
    },
    {
        id: 'autumn_case',
        name: 'Осенний кейс',
        price: 49,
        locked: false,
        poolIds: ['ventoliero', 'orcaledon', 'yes_my_examen', 'money_puggy', 'lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro']
    },
    {
        id: 'money_case',
        name: 'Денежный кейс',
        price: 99,
        locked: false,
        poolIds: ['lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus']
    },
    {
        id: 'king_case',
        name: 'Королевский кейс',
        price: 199,
        locked: false,
        poolIds: ['burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini']
    },
    {
        id: 'newyear_case',
        name: 'Новогодний кейс',
        price: 499,
        locked: false,
        poolIds: ['jolly_jolly_sahur', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'dragon_cannelloni', 'la_breakfast']
    },
    {
        id: 'winter_case',
        name: 'Зимний кейс',
        price: 1999,
        locked: false,
        poolIds: ['dragon_cannelloni', 'la_breakfast']
    },
    { id: 'telegram_case', name: 'ТГК кейс', price: 1, locked: true, poolIds: [] },
    { id: 'user_case', name: 'Юзернейм кейс', price: 2, locked: true, poolIds: [] }
];

const CASE_MAP = new Map(CASES_DATA.map(c => [c.id, c]));

const DEPOSIT_CATALOG = [
    { id: 'dep_garama', name: 'Garama and Madundung', price: 51 },
    { id: 'dep_cerberus', name: 'Cerberus', price: 121 },
    { id: 'dep_capitano', name: 'Capitano Moby', price: 110 },
    { id: 'dep_dragon', name: 'Dragon Cannelloni', price: 950 }
];
const DEPOSIT_BY_ID = new Map(DEPOSIT_CATALOG.map(d => [d.id, d]));
const DEPOSIT_BY_NAME = new Map(DEPOSIT_CATALOG.map(d => [d.name.toLowerCase(), d]));

const WITHDRAW_ALLOWED_IDS = new Set([
    'garama',
    'burguro',
    'cerberus',
    'dragon_cannelloni'
]);

const WITHDRAW_ALLOWED_NAMES = new Set([
    'Garama and Madundung',
    'Burguro and Fryuro',
    'Cerberus',
    'Dragon Cannelloni'
]);

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));

// =========================================================================
// ЗАГОЛОВКИ БЕЗОПАСНОСТИ, CSP И КОРРЕКТНЫЙ CORS ДЛЯ TELEGRAM WEBVIEW
// =========================================================================
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline' https://telegram.org; " +
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
        "font-src 'self' https://fonts.gstatic.com; " +
        "img-src 'self' data: https://github.com https://raw.githubusercontent.com; " +
        "connect-src 'self' https://brainaero.onrender.com https://*.onrender.com; " +
        "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org;"
    );

    const origin = req.headers.origin;
    if (origin) {
        res.header('Access-Control-Allow-Origin', origin);
        res.header('Vary', 'Origin');
    } else {
        res.header('Access-Control-Allow-Origin', '*');
    }
    res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, x-telegram-init-data');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

const BLOCKED_STATIC_PATHS = new Set([
    '/database.json',
    '/server.js',
    '/package.json',
    '/package-lock.json',
    '/.env',
    '/.gitignore'
]);

app.use((req, res, next) => {
    let cleanPath = '/';
    try {
        cleanPath = decodeURIComponent(String(req.path || '/')).toLowerCase();
    } catch {
        return res.status(400).json({ error: 'Некорректный путь запроса' });
    }
    if (
        BLOCKED_STATIC_PATHS.has(cleanPath) ||
        cleanPath.startsWith('/data/') ||
        cleanPath === '/data' ||
        cleanPath.endsWith('.json') ||
        cleanPath.endsWith('.js') ||
        /(^|\/)\./.test(cleanPath)
    ) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }
    return next();
});

// Rate limiter в памяти
const rateBuckets = new Map();
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
    }
}, 60000).unref();

function createRateLimiter(windowMs, maxRequests) {
    return (req, res, next) => {
        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        const verified = resolveVerifiedUser(req);
        const actorKey = verified ? verified.identityKey : `ip:${ip}`;
        const key = `${req.path}:${ip}:${actorKey}`;
        const now = Date.now();
        const entry = rateBuckets.get(key);

        if (!entry || now > entry.resetAt) {
            rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
            return next();
        }
        if (entry.count >= maxRequests) {
            return res.status(429).json({ error: 'Слишком много запросов. Повторите позже.' });
        }
        entry.count += 1;
        return next();
    };
}

app.use('/api/', createRateLimiter(10000, 60));
app.use('/telegram/webhook', createRateLimiter(10000, 45));

app.use(express.static(__dirname, {
    index: false,
    dotfiles: 'deny'
}));

// Быстрый эндпоинт для пробуждения Render и проверки соединения
app.get('/api/ping', (req, res) => {
    res.json({ ok: true, ts: Date.now(), dbConnected: Boolean(pgPool) });
});

// =========================================================================
// ТРАНЗАКЦИОННАЯ ОБЁРТКА ДЛЯ NEON POSTGRESQL (И ЛОКАЛЬНОГО FALLBACK)
// =========================================================================
let localMutex = Promise.resolve();

function ensureStorageDir() {
    const dir = path.dirname(DB_FILE);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
}

function loadLocalDB() {
    try {
        if (fs.existsSync(DB_FILE)) {
            return normalizeDB(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
        }
    } catch (e) {
        console.error('Ошибка чтения database.json:', e);
    }
    return getDefaultDB();
}

function saveLocalDB(db) {
    ensureStorageDir();
    const serialized = JSON.stringify(db, null, 2);
    const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, serialized, 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
}

async function withDbTransaction(fn) {
    if (!pgPool) {
        const run = localMutex.then(async () => {
            const db = loadLocalDB();
            const before = JSON.stringify(db);
            const result = await fn(db);
            const after = JSON.stringify(db);
            if (before !== after) {
                saveLocalDB(db);
            }
            return result;
        });
        localMutex = run.catch(() => {});
        return run;
    }

    const client = await pgPool.connect();
    try {
        await client.query('BEGIN');
        const res = await client.query('SELECT payload FROM app_state WHERE id = 1 FOR UPDATE');
        const rawPayload = res.rows[0] ? res.rows[0].payload : getDefaultDB();
        const db = normalizeDB(rawPayload);
        const before = JSON.stringify(db);

        const result = await fn(db);

        const after = JSON.stringify(db);
        if (before !== after) {
            await client.query(
                'UPDATE app_state SET payload = $1::jsonb, updated_at = NOW() WHERE id = 1',
                [after]
            );
        }
        await client.query('COMMIT');
        return result;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

// =========================================================================
// КРИПТОГРАФИЧЕСКАЯ ПРОВЕРКА TELEGRAM WEBAPP INITDATA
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

        const secretKey = crypto
            .createHmac('sha256', 'WebAppData')
            .update(BOT_TOKEN)
            .digest();

        const calculatedHash = crypto
            .createHmac('sha256', secretKey)
            .update(dataCheckString)
            .digest('hex');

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
        identityKey: `id:${tgId}`,
        displayName
    };
}

function isAdminIdentity(identity) {
    if (!identity) return false;
    if (ADMIN_TG_ID) {
        return String(identity.id || '') === ADMIN_TG_ID;
    }
    return Boolean(identity.username) && String(identity.username).toLowerCase() === ADMIN_USERNAME.toLowerCase();
}

function sanitizeRobloxNick(nick) {
    const clean = String(nick || '').trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(clean)) {
        return null;
    }
    return clean;
}

// =========================================================================
// УТИЛИТЫ ОЧЕРЕДИ ВЫВОДА И ПРОВЕРКИ ДЕПОЗИТОВ
// =========================================================================
function pruneExpiredTrades(db) {
    const now = Date.now();
    for (const w of (db.withdrawQueue || [])) {
        if (w && w.status === 'waiting_trade' && w.tradeExpiresAt && now > Number(w.tradeExpiresAt)) {
            w.status = 'cancelled';
            w.cancelledAt = new Date().toISOString();
            w.cancelReason = 'Истекло 5-минутное окно отправки трейда';
        }
    }
    for (const d of (db.deposits || [])) {
        if (d && d.status === 'waiting_trade' && d.tradeExpiresAt && now > Number(d.tradeExpiresAt)) {
            d.status = 'expired';
        }
    }
}

function getActiveWithdrawQueue(db) {
    return (db.withdrawQueue || []).filter(w => w && (w.status === 'queued' || w.status === 'waiting_trade'));
}

function getActiveQueuedUidsSet(db) {
    const set = new Set();
    getActiveWithdrawQueue(db).forEach(w => {
        if (w.uid) set.add(String(w.uid));
        if (Array.isArray(w.items)) {
            w.items.forEach(sub => {
                if (sub.uid) set.add(String(sub.uid));
            });
        }
    });
    return set;
}

function getUserCompletedDepositsTotal(db, identityKey, tgId = '', username = '') {
    const idKeys = new Set([String(identityKey || '').toLowerCase()]);
    if (tgId) idKeys.add(`id:${String(tgId).trim()}`);

    const userRecord = db.users && db.users[identityKey];
    const storedTotal = userRecord && typeof userRecord.totalDeposited === 'number' ? userRecord.totalDeposited : 0;

    const completedFromHistory = (db.deposits || [])
        .filter(d => {
            if (!d || d.status !== 'completed') return false;
            const dKey = String(d.identityKey || '').toLowerCase();
            const dId = d.tgId ? `id:${String(d.tgId).trim()}` : '';
            if ((dKey && idKeys.has(dKey)) || (dId && idKeys.has(dId))) return true;
            if (!d.identityKey && !d.tgId && username && d.username) {
                return String(d.username).replace(/^@/, '').toLowerCase() === String(username).replace(/^@/, '').toLowerCase();
            }
            return false;
        })
        .reduce((sum, d) => sum + Math.max(0, Number(d.totalCoins) || 0), 0);

    return Math.max(storedTotal, completedFromHistory);
}

function hasQualifyingDeposit(db, identity) {
    if (!identity) return false;
    if (isAdminIdentity(identity)) return true;

    const idKeys = new Set([String(identity.identityKey || '').toLowerCase()]);
    if (identity.id) idKeys.add(`id:${String(identity.id).trim()}`);

    const completedList = (db.deposits || []).filter(d => {
        if (!d || d.status !== 'completed') return false;
        const dKey = String(d.identityKey || '').toLowerCase();
        const dId = d.tgId ? `id:${String(d.tgId).trim()}` : '';
        if ((dKey && idKeys.has(dKey)) || (dId && idKeys.has(dId))) return true;
        if (!d.identityKey && !d.tgId && identity.username && d.username) {
            return String(d.username).replace(/^@/, '').toLowerCase() === String(identity.username).replace(/^@/, '').toLowerCase();
        }
        return false;
    });

    const hasSingle41 = completedList.some(d => (Number(d.totalCoins) || 0) >= MIN_DEPOSIT_FOR_WITHDRAW);
    const totalDeposited = getUserCompletedDepositsTotal(db, identity.identityKey, identity.id, identity.username);

    return hasSingle41 || totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW;
}

function ensureUserRecord(db, identity) {
    const key = identity.identityKey;
    if (!db.users[key]) {
        const starterIds = ['la_grande', 'nuclearo', 'tang_tang', 'taco_base'];
        const starterInv = starterIds
            .map(id => BRAINROT_MAP.get(id))
            .filter(Boolean)
            .map(b => ({
                uid: crypto.randomBytes(6).toString('hex'),
                brainrotId: b.id
            }));
        const bestInitial = starterInv
            .map(it => BRAINROT_MAP.get(it.brainrotId))
            .filter(Boolean)
            .sort((a, b) => b.price - a.price)[0] || null;

        db.users[key] = {
            username: identity.username || '',
            tgId: identity.id || '',
            balance: 1000,
            totalDeposited: 0,
            inventory: starterInv,
            bestDrop: bestInitial ? { id: bestInitial.id, name: bestInitial.name, price: bestInitial.price, img: bestInitial.img } : null,
            updatedAt: new Date().toISOString()
        };
    } else {
        if (identity.username) db.users[key].username = identity.username;
        if (identity.id) db.users[key].tgId = identity.id;
        if (!Array.isArray(db.users[key].inventory)) db.users[key].inventory = [];
        if (typeof db.users[key].balance !== 'number' || !Number.isFinite(db.users[key].balance)) db.users[key].balance = 0;
    }
    return db.users[key];
}

function updateUserBestDrop(userRec, brainrot) {
    if (!userRec || !brainrot) return;
    if (!userRec.bestDrop || brainrot.price > (Number(userRec.bestDrop.price) || 0)) {
        userRec.bestDrop = {
            id: brainrot.id,
            name: brainrot.name,
            price: brainrot.price,
            img: brainrot.img
        };
    }
}

function getPlayerWithdrawRequests(db, identity) {
    const activeQueue = getActiveWithdrawQueue(db);
    return (db.withdrawQueue || [])
        .filter(w => {
            const sameKey = w.identityKey && w.identityKey === identity.identityKey;
            const sameId = identity.id && w.tgId && String(w.tgId) === identity.id;
            const sameLegacyUser = !w.identityKey && !w.tgId && identity.username && w.username &&
                String(w.username).replace(/^@/, '').toLowerCase() === identity.username.toLowerCase();
            return sameKey || sameId || sameLegacyUser;
        })
        .slice(-20)
        .map(w => {
            const posIdx = activeQueue.findIndex(a => a.id === w.id);
            return {
                ...w,
                position: posIdx !== -1 ? posIdx + 1 : null
            };
        });
}

function buildPublicState(db, identity, userRec) {
    const totalDeposited = getUserCompletedDepositsTotal(db, identity.identityKey, identity.id, identity.username);
    const activeQueue = getActiveWithdrawQueue(db);
    return {
        ok: true,
        username: identity.displayName,
        balance: Math.max(0, Math.round(Number(userRec.balance) || 0)),
        inventory: Array.isArray(userRec.inventory) ? userRec.inventory : [],
        bestDrop: userRec.bestDrop || null,
        totalDeposited,
        canWithdrawByDeposit: hasQualifyingDeposit(db, identity),
        isAdmin: isAdminIdentity(identity),
        withdrawalsEnabled: Boolean(db.withdrawalsEnabled),
        queueLength: activeQueue.length,
        myRequests: getPlayerWithdrawRequests(db, identity)
    };
}

// =========================================================================
// СЕРВЕРНЫЙ RNG ДЛЯ КЕЙСОВ И АПГРЕЙДЕРА (CRYPTO.RANDOMINT)
// =========================================================================
function getValidCasePool(caseObj) {
    return (caseObj.poolIds || [])
        .map(id => BRAINROT_MAP.get(id))
        .filter(b => b && b.price >= Math.floor(caseObj.price * 0.35));
}

function rollCaseDrop(caseObj) {
    const pool = getValidCasePool(caseObj);
    if (pool.length === 0) return null;

    const weights = pool.map(b => {
        const ratio = Math.max(0.15, b.price / Math.max(1, caseObj.price));
        return Math.max(1, Math.round(10000 / Math.pow(ratio, 1.38)));
    });
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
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
// TELEGRAM BOT HELPERS
// =========================================================================
async function setupTelegramWebhook() {
    if (!BOT_TOKEN) {
        console.warn('BOT_TOKEN не задан — бот не сможет отправлять сообщения и принимать /start');
        return;
    }

    const baseUrl = String(WEBAPP_URL || '').replace(/\/+$/, '');
    if (!baseUrl.startsWith('https://')) {
        console.warn(`WEBAPP_URL (${baseUrl}) должен начинаться с https:// для работы Telegram Webhook.`);
        return;
    }

    const webhookUrl = `${baseUrl}/telegram/webhook`;
    try {
        const payload = {
            url: webhookUrl,
            allowed_updates: ['message']
        };
        if (WEBHOOK_SECRET) {
            payload.secret_token = WEBHOOK_SECRET;
        }
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data && data.ok) {
            console.log(`Telegram Webhook установлен: ${webhookUrl}`);
        } else {
            console.error('Ошибка установки Webhook:', data);
        }
    } catch (err) {
        console.error('Сбой запроса setWebhook:', err);
    }
}

async function sendTelegramMessage(chatId, text, extra = {}) {
    if (!BOT_TOKEN || !chatId) return;
    try {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text,
                ...extra
            })
        });
    } catch (e) {
        console.error('Ошибка sendMessage:', e);
    }
}

function findAdminChatId(db) {
    if (ADMIN_CHAT_ID) return ADMIN_CHAT_ID;
    for (const key of Object.keys(db.botUsers)) {
        const u = db.botUsers[key];
        if (!u || !u.chatId) continue;
        if (ADMIN_TG_ID && String(u.tgId || '') === ADMIN_TG_ID) return u.chatId;
        if (!ADMIN_TG_ID && u.username && u.username.toLowerCase() === ADMIN_USERNAME.toLowerCase()) {
            return u.chatId;
        }
    }
    return null;
}

function findPlayerChatId(db, target) {
    if (!target) return null;
    const raw = typeof target === 'string'
        ? target.replace(/^@/, '').toLowerCase()
        : String(target.identityKey || target.tgId || target.username || '').replace(/^@/, '').toLowerCase();

    if (db.botUsers[raw] && db.botUsers[raw].chatId) {
        return db.botUsers[raw].chatId;
    }
    const cleanId = raw.startsWith('id:') ? raw.slice(3) : raw;
    for (const key of Object.keys(db.botUsers)) {
        const u = db.botUsers[key];
        if (!u || !u.chatId) continue;
        if (
            (u.tgId && String(u.tgId) === cleanId) ||
            (u.username && u.username.toLowerCase() === raw)
        ) {
            return u.chatId;
        }
    }
    return null;
}

// =========================================================================
// СОСТОЯНИЕ ИГРОКА (SERVER-AUTHORITATIVE)
// =========================================================================
app.get('/api/state', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    try {
        const payload = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            const userRec = ensureUserRecord(db, identity);
            return buildPublicState(db, identity, userRec);
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/state:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// СЕРВЕРНОЕ ОТКРЫТИЕ КЕЙСОВ
// =========================================================================
app.post('/api/cases/open', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    const body = req.body || {};
    const caseObj = CASE_MAP.get(String(body.caseId || ''));
    const mult = Math.round(Number(body.mult ?? body.count ?? 1));

    if (!caseObj || caseObj.locked || !Array.isArray(caseObj.poolIds) || caseObj.poolIds.length === 0) {
        return res.status(400).json({ error: 'Этот кейс недоступен для открытия' });
    }
    if (![1, 2, 3, 5, 10].includes(mult)) {
        return res.status(400).json({ error: 'Некорректное количество кейсов (допустимо: 1, 2, 3, 5, 10)' });
    }

    try {
        const result = await withDbTransaction((db) => {
            const userRec = ensureUserRecord(db, identity);

            const totalCost = caseObj.price * mult;
            if (userRec.balance < totalCost) {
                return { status: 400, payload: { error: `Недостаточно монет (нужно ${totalCost})` } };
            }
            if (userRec.inventory.length + mult > MAX_INVENTORY_SIZE) {
                return { status: 400, payload: { error: `В инвентаре недостаточно места (максимум ${MAX_INVENTORY_SIZE})` } };
            }

            userRec.balance -= totalCost;
            const balanceAfterDebit = userRec.balance;
            const drops = [];

            for (let i = 0; i < mult; i++) {
                const drop = rollCaseDrop(caseObj);
                if (!drop) {
                    return { status: 500, payload: { error: 'Ошибка генерации дропа' } };
                }
                const entry = {
                    uid: crypto.randomBytes(6).toString('hex'),
                    brainrotId: drop.id
                };
                userRec.inventory.unshift(entry);
                updateUserBestDrop(userRec, drop);
                drops.push({
                    uid: entry.uid,
                    id: drop.id,
                    brainrotId: drop.id,
                    name: drop.name,
                    price: drop.price,
                    img: drop.img
                });
            }

            userRec.updatedAt = new Date().toISOString();

            return {
                status: 200,
                payload: {
                    ...buildPublicState(db, identity, userRec),
                    balanceAfterDebit,
                    drops,
                    wonItems: drops
                }
            };
        });

        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/cases/open:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// СЕРВЕРНЫЙ АПГРЕЙДЕР (/api/upgrade и /api/upgrade/spin)
// =========================================================================
async function handleUpgradeRequest(req, res) {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    const { sourceUid, targetBrainrotId } = req.body || {};
    if (!sourceUid || !targetBrainrotId) {
        return res.status(400).json({ error: 'Выберите исходный и целевой предмет' });
    }

    try {
        const result = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            const userRec = ensureUserRecord(db, identity);

            const queuedUids = getActiveQueuedUidsSet(db);
            if (queuedUids.has(String(sourceUid))) {
                return { status: 400, payload: { error: 'Этот предмет находится в очереди на вывод' } };
            }

            const invIdx = userRec.inventory.findIndex(it => it.uid === String(sourceUid));
            if (invIdx === -1) {
                return { status: 404, payload: { error: 'Исходный предмет не найден в инвентаре' } };
            }

            const sourceBrainrot = BRAINROT_MAP.get(userRec.inventory[invIdx].brainrotId);
            const targetBrainrot = BRAINROT_MAP.get(String(targetBrainrotId));

            if (!sourceBrainrot || !targetBrainrot) {
                return { status: 400, payload: { error: 'Некорректные параметры предметов' } };
            }
            if (targetBrainrot.price <= sourceBrainrot.price) {
                return { status: 400, payload: { error: 'Целевой предмет должен быть дороже исходного' } };
            }

            const chance = computeUpgradeChance(sourceBrainrot.price, targetBrainrot.price);
            if (chance <= 0) {
                return { status: 400, payload: { error: 'Некорректный шанс апгрейда' } };
            }

            const roll = crypto.randomInt(0, 1000000) / 10000;
            const win = roll < chance;
            const winLimit = (chance / 100) * 360;

            const stopDeg = win
                ? (2 + (crypto.randomInt(0, 10000) / 10000) * Math.max(1, winLimit - 4))
                : (winLimit + 2 + (crypto.randomInt(0, 10000) / 10000) * Math.max(1, 360 - winLimit - 4));

            let newEntry = null;
            if (win) {
                newEntry = {
                    uid: crypto.randomBytes(6).toString('hex'),
                    brainrotId: targetBrainrot.id
                };
                userRec.inventory[invIdx] = newEntry;
                updateUserBestDrop(userRec, targetBrainrot);
            } else {
                userRec.inventory.splice(invIdx, 1);
            }

            userRec.updatedAt = new Date().toISOString();

            return {
                status: 200,
                payload: {
                    ...buildPublicState(db, identity, userRec),
                    win,
                    isWin: win,
                    chance,
                    stopDeg: Number(stopDeg.toFixed(2)),
                    sourceBrainrot,
                    targetBrainrot,
                    newEntry
                }
            };
        });

        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/upgrade:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
}

app.post('/api/upgrade', handleUpgradeRequest);
app.post('/api/upgrade/spin', handleUpgradeRequest);

// =========================================================================
// СЕРВЕРНАЯ ПРОДАЖА ПРЕДМЕТОВ ИЗ ИНВЕНТАРЯ
// =========================================================================
app.post('/api/inventory/sell', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    const { uid } = req.body || {};
    if (!uid) {
        return res.status(400).json({ error: 'Не передан ID предмета' });
    }

    try {
        const result = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            const userRec = ensureUserRecord(db, identity);

            const queuedUids = getActiveQueuedUidsSet(db);
            if (queuedUids.has(String(uid))) {
                return { status: 400, payload: { error: 'Нельзя продать предмет, стоящий в очереди на вывод' } };
            }

            const idx = userRec.inventory.findIndex(it => it.uid === String(uid));
            if (idx === -1) {
                return { status: 404, payload: { error: 'Предмет не найден в инвентаре' } };
            }

            const b = BRAINROT_MAP.get(userRec.inventory[idx].brainrotId);
            const gained = b ? b.price : 0;

            userRec.inventory.splice(idx, 1);
            userRec.balance += gained;
            userRec.updatedAt = new Date().toISOString();

            return {
                status: 200,
                payload: {
                    ...buildPublicState(db, identity, userRec),
                    gained,
                    soldGain: gained,
                    soldName: b ? b.name : 'Предмет'
                }
            };
        });

        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/inventory/sell:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/inventory/sell-all', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    try {
        const result = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            const userRec = ensureUserRecord(db, identity);
            const queuedUids = getActiveQueuedUidsSet(db);

            let gained = 0;
            let soldCount = 0;
            const kept = [];

            for (const item of userRec.inventory) {
                if (queuedUids.has(String(item.uid))) {
                    kept.push(item);
                    continue;
                }
                const b = BRAINROT_MAP.get(item.brainrotId);
                gained += b ? b.price : 0;
                soldCount += 1;
            }

            if (soldCount === 0) {
                return { status: 400, payload: { error: 'Нет доступных для продажи предметов' } };
            }

            userRec.inventory = kept;
            userRec.balance += gained;
            userRec.updatedAt = new Date().toISOString();

            return {
                status: 200,
                payload: {
                    ...buildPublicState(db, identity, userRec),
                    gained,
                    soldGain: gained,
                    soldCount
                }
            };
        });

        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/inventory/sell-all:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// ЗАЩИЩЁННЫЕ АДМИН-ДЕЙСТВИЯ (ПО ПРОВЕРЕННОМУ TELEGRAM ID)
// =========================================================================
async function handleAdminGrantCoins(req, res) {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }

    const body = req.body || {};
    const amount = Math.round(Number(body.coins ?? body.amount ?? 0));
    const countAsDeposit = Boolean(body.countAsDeposit);

    if (amount <= 0 || amount > 1000000) {
        return res.status(400).json({ error: 'Некорректная сумма начисления' });
    }

    try {
        const payload = await withDbTransaction((db) => {
            const userRec = ensureUserRecord(db, identity);
            userRec.balance += amount;
            if (countAsDeposit) {
                userRec.totalDeposited = Math.max(0, Number(userRec.totalDeposited) || 0) + amount;
            }
            userRec.updatedAt = new Date().toISOString();
            return buildPublicState(db, identity, userRec);
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/grant-coins:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
}

async function handleAdminGrantItem(req, res) {
    const identity = resolveVerifiedUser(req);
    if (!isAdminIdentity(identity)) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }

    const brainrotId = String((req.body && req.body.brainrotId) || '');
    const b = BRAINROT_MAP.get(brainrotId);
    if (!b) {
        return res.status(400).json({ error: 'Брейнрот не найден' });
    }

    try {
        const result = await withDbTransaction((db) => {
            const userRec = ensureUserRecord(db, identity);
            if (userRec.inventory.length >= MAX_INVENTORY_SIZE) {
                return { status: 400, payload: { error: 'Инвентарь переполнен' } };
            }
            userRec.inventory.unshift({
                uid: crypto.randomBytes(6).toString('hex'),
                brainrotId: b.id
            });
            updateUserBestDrop(userRec, b);
            userRec.updatedAt = new Date().toISOString();
            return { status: 200, payload: buildPublicState(db, identity, userRec) };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/admin/grant-item:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
}

app.post('/api/admin/grant-coins', handleAdminGrantCoins);
app.post('/api/admin/give-coins', handleAdminGrantCoins);
app.post('/api/admin/grant-item', handleAdminGrantItem);
app.post('/api/admin/give-item', handleAdminGrantItem);

// =========================================================================
// СИСТЕМА ПОПОЛНЕНИЙ (СУММА РАССЧИТЫВАЕТСЯ ПО КАТАЛОГУ НА СЕРВЕРЕ)
// =========================================================================
function calculateServerDepositItems(rawItems) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 10) {
        return null;
    }
    const safeItems = [];
    let totalCoins = 0;
    let totalQty = 0;

    for (const raw of rawItems) {
        if (!raw || typeof raw !== 'object') return null;
        const qty = Math.round(Number(raw.qty) || 0);
        if (qty < 1 || qty > 10) return null;
        totalQty += qty;
        if (totalQty > 10) return null;

        const catalogItem =
            (raw.id && DEPOSIT_BY_ID.get(String(raw.id))) ||
            (raw.name && DEPOSIT_BY_NAME.get(String(raw.name).trim().toLowerCase())) ||
            null;

        if (!catalogItem) return null;

        safeItems.push({
            id: catalogItem.id,
            name: catalogItem.name,
            unitPrice: catalogItem.price,
            qty
        });
        totalCoins += catalogItem.price * qty;
    }

    if (totalCoins <= 0 || totalCoins > 1000000) return null;
    return { safeItems, totalCoins };
}

app.post('/api/deposits', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    const { robloxNick, items } = req.body || {};
    const cleanNick = sanitizeRobloxNick(robloxNick);
    if (!cleanNick) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox (3–20 символов: латиница, цифры, _)' });
    }

    const computed = calculateServerDepositItems(items);
    if (!computed) {
        return res.status(400).json({ error: 'Выберите корректные предметы из каталога пополнения (1–10 шт.)' });
    }

    try {
        const out = await withDbTransaction((db) => {
            ensureUserRecord(db, identity);

            const deposit = {
                id: crypto.randomBytes(4).toString('hex').toUpperCase(),
                identityKey: identity.identityKey,
                tgId: identity.id,
                username: identity.displayName,
                robloxNick: cleanNick,
                items: computed.safeItems,
                totalCoins: computed.totalCoins,
                status: 'pending_operator',
                operatorTargetNick: '',
                tradeExpiresAt: null,
                createdAt: new Date().toISOString()
            };

            db.deposits.unshift(deposit);
            if (db.deposits.length > 200) db.deposits = db.deposits.slice(0, 200);

            return { deposit, adminChatId: findAdminChatId(db) };
        });

        if (out.adminChatId) {
            const lines = computed.safeItems.map(i => `*x${i.qty} ${i.name} (${i.unitPrice * i.qty})`).join('\n');
            const msg =
                `Новая заявка на пополнение #${out.deposit.id}\n` +
                `${lines}\n` +
                `Итого монет: ${computed.totalCoins}\n` +
                `Ник: ${cleanNick}\n` +
                `Напишите юзернейм на который игрок должен отправить трейд`;
            await sendTelegramMessage(out.adminChatId, msg);
        }

        return res.json({ ok: true, deposit: out.deposit });
    } catch (err) {
        console.error('Ошибка /api/deposits:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/deposits/my', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Требуется действующий Telegram initData' });
    }

    const id = String(req.query.id || '').trim();
    if (!id) return res.json({ deposit: null });

    try {
        const deposit = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            return db.deposits.find(d => d.id === id && d.identityKey === identity.identityKey) || null;
        });

        res.json({ deposit });
    } catch (err) {
        console.error('Ошибка /api/deposits/my:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/deposits', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }
        const deposits = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            return db.deposits || [];
        });
        res.json({ ok: true, deposits });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/assign', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const { depositId, targetNick } = req.body || {};
        const cleanTarget = sanitizeRobloxNick(targetNick);
        if (!depositId || !cleanTarget) {
            return res.status(400).json({ error: 'Укажите ID заявки и корректный ник аккаунта для трейда' });
        }

        const out = await withDbTransaction((db) => {
            const dep = db.deposits.find(d => d.id === String(depositId));
            if (!dep) return { status: 404, error: 'Заявка не найдена' };
            if (dep.status === 'completed') return { status: 400, error: 'Заявка уже завершена' };

            dep.operatorTargetNick = cleanTarget;
            dep.status = 'waiting_trade';
            dep.tradeExpiresAt = Date.now() + TRADE_WINDOW_MS;
            return { status: 200, dep, playerChatId: findPlayerChatId(db, dep) };
        });

        if (out.status !== 200) {
            return res.status(out.status).json({ error: out.error });
        }

        if (out.playerChatId) {
            await sendTelegramMessage(
                out.playerChatId,
                `У вас есть 5 минут чтобы отправить трейд на аккаунт ${cleanTarget}`
            );
        }

        res.json({ ok: true, deposit: out.dep });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits/assign:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/complete', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const { depositId, verifiedCoins } = req.body || {};
        if (!depositId) {
            return res.status(400).json({ error: 'Не передан ID заявки' });
        }

        const out = await withDbTransaction((db) => {
            const dep = db.deposits.find(d => d.id === String(depositId));
            if (!dep) return { status: 404, error: 'Заявка не найдена' };

            let newlyCompleted = false;
            let finalCoins = dep.totalCoins;

            if (dep.status !== 'completed') {
                const serverCatalogSum = Array.isArray(dep.items)
                    ? dep.items.reduce((acc, it) => {
                        const cat = (it.id && DEPOSIT_BY_ID.get(it.id)) || (it.name && DEPOSIT_BY_NAME.get(String(it.name).toLowerCase()));
                        const unit = cat ? cat.price : Math.max(0, Number(it.unitPrice) || 0);
                        return acc + unit * Math.max(1, Number(it.qty) || 1);
                    }, 0)
                    : 0;

                const baseCoins = serverCatalogSum > 0 ? serverCatalogSum : Math.max(0, Math.round(Number(dep.totalCoins) || 0));
                const overrideCoins = verifiedCoins !== undefined && verifiedCoins !== null && verifiedCoins !== ''
                    ? Math.round(Number(verifiedCoins))
                    : null;
                finalCoins = (overrideCoins !== null && Number.isFinite(overrideCoins) && overrideCoins > 0 && overrideCoins <= 1000000)
                    ? overrideCoins
                    : baseCoins;

                dep.totalCoins = finalCoins;
                dep.status = 'completed';
                dep.completedAt = new Date().toISOString();

                const userKey = String(dep.identityKey || (dep.tgId ? `id:${dep.tgId}` : '') || '').toLowerCase();
                if (userKey) {
                    if (!db.users[userKey]) {
                        db.users[userKey] = {
                            username: dep.username || '',
                            tgId: dep.tgId || '',
                            balance: 1000,
                            totalDeposited: 0,
                            inventory: [],
                            updatedAt: new Date().toISOString()
                        };
                    }
                    db.users[userKey].balance = Math.max(0, Math.round(Number(db.users[userKey].balance) || 0)) + finalCoins;
                    db.users[userKey].totalDeposited = Math.max(0, Math.round(Number(db.users[userKey].totalDeposited) || 0)) + finalCoins;
                    db.users[userKey].updatedAt = new Date().toISOString();
                }

                newlyCompleted = true;
            }

            return {
                status: 200,
                dep,
                newlyCompleted,
                finalCoins,
                playerChatId: findPlayerChatId(db, dep)
            };
        });

        if (out.status !== 200) {
            return res.status(out.status).json({ error: out.error });
        }

        if (out.newlyCompleted && out.playerChatId) {
            await sendTelegramMessage(
                out.playerChatId,
                `Пополнение успешно! На ваш баланс начислено ${out.finalCoins} монет.`
            );
        }

        res.json({ ok: true, deposit: out.dep });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits/complete:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// СИСТЕМА ВЫВОДОВ И ОЧЕРЕДИ
// =========================================================================
function extractWithdrawItemUids(body) {
    if (Array.isArray(body.itemUids) && body.itemUids.length > 0) {
        return body.itemUids.slice(0, 20).map(u => String(u || '').trim()).filter(Boolean);
    }
    if (Array.isArray(body.items) && body.items.length > 0) {
        return body.items.slice(0, 20).map(it => String(it?.uid || '').trim()).filter(Boolean);
    }
    if (body.uid) {
        return [String(body.uid).trim()];
    }
    return [];
}

app.get('/api/withdrawals/status', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    try {
        const payload = await withDbTransaction((db) => {
            pruneExpiredTrades(db);
            const activeQueue = getActiveWithdrawQueue(db);

            return {
                ok: true,
                withdrawalsEnabled: Boolean(db.withdrawalsEnabled),
                canWithdrawByDeposit: hasQualifyingDeposit(db, identity),
                totalDeposited: getUserCompletedDepositsTotal(db, identity.identityKey, identity.id, identity.username),
                minDepositRequired: MIN_DEPOSIT_FOR_WITHDRAW,
                queueLength: activeQueue.length,
                myRequests: getPlayerWithdrawRequests(db, identity)
            };
        });
        res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/withdrawals/status:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/withdrawals', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });
    }

    const { robloxNick } = req.body || {};
    const cleanNick = sanitizeRobloxNick(robloxNick);
    const itemUids = extractWithdrawItemUids(req.body || {});

    if (!cleanNick) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox (3–20 символов: латиница, цифры, _)' });
    }
    if (itemUids.length === 0) {
        return res.status(400).json({ error: 'Выберите хотя бы один предмет для вывода' });
    }

    try {
        const result = await withDbTransaction((db) => {
            pruneExpiredTrades(db);

            if (!db.withdrawalsEnabled) {
                return { status: 403, payload: { error: 'Выводы сейчас закрыты администратором' } };
            }
            if (!hasQualifyingDeposit(db, identity)) {
                return {
                    status: 403,
                    payload: { error: `Вывод доступен только после пополнения баланса от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` }
                };
            }

            const userRec = ensureUserRecord(db, identity);
            const activeUids = getActiveQueuedUidsSet(db);
            const seenInReq = new Set();
            const verifiedItems = [];

            for (const uid of itemUids) {
                if (!uid || seenInReq.has(uid)) {
                    return { status: 400, payload: { error: 'Обнаружены дублирующиеся или некорректные предметы' } };
                }
                seenInReq.add(uid);

                if (activeUids.has(uid)) {
                    return { status: 400, payload: { error: 'Один из предметов уже находится в очереди на вывод' } };
                }

                const invEntry = userRec.inventory.find(entry => entry.uid === uid);
                if (!invEntry) {
                    return { status: 400, payload: { error: 'Предмет не найден в вашем инвентаре' } };
                }

                const brainrot = BRAINROT_MAP.get(invEntry.brainrotId);
                if (!brainrot || (!WITHDRAW_ALLOWED_IDS.has(brainrot.id) && !WITHDRAW_ALLOWED_NAMES.has(brainrot.name))) {
                    return {
                        status: 400,
                        payload: { error: 'Вывод доступен только для: Garama and Madundung, Burguro and Fryuro, Cerberus, Dragon Cannelloni' }
                    };
                }

                verifiedItems.push({
                    uid: invEntry.uid,
                    brainrotId: brainrot.id,
                    name: brainrot.name,
                    price: brainrot.price,
                    img: brainrot.img
                });
            }

            const totalPrice = verifiedItems.reduce((sum, it) => sum + it.price, 0);
            const summaryTitle = verifiedItems.length === 1
                ? verifiedItems[0].name
                : `${verifiedItems[0].name} и ещё ${verifiedItems.length - 1}`;

            const request = {
                id: crypto.randomBytes(4).toString('hex').toUpperCase(),
                identityKey: identity.identityKey,
                tgId: identity.id,
                username: identity.displayName,
                robloxNick: cleanNick,
                uid: verifiedItems[0].uid,
                brainrotId: verifiedItems[0].brainrotId,
                brainrotName: summaryTitle,
                brainrotPrice: totalPrice,
                brainrotImg: verifiedItems[0].img,
                items: verifiedItems,
                status: 'queued',
                operatorTargetNick: '',
                tradeExpiresAt: null,
                createdAt: new Date().toISOString()
            };

            db.withdrawQueue.push(request);
            if (db.withdrawQueue.length > 300) {
                db.withdrawQueue = db.withdrawQueue.slice(-300);
            }

            const activeQueue = getActiveWithdrawQueue(db);
            const position = activeQueue.findIndex(w => w.id === request.id) + 1;

            return {
                status: 200,
                adminChatId: findAdminChatId(db),
                verifiedItems,
                payload: {
                    ok: true,
                    request: { ...request, position },
                    queueLength: activeQueue.length
                }
            };
        });

        if (result.status === 200 && result.adminChatId) {
            const itemsLines = result.verifiedItems.map(i => `- ${i.name} (${i.price} м.)`).join('\n');
            const msg =
                `Новая заявка на вывод #${result.payload.request.id}\n` +
                `Предметы (${result.verifiedItems.length}):\n${itemsLines}\n` +
                `Игрок: @${identity.displayName} (ID: ${identity.id}) | Roblox: ${cleanNick}\n` +
                `Позиция в очереди: #${result.payload.request.position}`;
            await sendTelegramMessage(result.adminChatId, msg);
        }

        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/withdrawals:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/withdrawals', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const payload = await withDbTransaction((db) => {
            pruneExpiredTrades(db);

            const activeQueue = getActiveWithdrawQueue(db).map((item, index) => ({
                ...item,
                items: Array.isArray(item.items) && item.items.length > 0 ? item.items : [{
                    uid: item.uid,
                    brainrotId: item.brainrotId,
                    name: item.brainrotName,
                    price: item.brainrotPrice,
                    img: item.brainrotImg
                }],
                position: index + 1
            }));
            const history = (db.withdrawQueue || [])
                .filter(w => w.status === 'completed' || w.status === 'cancelled')
                .slice(-30)
                .reverse();

            return {
                ok: true,
                withdrawalsEnabled: Boolean(db.withdrawalsEnabled),
                queueLength: activeQueue.length,
                queue: activeQueue,
                history
            };
        });

        res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/toggle', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const withdrawalsEnabled = await withDbTransaction((db) => {
            const { enabled } = req.body || {};
            db.withdrawalsEnabled = typeof enabled === 'boolean' ? enabled : !db.withdrawalsEnabled;
            return db.withdrawalsEnabled;
        });

        res.json({
            ok: true,
            withdrawalsEnabled
        });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/toggle:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/assign', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const { withdrawId, targetNick } = req.body || {};
        const cleanTarget = sanitizeRobloxNick(targetNick);
        if (!withdrawId || !cleanTarget) {
            return res.status(400).json({ error: 'Укажите ID вывода и корректный ник аккаунта для трейда' });
        }

        const out = await withDbTransaction((db) => {
            const item = (db.withdrawQueue || []).find(w => w.id === String(withdrawId));
            if (!item) return { status: 404, error: 'Заявка на вывод не найдена' };
            if (item.status !== 'queued' && item.status !== 'waiting_trade') {
                return { status: 400, error: 'Заявка уже закрыта или отменена' };
            }

            item.operatorTargetNick = cleanTarget;
            item.status = 'waiting_trade';
            item.tradeExpiresAt = Date.now() + TRADE_WINDOW_MS;

            return { status: 200, item, playerChatId: findPlayerChatId(db, item) };
        });

        if (out.status !== 200) {
            return res.status(out.status).json({ error: out.error });
        }

        if (out.playerChatId) {
            await sendTelegramMessage(
                out.playerChatId,
                `Назначен ник на вывод: ${cleanTarget}\nКинь заявку чтобы вывести браинрота в роблокс`
            );
        }

        res.json({ ok: true, item: out.item });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/assign:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/complete', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const { withdrawId } = req.body || {};
        if (!withdrawId) {
            return res.status(400).json({ error: 'Не передан ID вывода' });
        }

        const out = await withDbTransaction((db) => {
            const item = (db.withdrawQueue || []).find(w => w.id === String(withdrawId));
            if (!item) return { status: 404, error: 'Заявка на вывод не найдена' };

            let newlyCompleted = false;
            if (item.status !== 'completed') {
                item.status = 'completed';
                item.completedAt = new Date().toISOString();

                const itemsToRemove = Array.isArray(item.items) && item.items.length > 0
                    ? item.items
                    : [{ uid: item.uid, brainrotId: item.brainrotId, name: item.brainrotName }];

                const userKey = String(item.identityKey || (item.tgId ? `id:${item.tgId}` : '') || '').toLowerCase();
                if (userKey && db.users[userKey] && Array.isArray(db.users[userKey].inventory)) {
                    for (const rem of itemsToRemove) {
                        if (rem.uid) {
                            const idx = db.users[userKey].inventory.findIndex(it => it.uid === rem.uid);
                            if (idx !== -1) {
                                db.users[userKey].inventory.splice(idx, 1);
                            }
                        }
                    }
                    db.users[userKey].updatedAt = new Date().toISOString();
                }

                newlyCompleted = true;
            }

            const remainingQueue = getActiveWithdrawQueue(db);
            const nextPlayer = remainingQueue.length > 0 && remainingQueue[0].status === 'queued' ? remainingQueue[0] : null;

            return {
                status: 200,
                item,
                newlyCompleted,
                playerChatId: findPlayerChatId(db, item),
                nextPlayer,
                nextChatId: nextPlayer ? findPlayerChatId(db, nextPlayer) : null
            };
        });

        if (out.status !== 200) {
            return res.status(out.status).json({ error: out.error });
        }

        if (out.newlyCompleted) {
            if (out.playerChatId) {
                await sendTelegramMessage(
                    out.playerChatId,
                    `Вывод (${out.item.brainrotName}) успешно завершён.`
                );
            }
            if (out.nextChatId && out.nextPlayer) {
                await sendTelegramMessage(
                    out.nextChatId,
                    `Очередь сдвинулась: вы следующий (#1) на вывод (${out.nextPlayer.brainrotName}). Ожидайте ник для трейда.`
                );
            }
        }

        res.json({ ok: true, item: out.item });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/complete:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/cancel', async (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }

        const { withdrawId, reason } = req.body || {};
        if (!withdrawId) {
            return res.status(400).json({ error: 'Не передан ID вывода' });
        }

        const out = await withDbTransaction((db) => {
            const item = (db.withdrawQueue || []).find(w => w.id === String(withdrawId));
            if (!item) return { status: 404, error: 'Заявка на вывод не найдена' };

            let newlyCancelled = false;
            if (item.status === 'queued' || item.status === 'waiting_trade') {
                item.status = 'cancelled';
                item.cancelledAt = new Date().toISOString();
                newlyCancelled = true;
            }

            return {
                status: 200,
                item,
                newlyCancelled,
                playerChatId: findPlayerChatId(db, item)
            };
        });

        if (out.status !== 200) {
            return res.status(out.status).json({ error: out.error });
        }

        if (out.newlyCancelled && out.playerChatId) {
            const safeReason = String(reason || '').replace(/[\r\n]+/g, ' ').slice(0, 120);
            const note = safeReason ? ` Причина: ${safeReason}` : ' Время ожидания истекло или заявка отменена оператором.';
            await sendTelegramMessage(
                out.playerChatId,
                `Заявка на вывод (${out.item.brainrotName}) отменена.${note} Предметы остаются в вашем инвентаре.`
            );
        }

        res.json({ ok: true, item: out.item });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/cancel:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// WEBHOOK ДЛЯ TELEGRAM-БОТА (ОБЯЗАТЕЛЬНАЯ ПРОВЕРКА SECRET_TOKEN)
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
        return res.status(401).json({ error: 'Неверный secret token webhook' });
    }

    res.sendStatus(200);
    if (!BOT_TOKEN) return;

    const update = req.body;
    const message = update && update.message;
    if (!message || !message.chat || message.chat.type !== 'private') return;

    const chatId = message.chat.id;
    const text = typeof message.text === 'string' ? message.text : '';
    const from = message.from || {};
    if (!from.id) return;

    const tgId = String(from.id).trim();
    const tgUsername = String(from.username || '').replace(/^@/, '').trim();
    const displayName = tgUsername ? `@${tgUsername}` : (from.first_name || `tg_${tgId}`);
    const botKey = `id:${tgId}`;

    try {
        const startInfo = await withDbTransaction((db) => {
            let isNew = false;

            if (!db.botUsers[botKey]) {
                db.botUsers[botKey] = { identityKey: botKey, username: tgUsername, tgId, chatId };
            } else {
                db.botUsers[botKey].chatId = chatId;
                db.botUsers[botKey].tgId = tgId;
                if (tgUsername) db.botUsers[botKey].username = tgUsername;
            }

            const isStart = text.trim().startsWith('/start');
            if (isStart) {
                if (!db.botUsers[botKey].startedAt) {
                    isNew = true;
                }
                db.botUsers[botKey].startedAt = db.botUsers[botKey].startedAt || new Date().toISOString();
            }

            const totalUsers = Object.keys(db.botUsers).filter(k => db.botUsers[k].startedAt).length;
            return {
                isStart,
                isNew,
                totalUsers,
                adminChatId: findAdminChatId(db)
            };
        });

        if (startInfo.isStart) {
            const isSelfAdmin = ADMIN_TG_ID
                ? tgId === ADMIN_TG_ID
                : (tgUsername && tgUsername.toLowerCase() === ADMIN_USERNAME.toLowerCase());

            if (startInfo.adminChatId && !isSelfAdmin) {
                const note = startInfo.isNew ? 'первый раз зашёл' : 'повторно зашёл';
                await sendTelegramMessage(
                    startInfo.adminChatId,
                    `зашел ${displayName} (ID: ${tgId})\n${note}\nчеловек всего: ${startInfo.totalUsers}`
                );
            }

            const appLaunchUrl = String(WEBAPP_URL || '').replace(/\/+$/, '');
            await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    photo: BANNER_URL,
                    caption: 'Добро пожаловать в BrainAero! Нажмите кнопку ниже, чтобы запустить бота',
                    reply_markup: {
                        inline_keyboard: [[
                            {
                                text: 'Открыть BrainAero',
                                web_app: { url: appLaunchUrl }
                            }
                        ]]
                    }
                })
            });
        }
    } catch (e) {
        console.error('Ошибка обработки /telegram/webhook:', e);
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Глобальный обработчик ошибок Express (исключает обрыв соединения без JSON)
app.use((err, req, res, next) => {
    console.error('Необработанная ошибка Express:', err);
    if (res.headersSent) return next(err);
    res.status(err.status || 500).json({ error: 'Ошибка обработки запроса на сервере' });
});

initDatabase()
    .then(() => {
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Aero Upgrader server запущен на порту ${PORT}`);
            console.log(`Хранилище БД: ${pgPool ? 'Neon PostgreSQL (DATABASE_URL)' : DB_FILE}`);
            console.log(`Администратор панели: @${ADMIN_USERNAME}${ADMIN_TG_ID ? ` (ID: ${ADMIN_TG_ID})` : ''}`);
            setupTelegramWebhook();
        });
    })
    .catch((err) => {
        console.error('Критическая ошибка инициализации БД Neon:', err);
        process.exit(1);
    });
