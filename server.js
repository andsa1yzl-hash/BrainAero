// BrainAero — Hardened Server-Authoritative Backend (Neon PostgreSQL)
// Обязательные ENV на Render:
// BOT_TOKEN, WEBAPP_URL, DATABASE_URL, ADMIN_TG_ID, WEBHOOK_SECRET,
// ASSETS_BASE_URL, EXTRA_ASSETS_BASE_URL, BANNER_URL
// Опциональные ENV на Render:
// ARROW_IMG_URL, BG_IMG_URL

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
const INIT_DATA_MAX_AGE_SEC = 7200;
const INIT_DATA_MAX_SKEW_SEC = 60;
const RTP_FACTOR = 0.94;
const CHANCE_CAP = 75;
const CASE_MIN_DROP_RATIO = 0.48;
const CASE_PROFIT_CHANCE = 0.42;
const FREE_CASE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const FREE_CASE_MIN_REWARD = 100;
const FREE_CASE_MAX_REWARD = 1000;
const FREE_CASE_PREVIEW_REWARDS = [100, 250, 500, 750, 1000];
const REQUIRED_CHANNEL_USERNAME = '@BrainrotAero';
const REQUIRED_NICK_TAG = '@BrainrotAero';

const MAX_INVENTORY_SIZE = 100;
const TRADE_WINDOW_MS = 5 * 60 * 1000;
const MAX_ACTIVE_DEPOSITS_PER_USER = 2;
const MAX_ACTIVE_WITHDRAWS_PER_USER = 3;
const STARTING_BALANCE = 10000;
const DEMO_UPDATE_BONUS = 10000;
const ONLINE_WINDOW_MS = 45000;

if (!DATABASE_URL) {
    console.error('КРИТИЧЕСКАЯ ОШИБКА: DATABASE_URL не задан.');
    process.exit(1);
}
if (!BOT_TOKEN) {
    console.error('КРИТИЧЕСКАЯ ОШИБКА: BOT_TOKEN не задан.');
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
const ARROW_IMG = String(process.env.ARROW_IMG_URL || assetUrl(ASSETS_BASE_URL, 'Strelka.png')).trim();
const BG_IMG = String(process.env.BG_IMG_URL || assetUrl(ASSETS_BASE_URL, 'Phon.png')).trim();

// =========================================================================
// ТРЕКИНГ ОНЛАЙНА ИГРОКОВ
// =========================================================================
const activeUsersMap = new Map();

function markUserOnline(tgId) {
    if (!tgId) return;
    activeUsersMap.set(String(tgId), Date.now());
}

function getOnlineUsersCount() {
    const now = Date.now();
    for (const [id, lastSeen] of activeUsersMap.entries()) {
        if (now - lastSeen > ONLINE_WINDOW_MS) {
            activeUsersMap.delete(id);
        }
    }
    return activeUsersMap.size;
}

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
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 1055, img: DRAGON_IMG },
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
    { id: 'base_case', name: 'Базовый кейс', price: 9, img: assetUrl(ASSETS_BASE_URL, 'cases/Base_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #157a4c)', type: 'paid', poolIds: ['la_grande', 'summer_base', 'taco_base', 'nuclearo', 'pot_of_gold_base', 'tang_tang', 'bunny_base', 'tictac_sahur'] },
    { id: 'autumn_case', name: 'Осенний кейс', price: 49, img: assetUrl(ASSETS_BASE_URL, 'cases/Autumn_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #22b573)', type: 'paid', poolIds: ['ventoliero', 'orcaledon', 'yes_my_examen', 'money_puggy', 'lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro'] },
    { id: 'money_case', name: 'Денежный кейс', price: 99, img: assetUrl(ASSETS_BASE_URL, 'cases/Money_case.png'), barColor: 'linear-gradient(90deg, #157a4c, #c91c32)', type: 'paid', poolIds: ['lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus'] },
    { id: 'king_case', name: 'Королевский кейс', price: 199, img: assetUrl(ASSETS_BASE_URL, 'cases/King_case.png'), barColor: 'linear-gradient(90deg, #ef2b44, #157a4c, #ef2b44)', type: 'paid', poolIds: ['burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini'] },
    { id: 'telegram_case', name: 'ТГК кейс', price: 0, img: assetUrl(ASSETS_BASE_URL, 'cases/Telegram_case.png'), barColor: 'linear-gradient(90deg, #c91c32, #157a4c)', type: 'free_tg', minReward: FREE_CASE_MIN_REWARD, maxReward: FREE_CASE_MAX_REWARD, rewards: FREE_CASE_PREVIEW_REWARDS, poolIds: [] },
    { id: 'user_case', name: 'Юзернейм кейс', price: 0, img: assetUrl(ASSETS_BASE_URL, 'cases/User_case.png'), barColor: 'linear-gradient(90deg, #157a4c, #c91c32)', type: 'free_nick', minReward: FREE_CASE_MIN_REWARD, maxReward: FREE_CASE_MAX_REWARD, rewards: FREE_CASE_PREVIEW_REWARDS, poolIds: [] }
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
// ИНИЦИАЛИЗАЦИЯ И БЕЗОПАСНАЯ МИГРАЦИЯ ТАБЛИЦ POSTGRESQL
// =========================================================================
async function initDatabase() {
    const client = await pgPool.connect();
    try {
        await client.query(`
            CREATE TABLE IF NOT EXISTS users (
                tg_id TEXT PRIMARY KEY,
                username TEXT NOT NULL DEFAULT '',
                balance BIGINT NOT NULL DEFAULT 10000,
                total_deposited BIGINT NOT NULL DEFAULT 0,
                first_deposit_at TIMESTAMPTZ NULL,
                inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
                best_drop JSONB NULL,
                last_tg_case_at BIGINT NULL,
                last_nick_case_at BIGINT NULL,
                demo_bonus_granted BOOLEAN NOT NULL DEFAULT FALSE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT NOT NULL DEFAULT '';
            ALTER TABLE users ADD COLUMN IF NOT EXISTS balance BIGINT NOT NULL DEFAULT 10000;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS total_deposited BIGINT NOT NULL DEFAULT 0;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS first_deposit_at TIMESTAMPTZ NULL;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS inventory JSONB NOT NULL DEFAULT '[]'::jsonb;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS best_drop JSONB NULL;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS last_tg_case_at BIGINT NULL;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS last_nick_case_at BIGINT NULL;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS demo_bonus_granted BOOLEAN NOT NULL DEFAULT FALSE;
            ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

            ALTER TABLE users ALTER COLUMN balance TYPE BIGINT USING COALESCE(balance, 0)::BIGINT;
            ALTER TABLE users ALTER COLUMN total_deposited TYPE BIGINT USING COALESCE(total_deposited, 0)::BIGINT;

            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'users' AND column_name = 'updated_at'
                      AND data_type IN ('bigint', 'integer', 'numeric')
                ) THEN
                    ALTER TABLE users ALTER COLUMN updated_at DROP DEFAULT;
                    ALTER TABLE users ALTER COLUMN updated_at TYPE TIMESTAMPTZ
                        USING CASE WHEN updated_at IS NOT NULL THEN to_timestamp(updated_at / 1000.0) ELSE NOW() END;
                    ALTER TABLE users ALTER COLUMN updated_at SET DEFAULT NOW();
                END IF;
            END $$;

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
                total_coins BIGINT NOT NULL,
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
                total_price BIGINT NOT NULL,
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

            CREATE TABLE IF NOT EXISTS promo_codes (
                code TEXT PRIMARY KEY,
                reward_coins BIGINT NOT NULL,
                max_uses INTEGER NOT NULL,
                used_count INTEGER NOT NULL DEFAULT 0,
                used_by JSONB NOT NULL DEFAULT '[]'::jsonb,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );

            CREATE TABLE IF NOT EXISTS promo_activations (
                code TEXT NOT NULL REFERENCES promo_codes(code) ON DELETE CASCADE,
                tg_id TEXT NOT NULL,
                activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (code, tg_id)
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                id INTEGER PRIMARY KEY,
                withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE
            );
            INSERT INTO app_settings (id, withdrawals_enabled)
            VALUES (1, TRUE)
            ON CONFLICT (id) DO NOTHING;
        `);
        console.log('Схема PostgreSQL инициализирована и проверена.');
    } finally {
        client.release();
    }
}

// =========================================================================
// MIDDLEWARE БЕЗОПАСНОСТИ: CORS, CSP С NONCE, STATIC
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
        `script-src 'self' 'nonce-${nonce}' https://telegram.org; ` +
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
        if (verified) markUserOnline(verified.id);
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

app.use('/api/', createRateLimiter(10000, 50, 'api_general'));
app.use('/telegram/webhook', createRateLimiter(10000, 40, 'tg_webhook'));

const PUBLIC_DIR = path.join(__dirname, 'public');
if (fs.existsSync(PUBLIC_DIR)) {
    app.use(express.static(PUBLIC_DIR, { index: false, dotfiles: 'deny' }));
}

app.get('/api/ping', (req, res) => {
    const verified = resolveVerifiedUser(req);
    if (verified) markUserOnline(verified.id);
    res.json({ ok: true, ts: Date.now() });
});

app.get('/api/public-config', (req, res) => {
    res.json({
        ok: true,
        minDepositForWithdraw: MIN_DEPOSIT_FOR_WITHDRAW,
        rtpFactor: RTP_FACTOR,
        maxUpgradeChance: CHANCE_CAP,
        caseMinDropRatio: CASE_MIN_DROP_RATIO,
        caseProfitChance: CASE_PROFIT_CHANCE,
        freeCaseCooldownMs: FREE_CASE_COOLDOWN_MS,
        freeCaseMinReward: FREE_CASE_MIN_REWARD,
        freeCaseMaxReward: FREE_CASE_MAX_REWARD,
        requiredChannelUsername: REQUIRED_CHANNEL_USERNAME,
        requiredNickTag: REQUIRED_NICK_TAG,
        coinImg: COIN_IMG,
        logoImg: LOGO_IMG,
        arrowImg: ARROW_IMG,
        bgImg: BG_IMG,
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

    markUserOnline(tgId);

    const cleanUsername = String(verifiedUser.username || '').replace(/^@/, '').trim();
    const firstName = String(verifiedUser.first_name || '').trim();
    const lastName = String(verifiedUser.last_name || '').trim();
    const photoUrl = String(verifiedUser.photo_url || '').trim();
    const displayName = cleanUsername || firstName || `tg_${tgId}`;

    return {
        id: tgId,
        username: cleanUsername,
        firstName,
        lastName,
        photoUrl,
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
        `INSERT INTO users (tg_id, username, balance, total_deposited, inventory, demo_bonus_granted)
         VALUES ($1, $2, $3, 0, '[]'::jsonb, TRUE)
         ON CONFLICT (tg_id) DO NOTHING`,
        [identity.id, identity.username || '', STARTING_BALANCE]
    );
    const res = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [identity.id]);
    const row = res.rows[0];
    row.balance = Math.max(0, Number(row.balance) || 0);
    row.total_deposited = Math.max(0, Number(row.total_deposited) || 0);

    // Однократное начисление 10 000 монет существующим игрокам при первом заходе после обновы
    if (!row.demo_bonus_granted) {
        row.balance += DEMO_UPDATE_BONUS;
        row.demo_bonus_granted = true;
        await client.query(
            `UPDATE users SET balance = $1, demo_bonus_granted = TRUE, updated_at = NOW() WHERE tg_id = $2`,
            [row.balance, identity.id]
        );
    }

    if (identity.username && row.username !== identity.username) {
        await client.query('UPDATE users SET username = $1 WHERE tg_id = $2', [identity.username, identity.id]);
        row.username = identity.username;
    }

    row.inventory = Array.isArray(row.inventory) ? row.inventory : [];
    row.best_drop = (row.best_drop && typeof row.best_drop === 'object') ? row.best_drop : null;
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
    if (!brainrot) return currentBest || null;
    if (!currentBest || brainrot.price > (Number(currentBest.price) || 0)) {
        return { id: brainrot.id, name: brainrot.name, price: brainrot.price, img: brainrot.img };
    }
    return currentBest;
}

async function buildPlayerState(client, identity, userRow) {
    const settingsRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1');
    const withdrawalsEnabled = settingsRes.rows[0] ? Boolean(settingsRes.rows[0].withdrawals_enabled) : true;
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
    const lastTgAt = userRow.last_tg_case_at ? Number(userRow.last_tg_case_at) : 0;
    const lastNickAt = userRow.last_nick_case_at ? Number(userRow.last_nick_case_at) : 0;
    const adminFlag = isAdminIdentity(identity);

    return {
        ok: true,
        username: identity.displayName,
        photoUrl: identity.photoUrl || '',
        balance: Math.max(0, Number(userRow.balance) || 0),
        inventory: Array.isArray(userRow.inventory) ? userRow.inventory : [],
        bestDrop: userRow.best_drop || null,
        totalDeposited: Math.max(0, Number(userRow.total_deposited) || 0),
        canWithdrawByDeposit: canWithdraw,
        isAdmin: adminFlag,
        onlineCount: adminFlag ? getOnlineUsersCount() : undefined,
        withdrawalsEnabled,
        queueLength: activeRows.length,
        myRequests,
        nextTgCaseAt: lastTgAt ? lastTgAt + FREE_CASE_COOLDOWN_MS : 0,
        nextNickCaseAt: lastNickAt ? lastNickAt + FREE_CASE_COOLDOWN_MS : 0
    };
}

// =========================================================================
// СЕРВЕРНЫЙ RNG
// =========================================================================
function getValidCasePool(caseObj) {
    const minDropPrice = Math.floor(caseObj.price * CASE_MIN_DROP_RATIO);
    return (caseObj.poolIds || [])
        .map(id => BRAINROT_MAP.get(id))
        .filter(b => b && b.price >= minDropPrice);
}

function pickWeightedFromList(list, casePrice, exponent = 1.45) {
    const weights = list.map(b => {
        const ratio = Math.max(0.25, b.price / Math.max(1, casePrice));
        return Math.max(1, Math.round(100000 / Math.pow(ratio, exponent)));
    });
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    let ticket = crypto.randomInt(0, totalWeight);
    for (let i = 0; i < list.length; i++) {
        if (ticket < weights[i]) return list[i];
        ticket -= weights[i];
    }
    return list[0];
}

function rollCaseDrop(caseObj) {
    const pool = getValidCasePool(caseObj);
    if (!pool.length) return null;

    const profitItems = pool.filter(b => b.price >= caseObj.price);
    const nonProfitItems = pool.filter(b => b.price < caseObj.price);

    if (profitItems.length && nonProfitItems.length) {
        const roll = crypto.randomInt(0, 10000) / 10000;
        if (roll < CASE_PROFIT_CHANCE) {
            return pickWeightedFromList(profitItems, caseObj.price, 4.6);
        }
        return pickWeightedFromList(nonProfitItems, caseObj.price, 1.25);
    }

    return pickWeightedFromList(pool, caseObj.price, 2.8);
}

function computeUpgradeChance(sourcePrice, targetPrice) {
    if (!sourcePrice || !targetPrice || targetPrice <= sourcePrice) return 0;
    const raw = (sourcePrice / targetPrice) * RTP_FACTOR * 100;
    return Math.max(1, Math.min(CHANCE_CAP, Number(raw.toFixed(2))));
}

// =========================================================================
// ПРОВЕРКА УСЛОВИЙ БЕСПЛАТНЫХ КЕЙСОВ
// =========================================================================
async function checkUserChannelSubscription(tgId) {
    if (!BOT_TOKEN) return false;
    try {
        const url = `https://api.telegram.org/bot${BOT_TOKEN}/getChatMember?chat_id=${encodeURIComponent(REQUIRED_CHANNEL_USERNAME)}&user_id=${encodeURIComponent(tgId)}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
        const data = await res.json();
        if (!data?.ok || !data?.result) return false;
        const status = String(data.result.status || '');
        return ['member', 'administrator', 'creator', 'restricted'].includes(status);
    } catch {
        return false;
    }
}

async function checkUserNickSuffix(identity) {
    const needle = REQUIRED_NICK_TAG.toLowerCase();
    const localFull = `${identity.firstName || ''} ${identity.lastName || ''}`.toLowerCase();
    if (localFull.includes(needle)) return true;

    if (!BOT_TOKEN) return false;
    try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChat?chat_id=${encodeURIComponent(identity.id)}`, {
            signal: AbortSignal.timeout(7000)
        });
        const data = await res.json();
        if (!data?.ok || !data?.result) return false;
        const remoteFull = `${data.result.first_name || ''} ${data.result.last_name || ''} ${data.result.bio || ''}`.toLowerCase();
        return remoteFull.includes(needle);
    } catch {
        return false;
    }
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
// API ЭНДПОИНТЫ ИГРЫ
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
        console.error('Ошибка /api/state:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/cases/open', createRateLimiter(5000, 12, 'cases_open'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const caseObj = CASE_MAP.get(String(req.body?.caseId || ''));
    if (!caseObj) {
        return res.status(400).json({ error: 'Кейс недоступен' });
    }

    if (caseObj.type === 'free_tg' || caseObj.type === 'free_nick') {
        try {
            if (caseObj.type === 'free_tg') {
                const isSub = await checkUserChannelSubscription(identity.id);
                if (!isSub) {
                    return res.status(403).json({
                        error: `Подпишитесь на канал ${REQUIRED_CHANNEL_USERNAME}, чтобы открыть этот кейс!`
                    });
                }
            } else {
                const hasTag = await checkUserNickSuffix(identity);
                if (!hasTag) {
                    return res.status(403).json({
                        error: `Добавьте ${REQUIRED_NICK_TAG} в имя своего профиля Telegram, чтобы открыть этот кейс!`
                    });
                }
            }

            const result = await withTx(async (client) => {
                const userRow = await getOrLockUser(client, identity);
                const now = Date.now();
                const lastAt = caseObj.type === 'free_tg'
                    ? (Number(userRow.last_tg_case_at) || 0)
                    : (Number(userRow.last_nick_case_at) || 0);

                if (lastAt && now - lastAt < FREE_CASE_COOLDOWN_MS) {
                    const remMs = FREE_CASE_COOLDOWN_MS - (now - lastAt);
                    const hrs = Math.floor(remMs / 3600000);
                    const mins = Math.ceil((remMs % 3600000) / 60000);
                    return {
                        status: 429,
                        payload: { error: `Кейс уже получен. Следующее открытие через ${hrs} ч. ${mins} мин.` }
                    };
                }

                // Случайный дроп от 100 до 1000 монет включительно
                const rewardCoins = crypto.randomInt(FREE_CASE_MIN_REWARD, FREE_CASE_MAX_REWARD + 1);
                userRow.balance += rewardCoins;

                if (caseObj.type === 'free_tg') {
                    userRow.last_tg_case_at = now;
                    await client.query(
                        `UPDATE users SET balance = $1, last_tg_case_at = $2, updated_at = NOW() WHERE tg_id = $3`,
                        [userRow.balance, now, identity.id]
                    );
                } else {
                    userRow.last_nick_case_at = now;
                    await client.query(
                        `UPDATE users SET balance = $1, last_nick_case_at = $2, updated_at = NOW() WHERE tg_id = $3`,
                        [userRow.balance, now, identity.id]
                    );
                }

                return {
                    status: 200,
                    payload: {
                        ...(await buildPlayerState(client, identity, userRow)),
                        isFreeCoinDrop: true,
                        rewardCoins,
                        drops: [{
                            uid: crypto.randomBytes(6).toString('hex'),
                            brainrotId: `coin_${rewardCoins}`,
                            name: `${rewardCoins}`,
                            price: rewardCoins,
                            img: COIN_IMG,
                            isCoin: true
                        }]
                    }
                };
            });

            return res.status(result.status).json(result.payload);
        } catch (err) {
            console.error('Ошибка бесплатного кейса:', err);
            return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
        }
    }

    const mult = Math.round(Number(req.body?.mult ?? 1));
    if (!caseObj.poolIds.length) {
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

            const bestDropParam = userRow.best_drop ? JSON.stringify(userRow.best_drop) : null;
            await client.query(
                `UPDATE users SET balance = $1, inventory = $2::jsonb, best_drop = $3::jsonb, updated_at = NOW() WHERE tg_id = $4`,
                [userRow.balance, JSON.stringify(userRow.inventory), bestDropParam, identity.id]
            );

            return {
                status: 200,
                payload: { ...(await buildPlayerState(client, identity, userRow)), balanceAfterDebit, drops }
            };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/cases/open:', err);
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

            const bestDropParam = userRow.best_drop ? JSON.stringify(userRow.best_drop) : null;
            await client.query(
                `UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [JSON.stringify(userRow.inventory), bestDropParam, identity.id]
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
        console.error('Ошибка /api/upgrade:', err);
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
        console.error('Ошибка /api/inventory/sell:', err);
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
        console.error('Ошибка /api/inventory/sell-all:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// АКТИВАЦИЯ ПРОМОКОДА ИГРОКОМ
// =========================================================================
app.post('/api/promos/redeem', createRateLimiter(10000, 6, 'promo_redeem'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const cleanCode = String(req.body?.code || '').trim().toUpperCase();
    if (!cleanCode || cleanCode.length > 32 || !/^[A-Z0-9_-]+$/.test(cleanCode)) {
        return res.status(400).json({ error: 'Некорректный формат промокода' });
    }

    try {
        const result = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);

            const promoRes = await client.query('SELECT * FROM promo_codes WHERE code = $1 FOR UPDATE', [cleanCode]);
            const promo = promoRes.rows[0];
            if (!promo) {
                return { status: 404, payload: { error: 'Промокод не найден' } };
            }

            if (Number(promo.used_count) >= Number(promo.max_uses)) {
                return { status: 400, payload: { error: 'Активации по этому промокоду закончились' } };
            }

            const actIns = await client.query(
                `INSERT INTO promo_activations (code, tg_id)
                 VALUES ($1, $2)
                 ON CONFLICT (code, tg_id) DO NOTHING
                 RETURNING code`,
                [cleanCode, String(identity.id)]
            );
            if (!actIns.rowCount) {
                return { status: 400, payload: { error: 'Вы уже активировали этот промокод' } };
            }

            const reward = Math.max(1, Number(promo.reward_coins) || 0);
            userRow.balance += reward;

            await client.query(
                `UPDATE promo_codes SET used_count = used_count + 1 WHERE code = $1`,
                [cleanCode]
            );
            await client.query(
                `UPDATE users SET balance = $1, updated_at = NOW() WHERE tg_id = $2`,
                [userRow.balance, identity.id]
            );

            return {
                status: 200,
                payload: {
                    ...(await buildPlayerState(client, identity, userRow)),
                    rewardCoins: reward,
                    code: cleanCode
                }
            };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка /api/promos/redeem:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// ЗАЯВКИ НА ПОПОЛНЕНИЕ
// =========================================================================
app.post('/api/deposits', createRateLimiter(10000, 4, 'deposits_create'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const { robloxNick, items } = req.body || {};
    const cleanNick = sanitizeRobloxNick(robloxNick);
    if (!cleanNick) return res.status(400).json({ error: 'Некорректный ник в Roblox (3–20 символов: латиница, цифры, _)' });
    if (!Array.isArray(items) || !items.length || items.length > 10) {
        return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
    }

    const mergedById = new Map();
    for (const raw of items) {
        const catalogItem = DEPOSIT_BY_ID.get(String(raw?.id || ''));
        const qty = Math.round(Number(raw?.qty || 0));
        if (!catalogItem || qty < 1 || qty > 10) return res.status(400).json({ error: 'Некорректные позиции пополнения' });
        mergedById.set(catalogItem.id, (mergedById.get(catalogItem.id) || 0) + qty);
    }

    const cleanItems = [];
    let totalCoins = 0;
    let totalQty = 0;
    for (const [id, qty] of mergedById.entries()) {
        const catalogItem = DEPOSIT_BY_ID.get(id);
        totalQty += qty;
        totalCoins += catalogItem.price * qty;
        cleanItems.push({ id: catalogItem.id, name: catalogItem.name, price: catalogItem.price, qty });
    }
    if (totalQty < 1 || totalQty > 10) return res.status(400).json({ error: 'Максимум 10 предметов за заявку' });

    try {
        const created = await withTx(async (client) => {
            await expireStaleTrades(client);
            await getOrLockUser(client, identity);

            const activeCountRes = await client.query(
                `SELECT COUNT(*)::int AS cnt FROM deposits WHERE tg_id = $1 AND status IN ('pending_operator', 'waiting_trade')`,
                [identity.id]
            );
            if (activeCountRes.rows[0].cnt >= MAX_ACTIVE_DEPOSITS_PER_USER) {
                return { status: 400, payload: { error: 'У вас уже есть активная заявка на пополнение' } };
            }

            const depId = `DEP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            const ins = await client.query(
                `INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status)
                 VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending_operator')
                 RETURNING *`,
                [depId, identity.id, identity.displayName, cleanNick, JSON.stringify(cleanItems), totalCoins]
            );
            const row = ins.rows[0];
            return {
                status: 200,
                payload: {
                    ok: true,
                    deposit: {
                        id: row.id,
                        robloxNick: row.roblox_nick,
                        items: row.items,
                        totalCoins: Number(row.total_coins) || 0,
                        status: row.status,
                        operatorTargetNick: '',
                        tradeExpiresAt: null
                    }
                }
            };
        });

        if (created.status === 200 && ADMIN_CHAT_ID) {
            const summary = cleanItems.map(i => `• ${i.name} x${i.qty} (${i.price * i.qty})`).join('\n');
            await sendTelegramMessage(
                ADMIN_CHAT_ID,
                `Новая заявка на пополнение ${created.payload.deposit.id}\nИгрок: @${identity.displayName} (ID: ${identity.id})\nНик в Roblox: ${cleanNick}\nПредметы:\n${summary}\nСумма к начислению: ${totalCoins}`
            );
        }
        return res.status(created.status).json(created.payload);
    } catch (err) {
        console.error('Ошибка POST /api/deposits:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/deposits/my', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const depId = String(req.query.id || '');
    if (!depId) return res.status(400).json({ error: 'Не указан ID заявки' });

    try {
        const result = await withTx(async (client) => {
            await expireStaleTrades(client);
            const q = await client.query(
                `SELECT * FROM deposits WHERE id = $1 AND (tg_id = $2 OR $3 = TRUE)`,
                [depId, identity.id, isAdminIdentity(identity)]
            );
            const r = q.rows[0];
            if (!r) return { status: 404, payload: { error: 'Заявка не найдена' } };
            return {
                status: 200,
                payload: {
                    ok: true,
                    deposit: {
                        id: r.id,
                        robloxNick: r.roblox_nick,
                        items: r.items,
                        totalCoins: Number(r.total_coins) || 0,
                        status: r.status,
                        operatorTargetNick: r.operator_target_nick || '',
                        tradeExpiresAt: r.trade_expires_at ? Number(r.trade_expires_at) : null
                    }
                }
            };
        });
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка GET /api/deposits/my:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// ОЧЕРЕДЬ ВЫВОДА ПРЕДМЕТОВ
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
        console.error('Ошибка /api/withdrawals/status:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/withdrawals', createRateLimiter(10000, 4, 'withdrawals_create'), async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) return res.status(401).json({ error: 'Откройте приложение через Telegram WebApp' });

    const { robloxNick, itemUid, itemUids } = req.body || {};
    const cleanNick = sanitizeRobloxNick(robloxNick);
    if (!cleanNick) return res.status(400).json({ error: 'Некорректный ник в Roblox (3–20 символов: латиница, цифры, _)' });

    const rawUids = Array.isArray(itemUids) ? itemUids : (itemUid ? [itemUid] : []);
    const uniqueUids = Array.from(new Set(rawUids.map(u => String(u || '').trim()).filter(Boolean)));
    if (!uniqueUids.length || uniqueUids.length > 20) {
        return res.status(400).json({ error: 'Выберите от 1 до 20 предметов для вывода' });
    }

    try {
        const result = await withTx(async (client) => {
            await expireStaleTrades(client);
            const settingsRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1');
            if (settingsRes.rows[0] && !settingsRes.rows[0].withdrawals_enabled) {
                return { status: 400, payload: { error: 'Выводы временно закрыты администратором' } };
            }

            const userRow = await getOrLockUser(client, identity);
            const canWithdraw = await hasQualifyingDeposit(client, identity);
            if (!canWithdraw) {
                return {
                    status: 403,
                    payload: { error: `Для вывода необходимо пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW}` }
                };
            }

            const activeWRes = await client.query(
                `SELECT COUNT(*)::int AS cnt FROM withdraw_queue WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')`,
                [identity.id]
            );
            if (activeWRes.rows[0].cnt >= MAX_ACTIVE_WITHDRAWS_PER_USER) {
                return { status: 400, payload: { error: 'Превышен лимит активных заявок на вывод' } };
            }

            const { activeRows, queuedUids } = await getActiveWithdrawalsMap(client);
            const snapshotItems = [];
            let totalPrice = 0;

            for (const uid of uniqueUids) {
                if (queuedUids.has(uid)) {
                    return { status: 400, payload: { error: 'Один из предметов уже находится в очереди на вывод' } };
                }
                const invEntry = userRow.inventory.find(it => it.uid === uid);
                if (!invEntry) {
                    return { status: 404, payload: { error: 'Предмет не найден в инвентаре' } };
                }
                if (!invEntry.withdrawableEligible && !isAdminIdentity(identity)) {
                    return { status: 403, payload: { error: 'Предмет получен до первого пополнения и не может быть выведен.' } };
                }
                const b = BRAINROT_MAP.get(invEntry.brainrotId);
                if (!b || !WITHDRAW_ALLOWED_IDS.has(b.id)) {
                    return { status: 400, payload: { error: 'К выводу доступны только: Garama and Madundung, Burguro and Fryuro, Cerberus, Dragon Cannelloni' } };
                }
                snapshotItems.push({ uid, brainrotId: b.id, name: b.name, price: b.price });
                totalPrice += b.price;
            }

            const reqId = `WDR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
            await client.query(
                `INSERT INTO withdraw_queue (id, tg_id, username, roblox_nick, items, total_price, status)
                 VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'queued')`,
                [reqId, identity.id, identity.displayName, cleanNick, JSON.stringify(snapshotItems), totalPrice]
            );

            const position = activeRows.length + 1;
            const summaryTitle = snapshotItems.length === 1
                ? snapshotItems[0].name
                : `${snapshotItems[0].name} и ещё ${snapshotItems.length - 1}`;

            return {
                status: 200,
                notifyAdmin: { reqId, position, snapshotItems, totalPrice },
                payload: {
                    ok: true,
                    request: {
                        id: reqId,
                        robloxNick: cleanNick,
                        brainrotName: summaryTitle,
                        brainrotPrice: totalPrice,
                        items: snapshotItems,
                        status: 'queued',
                        position
                    }
                }
            };
        });

        if (result.status === 200 && result.notifyAdmin && ADMIN_CHAT_ID) {
            const { reqId, position, snapshotItems, totalPrice } = result.notifyAdmin;
            const itemsListText = snapshotItems.map(s => `• ${s.name} (${s.price})`).join('\n');
            await sendTelegramMessage(
                ADMIN_CHAT_ID,
                `Новая заявка на вывод ${reqId} (Позиция в очереди: #${position})\nИгрок: @${identity.displayName} (ID: ${identity.id})\nПредметы (${snapshotItems.length} шт.):\n${itemsListText}\nОбщая стоимость: ${totalPrice}\nНик в Roblox: ${cleanNick}`
            );
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        console.error('Ошибка POST /api/withdrawals:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// АДМИН-ЭНДПОИНТЫ (ОНЛАЙН, ГЛОБАЛЬНЫЙ БАЛАНС, ПРОМОКОДЫ, ЗАЯВКИ)
// =========================================================================
function requireAdmin(req, res) {
    const identity = resolveVerifiedUser(req);
    if (!identity || !isAdminIdentity(identity)) {
        res.status(403).json({ error: 'Доступ запрещён' });
        return null;
    }
    return identity;
}

app.get('/api/admin/stats', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;
    try {
        const usersCountRes = await pgPool.query('SELECT COUNT(*)::int AS total_users FROM users');
        return res.json({
            ok: true,
            onlineCount: getOnlineUsersCount(),
            totalUsers: usersCountRes.rows[0]?.total_users || 0
        });
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/grant-coins', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const coins = Math.round(Number(req.body?.coins || 0));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    if (coins < 1 || coins > 1000000) return res.status(400).json({ error: 'Некорректная сумма' });

    try {
        const payload = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);
            userRow.balance += coins;
            if (countAsDeposit) {
                userRow.total_deposited += coins;
                if (!userRow.first_deposit_at) userRow.first_deposit_at = new Date();
                userRow.inventory = userRow.inventory.map(it => ({ ...it, withdrawableEligible: true }));
            }
            await client.query(
                `UPDATE users
                 SET balance = $1, total_deposited = $2, first_deposit_at = $3, inventory = $4::jsonb, updated_at = NOW()
                 WHERE tg_id = $5`,
                [userRow.balance, userRow.total_deposited, userRow.first_deposit_at, JSON.stringify(userRow.inventory), identity.id]
            );
            return buildPlayerState(client, identity, userRow);
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/grant-coins:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/global-grant', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const coins = Math.round(Number(req.body?.coins || 0));
    const countAsDeposit = Boolean(req.body?.countAsDeposit);
    if (coins < 1 || coins > 1000000) return res.status(400).json({ error: 'Укажите корректную сумму (1 – 1 000 000)' });

    try {
        const payload = await withTx(async (client) => {
            await getOrLockUser(client, identity);
            let updRes;
            if (countAsDeposit) {
                updRes = await client.query(
                    `UPDATE users
                     SET balance = balance + $1,
                         total_deposited = total_deposited + $1,
                         first_deposit_at = COALESCE(first_deposit_at, NOW()),
                         updated_at = NOW()`,
                    [coins]
                );
            } else {
                updRes = await client.query(
                    `UPDATE users
                     SET balance = balance + $1,
                         updated_at = NOW()`,
                    [coins]
                );
            }
            const userRow = await getOrLockUser(client, identity);
            return {
                ...(await buildPlayerState(client, identity, userRow)),
                affectedUsers: updRes.rowCount || 0
            };
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/global-grant:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/global-reset', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    try {
        const payload = await withTx(async (client) => {
            const updRes = await client.query(`UPDATE users SET balance = 0, updated_at = NOW()`);
            const userRow = await getOrLockUser(client, identity);
            return {
                ...(await buildPlayerState(client, identity, userRow)),
                affectedUsers: updRes.rowCount || 0
            };
        });
        return res.json(payload);
    } catch (err) {
        console.error('Ошибка /api/admin/global-reset:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/promos', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    try {
        const r = await pgPool.query(
            `SELECT code, reward_coins, max_uses, used_count, created_at FROM promo_codes ORDER BY created_at DESC LIMIT 50`
        );
        return res.json({
            ok: true,
            promos: r.rows.map(p => ({
                code: p.code,
                rewardCoins: Number(p.reward_coins) || 0,
                maxUses: Number(p.max_uses) || 0,
                usedCount: Number(p.used_count) || 0
            }))
        });
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/promos/create', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const cleanCode = String(req.body?.code || '').trim().toUpperCase();
    const rewardCoins = Math.round(Number(req.body?.rewardCoins || 0));
    const maxUses = Math.round(Number(req.body?.maxUses || 0));

    if (!cleanCode || cleanCode.length < 2 || cleanCode.length > 32 || !/^[A-Z0-9_-]+$/.test(cleanCode)) {
        return res.status(400).json({ error: 'Название промокода: 2–32 символа (латиница, цифры, _ или -)' });
    }
    if (rewardCoins < 1 || rewardCoins > 1000000) {
        return res.status(400).json({ error: 'Сумма монет должна быть от 1 до 1 000 000' });
    }
    if (maxUses < 1 || maxUses > 100000) {
        return res.status(400).json({ error: 'Количество активаций должно быть от 1 до 100 000' });
    }

    try {
        await pgPool.query(
            `INSERT INTO promo_codes (code, reward_coins, max_uses, used_count, used_by)
             VALUES ($1, $2, $3, 0, '[]'::jsonb)`,
            [cleanCode, rewardCoins, maxUses]
        );
        return res.json({ ok: true });
    } catch (err) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Такой промокод уже существует' });
        }
        console.error('Ошибка /api/admin/promos/create:', err);
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/promos/delete', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const cleanCode = String(req.body?.code || '').trim().toUpperCase();
    if (!cleanCode) return res.status(400).json({ error: 'Не указан промокод' });

    try {
        await pgPool.query('DELETE FROM promo_codes WHERE code = $1', [cleanCode]);
        return res.json({ ok: true });
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/grant-item', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const b = BRAINROT_MAP.get(String(req.body?.brainrotId || ''));
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });

    try {
        const payload = await withTx(async (client) => {
            const userRow = await getOrLockUser(client, identity);
            if (userRow.inventory.length >= MAX_INVENTORY_SIZE) {
                throw new Error('Инвентарь заполнен');
            }
            userRow.inventory.unshift({
                uid: crypto.randomBytes(6).toString('hex'),
                brainrotId: b.id,
                withdrawableEligible: true
            });
            userRow.best_drop = updateBestDropObj(userRow.best_drop, b);
            const bestDropParam = userRow.best_drop ? JSON.stringify(userRow.best_drop) : null;
            await client.query(
                `UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = NOW() WHERE tg_id = $3`,
                [JSON.stringify(userRow.inventory), bestDropParam, identity.id]
            );
            return buildPlayerState(client, identity, userRow);
        });
        return res.json(payload);
    } catch (err) {
        return res.status(400).json({ error: err.message || 'Ошибка выдачи предмета' });
    }
});

app.get('/api/admin/deposits', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    try {
        const deposits = await withTx(async (client) => {
            await expireStaleTrades(client);
            const r = await client.query(`SELECT * FROM deposits ORDER BY created_at DESC LIMIT 60`);
            return r.rows.map(d => ({
                id: d.id,
                tgId: d.tg_id,
                username: d.username,
                robloxNick: d.roblox_nick,
                items: d.items,
                totalCoins: Number(d.total_coins) || 0,
                status: d.status,
                operatorTargetNick: d.operator_target_nick || '',
                tradeExpiresAt: d.trade_expires_at ? Number(d.trade_expires_at) : null
            }));
        });
        return res.json({ ok: true, deposits });
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/assign', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const depositId = String(req.body?.depositId || '');
    const cleanTarget = sanitizeRobloxNick(req.body?.targetNick);
    if (!cleanTarget) return res.status(400).json({ error: 'Некорректный ник в Roblox' });

    try {
        const result = await withTx(async (client) => {
            const q = await client.query('SELECT * FROM deposits WHERE id = $1 FOR UPDATE', [depositId]);
            const dep = q.rows[0];
            if (!dep || dep.status === 'completed') return { status: 404, payload: { error: 'Заявка недоступна' } };

            const expiresAt = Date.now() + TRADE_WINDOW_MS;
            await client.query(
                `UPDATE deposits SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3`,
                [cleanTarget, expiresAt, depositId]
            );
            const chatId = await getBotChatId(client, dep.tg_id);
            return { status: 200, chatId, payload: { ok: true } };
        });

        if (result.status === 200 && result.chatId) {
            await sendTelegramMessage(result.chatId, `По заявке ${depositId} у вас есть 5 минут чтобы отправить трейд на аккаунт ${cleanTarget}`);
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/deposits/complete', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const depositId = String(req.body?.depositId || '');
    try {
        const result = await withTx(async (client) => {
            const qPre = await client.query('SELECT tg_id, username FROM deposits WHERE id = $1', [depositId]);
            const depMeta = qPre.rows[0];
            if (!depMeta) return { status: 404, payload: { error: 'Заявка не найдена' } };

            const userRow = await getOrLockUser(client, { id: depMeta.tg_id, username: depMeta.username });

            const q = await client.query('SELECT * FROM deposits WHERE id = $1 FOR UPDATE', [depositId]);
            const dep = q.rows[0];
            if (!dep) return { status: 404, payload: { error: 'Заявка не найдена' } };
            if (dep.status === 'completed') return { status: 400, payload: { error: 'Уже выполнена' } };

            await client.query(`UPDATE deposits SET status = 'completed', completed_at = NOW() WHERE id = $1`, [depositId]);

            const isFirstDeposit = !userRow.first_deposit_at;
            userRow.balance += Number(dep.total_coins) || 0;
            userRow.total_deposited += Number(dep.total_coins) || 0;
            if (isFirstDeposit) {
                userRow.first_deposit_at = new Date();
                userRow.inventory = userRow.inventory.map(it => ({ ...it, withdrawableEligible: true }));
            }

            await client.query(
                `UPDATE users
                 SET balance = $1, total_deposited = $2, first_deposit_at = $3, inventory = $4::jsonb, updated_at = NOW()
                 WHERE tg_id = $5`,
                [userRow.balance, userRow.total_deposited, userRow.first_deposit_at, JSON.stringify(userRow.inventory), dep.tg_id]
            );

            const chatId = await getBotChatId(client, dep.tg_id);
            return { status: 200, chatId, totalCoins: dep.total_coins, payload: { ok: true } };
        });

        if (result.status === 200 && result.chatId) {
            await sendTelegramMessage(result.chatId, `Пополнение по заявке ${depositId} подтверждено! На ваш баланс начислено +${result.totalCoins}`);
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/admin/withdrawals', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    try {
        const data = await withTx(async (client) => {
            await expireStaleTrades(client);
            const settingsRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1');
            const { activeRows } = await getActiveWithdrawalsMap(client);
            return {
                ok: true,
                withdrawalsEnabled: settingsRes.rows[0] ? Boolean(settingsRes.rows[0].withdrawals_enabled) : true,
                queue: activeRows.map(w => ({
                    id: w.id,
                    position: w.position,
                    tgId: w.tg_id,
                    username: w.username,
                    robloxNick: w.roblox_nick,
                    items: w.items,
                    brainrotName: (w.items?.[0]?.name) || 'Предмет',
                    brainrotPrice: Number(w.total_price) || 0,
                    status: w.status,
                    operatorTargetNick: w.operator_target_nick || '',
                    tradeExpiresAt: w.trade_expires_at ? Number(w.trade_expires_at) : null
                }))
            };
        });
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/toggle', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const enabled = Boolean(req.body?.enabled);
    await pgPool.query('UPDATE app_settings SET withdrawals_enabled = $1 WHERE id = 1', [enabled]);
    return res.json({ ok: true, withdrawalsEnabled: enabled });
});

app.post('/api/admin/withdrawals/assign', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const withdrawId = String(req.body?.withdrawId || '');
    const cleanTarget = sanitizeRobloxNick(req.body?.targetNick);
    if (!cleanTarget) return res.status(400).json({ error: 'Некорректный ник в Roblox' });

    try {
        const result = await withTx(async (client) => {
            const q = await client.query('SELECT * FROM withdraw_queue WHERE id = $1 FOR UPDATE', [withdrawId]);
            const w = q.rows[0];
            if (!w || w.status === 'completed' || w.status === 'cancelled') {
                return { status: 404, payload: { error: 'Заявка недоступна' } };
            }
            const expiresAt = Date.now() + TRADE_WINDOW_MS;
            await client.query(
                `UPDATE withdraw_queue SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3`,
                [cleanTarget, expiresAt, withdrawId]
            );
            const chatId = await getBotChatId(client, w.tg_id);
            return { status: 200, chatId, payload: { ok: true } };
        });

        if (result.status === 200 && result.chatId) {
            await sendTelegramMessage(
                result.chatId,
                `По заявке на вывод ${withdrawId}: Назначен ник на вывод: ${cleanTarget}. Кинь заявку чтобы вывести браинрота в роблокс (у вас есть 5 минут).`
            );
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/complete', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const withdrawId = String(req.body?.withdrawId || '');
    try {
        const result = await withTx(async (client) => {
            const qPre = await client.query('SELECT tg_id, username FROM withdraw_queue WHERE id = $1', [withdrawId]);
            const wMeta = qPre.rows[0];
            if (!wMeta) return { status: 404, payload: { error: 'Заявка недоступна' } };

            const userRow = await getOrLockUser(client, { id: wMeta.tg_id, username: wMeta.username });

            const q = await client.query('SELECT * FROM withdraw_queue WHERE id = $1 FOR UPDATE', [withdrawId]);
            const w = q.rows[0];
            if (!w || w.status === 'completed' || w.status === 'cancelled') {
                return { status: 404, payload: { error: 'Заявка недоступна' } };
            }

            await client.query(`UPDATE withdraw_queue SET status = 'completed', completed_at = NOW() WHERE id = $1`, [withdrawId]);

            const uidsToRemove = new Set((w.items || []).map(it => String(it.uid)));
            userRow.inventory = userRow.inventory.filter(it => !uidsToRemove.has(String(it.uid)));
            await client.query(
                `UPDATE users SET inventory = $1::jsonb, updated_at = NOW() WHERE tg_id = $2`,
                [JSON.stringify(userRow.inventory), w.tg_id]
            );

            const chatId = await getBotChatId(client, w.tg_id);
            return { status: 200, chatId, payload: { ok: true } };
        });

        if (result.status === 200 && result.chatId) {
            await sendTelegramMessage(result.chatId, `Вывод по заявке ${withdrawId} успешно завершён!`);
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/cancel', async (req, res) => {
    const identity = requireAdmin(req, res);
    if (!identity) return;

    const withdrawId = String(req.body?.withdrawId || '');
    try {
        const result = await withTx(async (client) => {
            const q = await client.query('SELECT * FROM withdraw_queue WHERE id = $1 FOR UPDATE', [withdrawId]);
            const w = q.rows[0];
            if (!w || w.status === 'completed' || w.status === 'cancelled') {
                return { status: 404, payload: { error: 'Заявка недоступна' } };
            }
            await client.query(
                `UPDATE withdraw_queue SET status = 'cancelled', cancelled_at = NOW(), cancel_reason = 'Отменено администратором' WHERE id = $1`,
                [withdrawId]
            );
            const chatId = await getBotChatId(client, w.tg_id);
            return { status: 200, chatId, payload: { ok: true } };
        });

        if (result.status === 200 && result.chatId) {
            await sendTelegramMessage(result.chatId, `Заявка на вывод ${withdrawId} отменена администратором. Предметы возвращены в инвентарь.`);
        }
        return res.status(result.status).json(result.payload);
    } catch (err) {
        return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// TELEGRAM WEBHOOK С ПРОВЕРКОЙ SECRET TOKEN
// =========================================================================
app.post('/telegram/webhook', async (req, res) => {
    const incomingSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
    if (!WEBHOOK_SECRET || incomingSecret.length !== WEBHOOK_SECRET.length ||
        !crypto.timingSafeEqual(Buffer.from(incomingSecret), Buffer.from(WEBHOOK_SECRET))) {
        return res.sendStatus(403);
    }

    res.sendStatus(200);
    try {
        const msg = req.body?.message;
        if (!msg || !msg.chat || !msg.from) return;

        const chatId = String(msg.chat.id);
        const tgId = String(msg.from.id);
        const username = String(msg.from.username || msg.from.first_name || `tg_${tgId}`);

        markUserOnline(tgId);

        await pgPool.query(
            `INSERT INTO bot_users (tg_id, username, chat_id, started_at)
             VALUES ($1, $2, $3, NOW())
             ON CONFLICT (tg_id) DO UPDATE SET username = EXCLUDED.username, chat_id = EXCLUDED.chat_id`,
            [tgId, username, chatId]
        );

        const text = String(msg.text || '').trim();
        if (text === '/start' || text.startsWith('/start ')) {
            await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    photo: BANNER_URL,
                    caption: 'Добро пожаловать в BrainAero — демо-режим апгрейдера и кейсов с брейнротами!',
                    reply_markup: {
                        inline_keyboard: [[{ text: 'Запустить BrainAero', web_app: { url: WEBAPP_URL } }]]
                    }
                })
            });
        }
    } catch (e) {
        console.error('Ошибка обработки Telegram webhook:', e.message);
    }
});

// =========================================================================
// ВЫДАЧА HTML С CSP NONCE
// =========================================================================
const INDEX_HTML_PATH = path.join(__dirname, 'index.html');
app.get('/', (req, res) => {
    try {
        let html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
        html = html.replace('<script data-app-script>', `<script nonce="${res.locals.cspNonce}">`);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(html);
    } catch (err) {
        console.error('Ошибка чтения index.html:', err.message);
        return res.status(500).send('Ошибка загрузки приложения');
    }
});

// =========================================================================
// ЗАПУСК СЕРВЕРА
// =========================================================================
initDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`BrainAero сервер запущен на порту ${PORT}`);
            setupTelegramWebhook();
        });
    })
    .catch((err) => {
        console.error('Фатальная ошибка подключения к PostgreSQL:', err.message);
        process.exit(1);
    });
