try { require('dotenv').config(); } catch (e) {}

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

let Pool = null;
try { Pool = require('pg').Pool; } catch (e) {}

const app = express();
const PORT = Number(process.env.PORT) || 10000;
const BOT_TOKEN = (process.env.BOT_TOKEN || '').trim();
const DATABASE_URL = (process.env.DATABASE_URL || '').trim();
const WEBAPP_URL = (process.env.WEBAPP_URL || 'https://brainaero.onrender.com').trim();
const ADMIN_USERNAMES = new Set(['saintezz7', 'brainaerosupport', 'vortyn1']);
const ADMIN_TG_IDS = new Set([
    Number(process.env.ADMIN_TG_ID || 7765188916),
    ...(process.env.ADMIN_TG_IDS || '')
        .split(',')
        .map(s => Number(s.trim()))
        .filter(Boolean)
].filter(Boolean));
const BONUS_CHANNEL = '@BrainrotAero';
const BONUS_COOLDOWN_MS = 20 * 60 * 60 * 1000;
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const MINES_GRID_SIZE = 25;
const MINES_MIN_BET = 5;
const MINES_RTP = 0.94;
const ONLINE_WINDOW_MS = 60 * 1000;
const ARENA_ACTIVE_MS = 15 * 1000;
const ARENA_MSG_TTL_MS = 7 * 1000;
const ARENA_CHAT_LIMIT = 40;
const WEBHOOK_SECRET = (process.env.WEBHOOK_SECRET || (BOT_TOKEN ? crypto.createHash('sha256').update(BOT_TOKEN).digest('hex').slice(0, 32) : '')).trim();

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    const origin = req.headers.origin;
    if (origin && (origin === WEBAPP_URL || origin.endsWith('.onrender.com') || origin.includes('telegram.org'))) {
        res.setHeader('Access-Control-Allow-Origin', origin);
    }
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-telegram-init-data');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
});

const BRAINROTS = [
    { id: 'rose_base', name: 'Rose Base', price: 2 },
    { id: 'la_grande', name: 'La Grande Combination', price: 4 },
    { id: 'summer_base', name: 'Summer Base', price: 4 },
    { id: 'taco_base', name: 'Taco Base', price: 6 },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 8 },
    { id: 'pot_of_gold_base', name: 'Pot Of Gold Base', price: 9 },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 12 },
    { id: 'bunny_base', name: 'Bunny Base', price: 13 },
    { id: 'tictac_sahur', name: 'TicTac Sahur', price: 15 },
    { id: 'ventoliero', name: 'Ventoliero Pavonero', price: 21 },
    { id: 'orcaledon', name: 'Orcaledon', price: 25 },
    { id: 'yes_my_examen', name: 'Yes my Examen', price: 28 },
    { id: 'money_puggy', name: 'Money Money Puggy', price: 29 },
    { id: 'money_bros', name: 'Money Bros', price: 33 },
    { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34 },
    { id: 'la_secret_combinasion', name: 'La Secret Combinasion', price: 39 },
    { id: 'la_jolly_grande', name: 'La Jolly Grande', price: 41 },
    { id: 'garama', name: 'Garama and Madundung', price: 46 },
    { id: 'gold_gold_gold', name: 'Gold Gold Gold', price: 51 },
    { id: 'santa_sleigh', name: 'Santa Sleigh', price: 51 },
    { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58 },
    { id: 'jolly_sahur', name: 'Jolly Sahur', price: 67 },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 69 },
    { id: 'los_tacoritas', name: 'Los Tacoritas', price: 69 },
    { id: 'celestial_pegasus', name: 'Celestial Pegasus', price: 81 },
    { id: 'capitano_moby', name: 'Capitano Moby', price: 102 },
    { id: 'los_amigos_new', name: 'Los Amigos', price: 121 },
    { id: 'spooky_and_pumpky', name: 'Spooky and Pumpky', price: 121 },
    { id: 'noo_my_examen', name: 'Noo my Examen', price: 123 },
    { id: 'gym_bros', name: 'Gym Bros', price: 129 },
    { id: 'cerberus', name: 'Cerberus', price: 131 },
    { id: 'cooki_and_milki', name: 'Cooki and Milki', price: 159 },
    { id: 'jolly_jolly_sahur', name: 'Jolly Jolly Sahur', price: 201 },
    { id: 'guest_666', name: 'Guest 666', price: 209 },
    { id: 'los_amigos_orig', name: 'Los Amigos', price: 241 },
    { id: 'rico_dinero', name: 'Rico Dinero', price: 290 },
    { id: 'quackini_snakini', name: 'Quackini Snakini', price: 291 },
    { id: 'steakini_fattini', name: 'Steakini Fattini', price: 340 },
    { id: 'la_casa_boo', name: 'La Casa Boo', price: 410 },
    { id: 'foxini_lanternini', name: 'Foxini Lanternini', price: 499 },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 640 },
    { id: 'la_breakfast', name: 'La Breakfast Combinasion', price: 921 },
    { id: 'hydra_bunny', name: 'Hydra Bunny', price: 1899 }
];

const BRAINROT_MAP = new Map(BRAINROTS.map(b => [b.id, b]));

const CASES = {
    base_case: { id: 'base_case', name: 'Базовый кейс', price: 9, poolIds: ['la_grande', 'summer_base', 'taco_base', 'nuclearo', 'pot_of_gold_base', 'tang_tang', 'bunny_base', 'tictac_sahur'] },
    autumn_case: { id: 'autumn_case', name: 'Осенний кейс', price: 49, poolIds: ['ventoliero', 'orcaledon', 'yes_my_examen', 'money_puggy', 'money_bros', 'lavadarito', 'la_secret_combinasion', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'santa_sleigh', 'boppin_bunny', 'jolly_sahur', 'burguro', 'los_tacoritas'] },
    syrop_case: { id: 'syrop_case', name: 'Сиропный кейс', price: 59, poolIds: ['ventoliero', 'orcaledon', 'yes_my_examen', 'money_puggy', 'money_bros', 'lavadarito', 'la_secret_combinasion', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'santa_sleigh', 'boppin_bunny', 'jolly_sahur', 'burguro', 'los_tacoritas', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini'] },
    orchi_case: { id: 'orchi_case', name: 'Цветочный кейс', price: 69, poolIds: ['yes_my_examen', 'money_puggy', 'money_bros', 'lavadarito', 'la_secret_combinasion', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'santa_sleigh', 'boppin_bunny', 'jolly_sahur', 'burguro', 'los_tacoritas', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini'] },
    money_case: { id: 'money_case', name: 'Денежный кейс', price: 99, poolIds: ['la_secret_combinasion', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'santa_sleigh', 'boppin_bunny', 'jolly_sahur', 'burguro', 'los_tacoritas', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo'] },
    skeleton_case: { id: 'skeleton_case', name: 'Скелетный кейс', price: 139, poolIds: ['boppin_bunny', 'jolly_sahur', 'burguro', 'los_tacoritas', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini'] },
    boloto_case: { id: 'boloto_case', name: 'Болотный кейс', price: 189, poolIds: ['celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast'] },
    king_case: { id: 'king_case', name: 'Королевский кейс', price: 199, poolIds: ['celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast'] },
    cerber_case: { id: 'cerber_case', name: 'Адский кейс', price: 239, poolIds: ['capitano_moby', 'los_amigos_new', 'spooky_and_pumpky', 'noo_my_examen', 'gym_bros', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast', 'dragon_cannelloni'] },
    burger_case: { id: 'burger_case', name: 'Бургер кейс', price: 349, poolIds: ['cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast', 'dragon_cannelloni'] },
    tennis_case: { id: 'tennis_case', name: 'Теннисный кейс', price: 359, poolIds: ['cooki_and_milki', 'jolly_jolly_sahur', 'guest_666', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast', 'dragon_cannelloni'] },
    electric_case: { id: 'electric_case', name: 'Электрический кейс', price: 589, poolIds: ['los_amigos_orig', 'rico_dinero', 'quackini_snakini', 'steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast', 'dragon_cannelloni', 'hydra_bunny'] },
    trava_case: { id: 'trava_case', name: 'Лесной кейс', price: 799, poolIds: ['steakini_fattini', 'la_casa_boo', 'foxini_lanternini', 'la_breakfast', 'dragon_cannelloni', 'hydra_bunny'] },
    kraker_case: { id: 'kraker_case', name: 'Щелкунчик кейс', price: 1899, poolIds: ['la_breakfast', 'dragon_cannelloni', 'hydra_bunny'] }
};

const DEPOSIT_PRICES = {
    dep_garama: { name: 'Garama and Madundung', price: 51 },
    dep_cerberus: { name: 'Cerberus', price: 121 },
    dep_capitano: { name: 'Capitano Moby', price: 110 },
    dep_dragon: { name: 'Dragon Cannelloni', price: 950 }
};

const WITHDRAWABLE_IDS = new Set(['garama', 'burguro', 'cerberus', 'dragon_cannelloni']);

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

let store = {
    users: {},
    deposits: [],
    withdrawals: [],
    promocodes: {},
    activeMinesGames: {},
    withdrawalsEnabled: true,
    arenaEnabled: true,
    consoleLogs: [],
    botVisits: 0,
    announcement: ''
};

const onlineUsers = new Map();
function touchOnline(userId) {
    onlineUsers.set(String(userId), Date.now());
}
function getOnlineCount() {
    const now = Date.now();
    for (const [k, ts] of onlineUsers.entries()) {
        if (now - ts > ONLINE_WINDOW_MS) onlineUsers.delete(k);
    }
    return onlineUsers.size;
}

const arenaPlayers = new Map();
let arenaChat = [];

function cleanupArena() {
    const now = Date.now();
    for (const [id, p] of arenaPlayers.entries()) {
        if (now - p.lastSeen > ARENA_ACTIVE_MS) arenaPlayers.delete(id);
    }
    arenaChat = arenaChat.filter(m => now - m.ts < 5 * 60 * 1000).slice(-ARENA_CHAT_LIMIT);
}

let pgPool = null;
if (Pool && DATABASE_URL) {
    pgPool = new Pool({
        connectionString: DATABASE_URL,
        ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
    });
}

function hydrateStore(v) {
    store = {
        users: v.users || {},
        deposits: Array.isArray(v.deposits) ? v.deposits : [],
        withdrawals: Array.isArray(v.withdrawals) ? v.withdrawals : [],
        promocodes: v.promocodes || {},
        activeMinesGames: v.activeMinesGames || {},
        withdrawalsEnabled: v.withdrawalsEnabled !== false,
        arenaEnabled: v.arenaEnabled !== false,
        consoleLogs: Array.isArray(v.consoleLogs) ? v.consoleLogs : [],
        botVisits: Number(v.botVisits) || 0,
        announcement: typeof v.announcement === 'string' ? v.announcement : ''
    };
}

function loadFileStore() {
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        if (fs.existsSync(DB_FILE)) {
            hydrateStore(JSON.parse(fs.readFileSync(DB_FILE, 'utf8')));
        }
    } catch (e) {
        console.error('Ошибка чтения database.json:', e.message);
    }
}

let saveTimer = null;
function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(async () => {
        saveTimer = null;
        try {
            if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
            const tmp = `${DB_FILE}.tmp`;
            fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
            fs.renameSync(tmp, DB_FILE);
        } catch (e) {}

        if (pgPool) {
            try {
                await pgPool.query(
                    `INSERT INTO app_kv_store (k, v, updated_at) VALUES ('main', $1::jsonb, NOW())
                     ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated_at = NOW()`,
                    [JSON.stringify(store)]
                );
            } catch (e) {}
        }
    }, 300);
}

async function initStorage() {
    loadFileStore();
    if (pgPool) {
        try {
            await pgPool.query(`
                CREATE TABLE IF NOT EXISTS app_kv_store (
                    k TEXT PRIMARY KEY,
                    v JSONB NOT NULL,
                    updated_at TIMESTAMPTZ DEFAULT NOW()
                )
            `);
            const res = await pgPool.query(`SELECT v FROM app_kv_store WHERE k = 'main'`);
            if (res.rows[0] && res.rows[0].v) hydrateStore(res.rows[0].v);
        } catch (e) {
            console.error('PostgreSQL fallback на локальный файл:', e.message);
        }
    }
}

function addLog(text) {
    const stamp = new Date().toISOString().slice(11, 19);
    store.consoleLogs.push(`[${stamp}] ${text}`);
    if (store.consoleLogs.length > 150) store.consoleLogs = store.consoleLogs.slice(-150);
    scheduleSave();
}

const userLocks = new Map();
function withUserLock(userKey, fn) {
    const prev = userLocks.get(userKey) || Promise.resolve();
    const next = prev.then(() => fn()).finally(() => {
        if (userLocks.get(userKey) === next) userLocks.delete(userKey);
    });
    userLocks.set(userKey, next);
    return next;
}

function verifyTelegramInitData(initDataRaw) {
    if (!initDataRaw || typeof initDataRaw !== 'string' || !BOT_TOKEN) return null;
    try {
        const params = new URLSearchParams(initDataRaw);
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
        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const computedHash = crypto.createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex');
        const a = Buffer.from(computedHash, 'hex');
        const b = Buffer.from(hash, 'hex');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
        const userStr = params.get('user');
        return userStr ? JSON.parse(userStr) : null;
    } catch (e) {
        return null;
    }
}

function getOrCreateUser(tgUser) {
    const idKey = String(tgUser.id);
    if (!store.users[idKey]) {
        store.users[idKey] = {
            id: Number(tgUser.id),
            username: tgUser.username || '',
            firstName: tgUser.first_name || 'Игрок',
            lastName: tgUser.last_name || '',
            photoUrl: tgUser.photo_url || '',
            balance: 0,
            totalDeposited: 0,
            inventory: [],
            bestDrop: null,
            tgBonusLastAt: 0,
            nickBonusLastAt: 0,
            tgShareCount: 0,
            usedPromos: []
        };
        scheduleSave();
    } else {
        const u = store.users[idKey];
        if (tgUser.username !== undefined) u.username = tgUser.username || '';
        if (tgUser.first_name !== undefined) u.firstName = tgUser.first_name || u.firstName;
        if (tgUser.last_name !== undefined) u.lastName = tgUser.last_name || '';
        if (tgUser.photo_url) u.photoUrl = tgUser.photo_url;
        if (typeof u.tgShareCount !== 'number') u.tgShareCount = 0;
        if (!Array.isArray(u.usedPromos)) u.usedPromos = [];
    }
    return store.users[idKey];
}

function isAdminUser(u) {
    if (!u) return false;
    if (ADMIN_TG_IDS.has(Number(u.id))) return true;
    const uname = String(u.username || '').trim().replace(/^@+/, '').toLowerCase();
    return ADMIN_USERNAMES.has(uname);
}

function buildAdminPlayerPayload(u) {
    const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок';
    const inv = (u.inventory || []).map(entry => {
        const b = BRAINROT_MAP.get(entry.brainrotId);
        return {
            uid: entry.uid,
            brainrotId: entry.brainrotId,
            name: b ? b.name : entry.brainrotId,
            price: b ? b.price : 0,
            obtainedAt: entry.obtainedAt || 0
        };
    }).sort((a, b) => b.price - a.price);
    return {
        id: u.id,
        username: u.username || '',
        fullName,
        photoUrl: u.photoUrl || '',
        balance: Math.round(Number(u.balance) || 0),
        totalDeposited: Math.round(Number(u.totalDeposited) || 0),
        inventory: inv
    };
}

function calcMinesMultiplier(minesCount, revealedCount) {
    if (revealedCount <= 0) return 1.0;
    let prob = 1;
    for (let i = 0; i < revealedCount; i++) {
        prob *= (MINES_GRID_SIZE - minesCount - i) / (MINES_GRID_SIZE - i);
    }
    const raw = MINES_RTP / prob;
    return Math.max(1.01, Math.floor(raw * 100) / 100);
}

function generateMines(minesCount) {
    const mines = new Set();
    while (mines.size < minesCount) {
        mines.add(crypto.randomInt(0, MINES_GRID_SIZE));
    }
    return Array.from(mines);
}

function getPublicMinesGame(game) {
    if (!game || game.status !== 'active') return null;
    const mult = calcMinesMultiplier(game.minesCount, game.revealed.length);
    return {
        bet: game.bet,
        minesCount: game.minesCount,
        revealed: game.revealed,
        multiplier: mult,
        currentPayout: game.revealed.length > 0 ? Math.floor(game.bet * mult) : game.bet,
        nextMultiplier: calcMinesMultiplier(game.minesCount, game.revealed.length + 1),
        status: 'active'
    };
}

function buildPublicState(u) {
    const isAdmin = isAdminUser(u);
    const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок';
    const inv = (u.inventory || []).map(entry => {
        const b = BRAINROT_MAP.get(entry.brainrotId);
        return {
            uid: entry.uid,
            brainrotId: entry.brainrotId,
            name: b ? b.name : entry.brainrotId,
            price: b ? b.price : 0,
            obtainedAt: entry.obtainedAt || 0
        };
    });
    return {
        user: { id: u.id, username: u.username || '', fullName, photoUrl: u.photoUrl || '' },
        balance: Math.round(Number(u.balance) || 0),
        totalDeposited: Math.round(Number(u.totalDeposited) || 0),
        canWithdrawByDeposit: Number(u.totalDeposited || 0) >= MIN_DEPOSIT_FOR_WITHDRAW,
        inventory: inv,
        bestDrop: u.bestDrop || null,
        tgBonusLastAt: Number(u.tgBonusLastAt) || 0,
        nickBonusLastAt: Number(u.nickBonusLastAt) || 0,
        tgShareCount: Number(u.tgShareCount) || 0,
        bonusCooldownMs: BONUS_COOLDOWN_MS,
        isAdmin,
        withdrawalsEnabled: store.withdrawalsEnabled !== false,
        arenaEnabled: store.arenaEnabled !== false,
        activeMinesGame: getPublicMinesGame((store.activeMinesGames || {})[String(u.id)]),
        consoleLogs: isAdmin ? store.consoleLogs.slice(-40) : []
    };
}

function authMiddleware(req, res, next) {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (!tgUser || !tgUser.id) return res.status(401).json({ error: 'Откройте приложение внутри Telegram' });
    req.tgUser = tgUser;
    req.dbUser = getOrCreateUser(tgUser);
    touchOnline(req.dbUser.id);
    next();
}

function adminMiddleware(req, res, next) {
    if (!isAdminUser(req.dbUser)) return res.status(403).json({ error: 'Доступ запрещён' });
    next();
}

async function callTelegramApi(method, payload) {
    if (!BOT_TOKEN) return null;
    try {
        const resp = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return await resp.json();
    } catch (e) {
        return null;
    }
}

function notifyAdmins(text) {
    if (!ADMIN_TG_IDS.size || !text) return;
    ADMIN_TG_IDS.forEach(chatId => {
        callTelegramApi('sendMessage', { chat_id: chatId, text });
    });
}

async function broadcastAnnouncement(text) {
    const ids = Object.keys(store.users);
    if (!ids.length || !text) return;
    for (let i = 0; i < ids.length; i += 20) {
        const chunk = ids.slice(i, i + 20);
        await Promise.all(chunk.map(id => callTelegramApi('sendMessage', { chat_id: Number(id), text })));
        await new Promise(r => setTimeout(r, 120));
    }
}

async function checkChannelSubscription(userId) {
    const data = await callTelegramApi('getChatMember', { chat_id: BONUS_CHANNEL, user_id: Number(userId) });
    if (!data || !data.ok || !data.result) return false;
    const status = data.result.status;
    return status === 'member' || status === 'administrator' || status === 'creator';
}

function pickWeighted(items, weightFn) {
    const weights = items.map(weightFn);
    let r = (crypto.randomInt(0, 1000000) / 1000000) * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < items.length; i++) {
        r -= weights[i];
        if (r <= 0) return items[i];
    }
    return items[items.length - 1];
}

function rollCaseDrop(caseObj) {
    const PROFIT_TIERS = { small: 28, medium: 13, big: 8 };
    const minPrice = Math.ceil(caseObj.price * 0.39);
    const maxPrice = caseObj.price * 5;
    const pool = caseObj.poolIds
        .map(id => BRAINROT_MAP.get(id))
        .filter(b => b && b.price >= minPrice && b.price <= maxPrice);

    if (pool.length === 0) {
        const fallback = BRAINROTS.filter(b => b.price >= minPrice && b.price <= maxPrice);
        return fallback[0] || BRAINROTS[0];
    }

    const cheap = pool.filter(b => b.price < caseObj.price);
    const profit = pool.filter(b => b.price >= caseObj.price);

    if (profit.length > 0 && cheap.length > 0) {
        const roll = crypto.randomInt(0, 1000000) / 10000;
        if (roll < PROFIT_TIERS.small + PROFIT_TIERS.medium + PROFIT_TIERS.big) {
            const smallPool = profit.filter(b => b.price <= caseObj.price * 1.4);
            const mediumPool = profit.filter(b => b.price > caseObj.price * 1.4 && b.price <= caseObj.price * 2.2);
            const bigPool = profit.filter(b => b.price > caseObj.price * 2.2);

            let chosenPool;
            if (roll < PROFIT_TIERS.small) {
                chosenPool = smallPool.length ? smallPool : (mediumPool.length ? mediumPool : bigPool);
            } else if (roll < PROFIT_TIERS.small + PROFIT_TIERS.medium) {
                chosenPool = mediumPool.length ? mediumPool : (smallPool.length ? smallPool : bigPool);
            } else {
                chosenPool = bigPool.length ? bigPool : (mediumPool.length ? mediumPool : smallPool);
            }

            return pickWeighted(chosenPool, b => 1 / Math.pow(b.price, 0.8));
        }

        return pickWeighted(cheap, b => 1 / Math.pow(b.price, 1.15));
    }

    return pickWeighted(pool, b => 1 / Math.pow(b.price, 1.35));
}

// === МИНЫ ===
app.get('/api/mines/state', authMiddleware, (req, res) => {
    const idKey = String(req.dbUser.id);
    if (!store.activeMinesGames) store.activeMinesGames = {};
    res.json({
        balance: Math.round(Number(req.dbUser.balance) || 0),
        game: getPublicMinesGame(store.activeMinesGames[idKey])
    });
});

app.post('/api/mines/start', authMiddleware, (req, res) => {
    const u = req.dbUser;
    const idKey = String(u.id);
    return withUserLock(idKey, () => {
        if (!store.activeMinesGames) store.activeMinesGames = {};
        if (store.activeMinesGames[idKey] && store.activeMinesGames[idKey].status === 'active') {
            return res.status(400).json({ error: 'У вас уже есть активная игра' });
        }
        const bet = Math.floor(Number(req.body.bet) || 0);
        const minesCount = Math.floor(Number(req.body.minesCount) || 3);
        if (bet < MINES_MIN_BET) {
            return res.status(400).json({ error: `Минимальная ставка — ${MINES_MIN_BET} монет` });
        }
        if (minesCount < 1 || minesCount > 24) {
            return res.status(400).json({ error: 'Количество мин: от 1 до 24' });
        }
        if (u.balance < bet) {
            return res.status(400).json({ error: `Недостаточно монет (нужно ${bet} м.)` });
        }
        u.balance -= bet;
        const game = {
            bet,
            minesCount,
            mines: generateMines(minesCount),
            revealed: [],
            status: 'active',
            createdAt: Date.now()
        };
        store.activeMinesGames[idKey] = game;
        addLog(`@${u.username || u.id} начал Мины (${bet} м., ${minesCount} мин)`);
        scheduleSave();
        res.json({
            ...buildPublicState(u),
            game: getPublicMinesGame(game)
        });
    });
});

app.post('/api/mines/reveal', authMiddleware, (req, res) => {
    const u = req.dbUser;
    const idKey = String(u.id);
    return withUserLock(idKey, () => {
        if (!store.activeMinesGames) store.activeMinesGames = {};
        const game = store.activeMinesGames[idKey];
        if (!game || game.status !== 'active') {
            return res.status(400).json({ error: 'Нет активной игры' });
        }
        const index = Math.floor(Number(req.body.index));
        if (!Number.isFinite(index) || index < 0 || index >= MINES_GRID_SIZE || game.revealed.includes(index)) {
            return res.status(400).json({ error: 'Некорректная клетка' });
        }

        if (game.mines.includes(index)) {
            const mines = game.mines.slice();
            delete store.activeMinesGames[idKey];
            addLog(`@${u.username || u.id} проиграл в Мины (${game.bet} м.)`);
            scheduleSave();
            return res.json({
                ...buildPublicState(u),
                hitMine: true,
                index,
                mines,
                payout: 0,
                multiplier: 0,
                game: null
            });
        }

        game.revealed.push(index);
        const mult = calcMinesMultiplier(game.minesCount, game.revealed.length);
        const safeLeft = MINES_GRID_SIZE - game.minesCount - game.revealed.length;

        if (safeLeft === 0) {
            const payout = Math.floor(game.bet * mult);
            const mines = game.mines.slice();
            u.balance += payout;
            delete store.activeMinesGames[idKey];
            addLog(`@${u.username || u.id} очистил все Мины (+${payout} м., x${mult})`);
            scheduleSave();
            return res.json({
                ...buildPublicState(u),
                hitMine: false,
                autoCashout: true,
                index,
                mines,
                payout,
                multiplier: mult,
                game: null
            });
        }

        scheduleSave();
        res.json({
            ...buildPublicState(u),
            hitMine: false,
            index,
            game: getPublicMinesGame(game)
        });
    });
});

app.post('/api/mines/cashout', authMiddleware, (req, res) => {
    const u = req.dbUser;
    const idKey = String(u.id);
    return withUserLock(idKey, () => {
        if (!store.activeMinesGames) store.activeMinesGames = {};
        const game = store.activeMinesGames[idKey];
        if (!game || game.status !== 'active' || game.revealed.length === 0) {
            return res.status(400).json({ error: 'Откройте хотя бы одну клетку' });
        }
        const mult = calcMinesMultiplier(game.minesCount, game.revealed.length);
        const payout = Math.floor(game.bet * mult);
        const mines = game.mines.slice();
        u.balance += payout;
        delete store.activeMinesGames[idKey];
        addLog(`@${u.username || u.id} забрал в Минах +${payout} м. (x${mult})`);
        scheduleSave();
        res.json({
            ...buildPublicState(u),
            payout,
            multiplier: mult,
            mines,
            game: null
        });
    });
});

// === АРЕНА ===
app.post('/api/arena/sync', authMiddleware, (req, res) => {
    cleanupArena();
    if (store.arenaEnabled === false) {
        return res.json({ arenaEnabled: false, players: [], chat: [] });
    }
    const u = req.dbUser;
    const idKey = String(u.id);
    const now = Date.now();
    const rawX = Number(req.body.x);
    const rawY = Number(req.body.y);
    const x = Number.isFinite(rawX) ? Math.max(6, Math.min(94, rawX)) : (arenaPlayers.get(idKey)?.x ?? (20 + crypto.randomInt(0, 60)));
    const y = Number.isFinite(rawY) ? Math.max(14, Math.min(90, rawY)) : (arenaPlayers.get(idKey)?.y ?? (25 + crypto.randomInt(0, 50)));
    const dir = req.body.dir === 'left' ? 'left' : (req.body.dir === 'right' ? 'right' : (arenaPlayers.get(idKey)?.dir || 'right'));

    const prev = arenaPlayers.get(idKey);
    const nick = u.username ? `@${u.username}` : ([u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок');

    arenaPlayers.set(idKey, {
        id: u.id,
        nick: nick.slice(0, 28),
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        dir,
        lastMsg: prev && now - prev.lastMsgAt < ARENA_MSG_TTL_MS ? prev.lastMsg : '',
        lastMsgAt: prev ? prev.lastMsgAt : 0,
        lastSeen: now
    });

    res.json({
        arenaEnabled: true,
        players: Array.from(arenaPlayers.values()),
        chat: arenaChat.slice(-25)
    });
});

app.post('/api/arena/leave', authMiddleware, (req, res) => {
    arenaPlayers.delete(String(req.dbUser.id));
    res.json({ ok: true });
});

app.post('/api/arena/chat', authMiddleware, (req, res) => {
    if (store.arenaEnabled === false) return res.status(400).json({ error: 'Арена сейчас отключена' });
    const u = req.dbUser;
    const text = String(req.body.text || '').trim().slice(0, 80);
    if (!text) return res.status(400).json({ error: 'Введите сообщение' });

    const idKey = String(u.id);
    const now = Date.now();
    const nick = u.username ? `@${u.username}` : ([u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок');

    const p = arenaPlayers.get(idKey) || {
        id: u.id,
        nick: nick.slice(0, 28),
        x: 50,
        y: 50,
        dir: 'right',
        lastSeen: now
    };
    p.nick = nick.slice(0, 28);
    p.lastMsg = text;
    p.lastMsgAt = now;
    p.lastSeen = now;
    arenaPlayers.set(idKey, p);

    arenaChat.push({
        id: crypto.randomBytes(4).toString('hex'),
        userId: u.id,
        nick: p.nick,
        text,
        ts: now
    });
    if (arenaChat.length > ARENA_CHAT_LIMIT) arenaChat = arenaChat.slice(-ARENA_CHAT_LIMIT);

    res.json({ ok: true, players: Array.from(arenaPlayers.values()), chat: arenaChat.slice(-25) });
});

app.post('/api/admin/arena/toggle', authMiddleware, adminMiddleware, (req, res) => {
    store.arenaEnabled = Boolean(req.body.enabled);
    if (!store.arenaEnabled) arenaPlayers.clear();
    addLog(`Режим Арена ${store.arenaEnabled ? 'ВКЛЮЧЁН' : 'ВЫКЛЮЧЕН'}`);
    scheduleSave();
    res.json({ ok: true, arenaEnabled: store.arenaEnabled });
});

app.get('/api/state', authMiddleware, (req, res) => {
    res.json(buildPublicState(req.dbUser));
});

app.get('/api/catalog', (req, res) => {
    res.json({
        cases: Object.values(CASES),
        brainrots: BRAINROTS
    });
});

app.post('/api/cases/open', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const caseId = String(req.body.caseId || '');
        const count = Number(req.body.count);
        const caseObj = CASES[caseId];
        if (!caseObj || !new Set([1, 2, 3, 5, 10]).has(count)) return res.status(400).json({ error: 'Некорректные параметры кейса' });
        if (u.inventory.length + count > 100) return res.status(400).json({ error: 'Недостаточно места в инвентаре (макс. 100)' });
        const totalCost = caseObj.price * count;
        if (u.balance < totalCost) return res.status(400).json({ error: `Недостаточно монет (нужно ${totalCost} м.)` });
        u.balance -= totalCost;
        const wonItems = [];
        for (let i = 0; i < count; i++) {
            const drop = rollCaseDrop(caseObj);
            const uid = crypto.randomBytes(6).toString('hex');
            u.inventory.push({ uid, brainrotId: drop.id, obtainedAt: Date.now() });
            wonItems.push({ uid, id: drop.id, name: drop.name, price: drop.price });
            if (!u.bestDrop || drop.price > u.bestDrop.price) u.bestDrop = { id: drop.id, name: drop.name, price: drop.price };
        }
        addLog(`@${u.username || u.id} открыл ${caseObj.name} x${count}`);
        scheduleSave();
        res.json({ ...buildPublicState(u), wonItems });
    });
});

app.post('/api/cases/tg-share', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        if (Date.now() - (u.tgBonusLastAt || 0) < BONUS_COOLDOWN_MS) return res.status(400).json({ error: 'Кейс доступен раз в 20 часов' });
        u.tgShareCount = Math.min(3, (Number(u.tgShareCount) || 0) + 1);
        scheduleSave();
        return res.json(buildPublicState(u));
    });
});

app.post('/api/cases/bonus', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), async () => {
        const type = String(req.body.type || '');
        const now = Date.now();
        if (type === 'tg_channel') {
            if (now - (u.tgBonusLastAt || 0) < BONUS_COOLDOWN_MS) return res.status(400).json({ error: 'Кейс доступен раз в 20 часов' });
            const shareCount = Number(u.tgShareCount) || 0;
            if (shareCount < 3) return res.status(400).json({ error: `Перешлите сообщение 3 друзьям (${shareCount}/3)` });
            if (!(await checkChannelSubscription(u.id))) return res.status(400).json({ error: `Подпишитесь на канал ${BONUS_CHANNEL} для получения` });
            const reward = 2 + crypto.randomInt(0, 4);
            u.balance += reward;
            u.tgBonusLastAt = now;
            u.tgShareCount = 0;
            addLog(`@${u.username || u.id} забрал ТГК кейс (+${reward} м.)`);
            scheduleSave();
            return res.json({ ...buildPublicState(u), reward });
        }
        if (type === 'tg_nickname') {
            if (now - (u.nickBonusLastAt || 0) < BONUS_COOLDOWN_MS) return res.status(400).json({ error: 'Кейс доступен раз в 20 часов' });
            const displayStr = `${req.tgUser.first_name || ''} ${req.tgUser.last_name || ''}`.toLowerCase();
            if (!displayStr.includes('@brainrotaero')) return res.status(400).json({ error: 'Добавьте @BrainrotAero в имя профиля Telegram' });
            const reward = 2 + crypto.randomInt(0, 4);
            u.balance += reward;
            u.nickBonusLastAt = now;
            addLog(`@${u.username || u.id} забрал Юзернейм кейс (+${reward} м.)`);
            scheduleSave();
            return res.json({ ...buildPublicState(u), reward });
        }
        return res.status(400).json({ error: 'Неизвестный тип бонуса' });
    });
});

app.post('/api/upgrade/spin', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const rawUids = Array.isArray(req.body.sourceUids) ? req.body.sourceUids : (req.body.sourceUid ? [req.body.sourceUid] : []);
        const uniqueUids = Array.from(new Set(rawUids.map(x => String(x || '').trim()).filter(Boolean)));
        if (uniqueUids.length === 0 || uniqueUids.length > 3) return res.status(400).json({ error: 'Выберите от 1 до 3 предметов для прокачки' });
        const tgt = BRAINROT_MAP.get(String(req.body.targetBrainrotId || ''));
        if (!tgt) return res.status(400).json({ error: 'Некорректная цель прокачки' });
        const activeWithdrawUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
        });
        let totalSrcPrice = 0;
        for (const uid of uniqueUids) {
            if (activeWithdrawUids.has(uid)) return res.status(400).json({ error: 'Один из предметов находится в очереди на вывод' });
            const entry = u.inventory.find(i => i.uid === uid);
            if (!entry) return res.status(400).json({ error: 'Предмет не найден в инвентаре' });
            const b = BRAINROT_MAP.get(entry.brainrotId);
            if (!b) return res.status(400).json({ error: 'Неизвестный предмет в инвентаре' });
            totalSrcPrice += b.price;
        }
        if (tgt.price <= totalSrcPrice) return res.status(400).json({ error: 'Цель должна быть дороже суммы выбранных предметов' });
        const chance = Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(((totalSrcPrice / tgt.price) * RTP_FACTOR * 100).toFixed(2))));
        const isWin = (crypto.randomInt(0, 1000000) / 10000) < chance;
        const removeSet = new Set(uniqueUids);
        u.inventory = u.inventory.filter(i => !removeSet.has(i.uid));
        let newEntry = null;
        if (isWin) {
            newEntry = { uid: crypto.randomBytes(6).toString('hex'), brainrotId: tgt.id, obtainedAt: Date.now() };
            u.inventory.push(newEntry);
            if (!u.bestDrop || tgt.price > u.bestDrop.price) u.bestDrop = { id: tgt.id, name: tgt.name, price: tgt.price };
            addLog(`@${u.username || u.id} апгрейд УСПЕХ (${uniqueUids.length} шт. -> ${tgt.name}, ${chance}%)`);
        } else {
            addLog(`@${u.username || u.id} апгрейд НЕУДАЧА (${uniqueUids.length} шт. -> ${tgt.name}, ${chance}%)`);
        }
        scheduleSave();
        res.json({ ...buildPublicState(u), isWin, chance, newEntry });
    });
});

app.post('/api/inventory/sell', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const uids = Array.isArray(req.body.uids) ? req.body.uids.map(x => String(x || '')) : (req.body.uid ? [String(req.body.uid)] : []);
        const uniqueSet = new Set(uids.filter(Boolean));
        if (uniqueSet.size === 0) return res.status(400).json({ error: 'Предмет не выбран' });
        const activeWithdrawUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
        });
        let gain = 0;
        let soldCount = 0;
        const kept = [];
        for (const entry of u.inventory) {
            if (uniqueSet.has(entry.uid) && !activeWithdrawUids.has(entry.uid)) {
                const item = BRAINROT_MAP.get(entry.brainrotId);
                gain += item ? item.price : 0;
                soldCount++;
            } else {
                kept.push(entry);
            }
        }
        if (soldCount === 0) return res.status(400).json({ error: 'Предмет не найден' });
        u.inventory = kept;
        u.balance += gain;
        scheduleSave();
        res.json({ ...buildPublicState(u), soldGain: gain });
    });
});

app.post('/api/inventory/sell-all', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const activeWithdrawUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
        });
        let gain = 0;
        const kept = [];
        for (const entry of u.inventory) {
            if (activeWithdrawUids.has(entry.uid)) kept.push(entry);
            else {
                const b = BRAINROT_MAP.get(entry.brainrotId);
                gain += b ? b.price : 0;
            }
        }
        u.inventory = kept;
        u.balance += gain;
        scheduleSave();
        res.json({ ...buildPublicState(u), soldGain: gain });
    });
});

app.post('/api/promocodes/redeem', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const rawCode = String(req.body.code || '').trim().toUpperCase();
        if (!rawCode || rawCode.length > 32) return res.status(400).json({ error: 'Введите корректный промокод' });
        const promo = store.promocodes[rawCode];
        if (!promo) return res.status(404).json({ error: 'Промокод не найден' });
        if ((promo.usedCount || 0) >= promo.maxActivations) return res.status(400).json({ error: 'У промокода закончились активации' });
        if (u.usedPromos.includes(rawCode)) return res.status(400).json({ error: 'Вы уже активировали этот промокод' });
        promo.usedCount = (promo.usedCount || 0) + 1;
        u.usedPromos.push(rawCode);
        u.balance += Number(promo.reward) || 0;
        addLog(`@${u.username || u.id} активировал промокод ${rawCode} (+${promo.reward} м.)`);
        scheduleSave();
        res.json({ ...buildPublicState(u), reward: promo.reward, code: rawCode });
    });
});

app.post('/api/deposits', authMiddleware, (req, res) => {
    const u = req.dbUser;
    const robloxNick = String(req.body.robloxNick || '').trim().slice(0, 40);
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (robloxNick.length < 3) return res.status(400).json({ error: 'Ник в Roblox должен быть от 3 символов' });
    let totalQty = 0;
    let totalCoins = 0;
    const cleanItems = [];
    for (const it of rawItems) {
        const spec = DEPOSIT_PRICES[String(it.id || '')];
        const qty = Math.floor(Number(it.qty) || 0);
        if (!spec || qty <= 0) continue;
        totalQty += qty;
        totalCoins += spec.price * qty;
        cleanItems.push({ id: it.id, name: spec.name, price: spec.price, qty });
    }
    if (totalQty === 0 || totalQty > 10) return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
    const dep = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        userId: u.id,
        username: u.username || String(u.id),
        robloxNick,
        items: cleanItems,
        totalCoins,
        status: 'pending',
        operatorTargetNick: '',
        createdAt: Date.now()
    };
    store.deposits.unshift(dep);
    if (store.deposits.length > 200) store.deposits = store.deposits.slice(0, 200);
    addLog(`Новая заявка на пополнение #${dep.id} от @${dep.username} (${totalCoins} м.)`);
    scheduleSave();
    notifyAdmins(`Новая заявка на пополнение #${dep.id}\nОт: @${dep.username}\nRoblox: ${robloxNick}\nСумма: ${totalCoins} монет`);
    res.json({ deposit: dep });
});

app.get('/api/deposits/my', authMiddleware, (req, res) => {
    const id = String(req.query.id || '');
    const dep = store.deposits.find(d => d.id === id && Number(d.userId) === Number(req.dbUser.id));
    res.json({ deposit: dep || null });
});

function recomputeWithdrawPositions() {
    let pos = 1;
    for (const w of store.withdrawals) {
        w.position = (w.status === 'queued' || w.status === 'waiting_trade') ? pos++ : null;
    }
}

app.get('/api/withdrawals/status', authMiddleware, (req, res) => {
    recomputeWithdrawPositions();
    const u = req.dbUser;
    const myRequests = store.withdrawals.filter(w => Number(w.userId) === Number(u.id));
    const queueLength = store.withdrawals.filter(w => w.status === 'queued' || w.status === 'waiting_trade').length;
    res.json({
        withdrawalsEnabled: store.withdrawalsEnabled !== false,
        totalDeposited: Number(u.totalDeposited) || 0,
        canWithdrawByDeposit: Number(u.totalDeposited || 0) >= MIN_DEPOSIT_FOR_WITHDRAW,
        myRequests,
        queueLength
    });
});

app.post('/api/withdrawals', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        if (store.withdrawalsEnabled === false) return res.status(400).json({ error: 'Выводы временно закрыты' });
        if (Number(u.totalDeposited || 0) < MIN_DEPOSIT_FOR_WITHDRAW) return res.status(400).json({ error: `Требуется пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
        const robloxNick = String(req.body.robloxNick || '').trim().slice(0, 40);
        if (robloxNick.length < 3) return res.status(400).json({ error: 'Ник в Roblox должен быть от 3 символов' });
        const activeUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') (w.items || []).forEach(it => activeUids.add(it.uid));
        });
        const verifiedItems = [];
        for (const it of (Array.isArray(req.body.items) ? req.body.items : [])) {
            const uid = String(it.uid || '');
            if (!uid || activeUids.has(uid)) continue;
            const entry = u.inventory.find(x => x.uid === uid);
            if (!entry) continue;
            const b = BRAINROT_MAP.get(entry.brainrotId);
            if (!b || !WITHDRAWABLE_IDS.has(b.id)) continue;
            verifiedItems.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
        }
        if (verifiedItems.length === 0) return res.status(400).json({ error: 'Нет доступных для вывода предметов' });
        const totalPrice = verifiedItems.reduce((s, x) => s + x.price, 0);
        const wReq = {
            id: crypto.randomBytes(3).toString('hex').toUpperCase(),
            userId: u.id,
            username: u.username || String(u.id),
            robloxNick,
            items: verifiedItems,
            brainrotName: verifiedItems.map(x => x.name).join(', '),
            brainrotPrice: totalPrice,
            status: 'queued',
            operatorTargetNick: '',
            tradeExpiresAt: 0,
            createdAt: Date.now()
        };
        store.withdrawals.push(wReq);
        recomputeWithdrawPositions();
        addLog(`Заявка на вывод #${wReq.id} от @${wReq.username} (${wReq.brainrotName})`);
        scheduleSave();
        notifyAdmins(`Новая заявка на вывод #${wReq.id}\nОт: @${wReq.username}\nRoblox: ${robloxNick}\nПредметы: ${wReq.brainrotName}`);
        res.json({ request: wReq });
    });
});

app.get('/api/admin/stats', authMiddleware, adminMiddleware, (req, res) => {
    res.json({
        onlineCount: getOnlineCount(),
        botVisits: Number(store.botVisits) || 0,
        totalUsers: Object.keys(store.users).length,
        announcement: store.announcement || '',
        arenaEnabled: store.arenaEnabled !== false,
        withdrawalsEnabled: store.withdrawalsEnabled !== false,
        consoleLogs: store.consoleLogs.slice(-40)
    });
});

app.post('/api/admin/announcement', authMiddleware, adminMiddleware, (req, res) => {
    const text = String(req.body.text || '').trim().slice(0, 1500);
    const shouldBroadcast = Boolean(req.body.broadcast);
    store.announcement = text;
    const recipients = Object.keys(store.users).length;
    addLog(text ? `Админ обновил анонс в боте (${text.slice(0, 40)})` : 'Админ очистил анонс в боте');
    scheduleSave();
    if (shouldBroadcast && text) {
        broadcastAnnouncement(text).catch(() => {});
    }
    res.json({ ok: true, announcement: store.announcement, recipients: shouldBroadcast && text ? recipients : 0 });
});

app.get('/api/admin/player', authMiddleware, adminMiddleware, (req, res) => {
    const raw = String(req.query.query || '').trim().replace(/^@+/, '').toLowerCase();
    if (!raw) return res.status(400).json({ error: 'Введите юзернейм или ID игрока' });
    const found = Object.values(store.users).find(u =>
        String(u.username || '').toLowerCase() === raw || String(u.id) === raw
    );
    if (!found) return res.status(404).json({ error: 'Игрок не найден' });
    res.json({ player: buildAdminPlayerPayload(found) });
});

app.post('/api/admin/player/add-item', authMiddleware, adminMiddleware, (req, res) => {
    const userId = String(req.body.userId || '').trim();
    const brainrotId = String(req.body.brainrotId || '').trim();
    const target = store.users[userId];
    const b = BRAINROT_MAP.get(brainrotId);
    if (!target) return res.status(404).json({ error: 'Игрок не найден' });
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });
    target.inventory = Array.isArray(target.inventory) ? target.inventory : [];
    target.inventory.push({ uid: crypto.randomBytes(6).toString('hex'), brainrotId: b.id, obtainedAt: Date.now() });
    if (!target.bestDrop || b.price > target.bestDrop.price) target.bestDrop = { id: b.id, name: b.name, price: b.price };
    addLog(`Админ выдал ${b.name} игроку @${target.username || target.id}`);
    scheduleSave();
    res.json({ player: buildAdminPlayerPayload(target) });
});

app.post('/api/admin/player/remove-item', authMiddleware, adminMiddleware, (req, res) => {
    const userId = String(req.body.userId || '').trim();
    const uid = String(req.body.uid || '').trim();
    const target = store.users[userId];
    if (!target) return res.status(404).json({ error: 'Игрок не найден' });
    const entry = (target.inventory || []).find(i => i.uid === uid);
    if (!entry) return res.status(404).json({ error: 'Предмет не найден в инвентаре' });
    const b = BRAINROT_MAP.get(entry.brainrotId);
    target.inventory = target.inventory.filter(i => i.uid !== uid);
    store.withdrawals.forEach(w => {
        if (String(w.userId) === userId && (w.status === 'queued' || w.status === 'waiting_trade') && Array.isArray(w.items)) {
            w.items = w.items.filter(it => it.uid !== uid);
            if (!w.items.length) w.status = 'cancelled';
            else {
                w.brainrotName = w.items.map(it => it.name).join(', ');
                w.brainrotPrice = w.items.reduce((s, it) => s + (Number(it.price) || 0), 0);
            }
        }
    });
    recomputeWithdrawPositions();
    addLog(`Админ удалил ${b ? b.name : entry.brainrotId} у @${target.username || target.id}`);
    scheduleSave();
    res.json({ player: buildAdminPlayerPayload(target) });
});

app.post('/api/admin/give-coins', authMiddleware, adminMiddleware, (req, res) => {
    const amount = Math.floor(Number(req.body.amount) || 0);
    const asDepositQuota = Boolean(req.body.asDepositQuota);
    if (amount <= 0 || amount > 100000) return res.status(400).json({ error: 'Неверная сумма' });
    const u = req.dbUser;
    u.balance += amount;
    if (asDepositQuota) u.totalDeposited = (Number(u.totalDeposited) || 0) + amount;
    addLog(`Админ начислил себе +${amount} м.`);
    scheduleSave();
    res.json(buildPublicState(u));
});

app.post('/api/admin/give-item', authMiddleware, adminMiddleware, (req, res) => {
    const b = BRAINROT_MAP.get(String(req.body.brainrotId || ''));
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });
    const u = req.dbUser;
    u.inventory.push({ uid: crypto.randomBytes(6).toString('hex'), brainrotId: b.id, obtainedAt: Date.now() });
    addLog(`Админ выдал себе ${b.name}`);
    scheduleSave();
    res.json(buildPublicState(u));
});

app.get('/api/admin/promocodes', authMiddleware, adminMiddleware, (req, res) => {
    res.json({ promocodes: Object.values(store.promocodes) });
});

app.post('/api/admin/promocodes', authMiddleware, adminMiddleware, (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const maxActivations = Math.floor(Number(req.body.maxActivations) || 0);
    const reward = Math.floor(Number(req.body.reward) || 0);
    if (code.length < 2 || code.length > 24) return res.status(400).json({ error: 'Название промокода: от 2 до 24 латинских символов/цифр' });
    if (maxActivations < 1 || maxActivations > 100000) return res.status(400).json({ error: 'Количество активаций: от 1 до 100 000' });
    if (reward < 1 || reward > 100000) return res.status(400).json({ error: 'Награда: от 1 до 100 000 монет' });
    store.promocodes[code] = { code, maxActivations, usedCount: 0, reward, createdAt: Date.now() };
    addLog(`Админ создал промокод ${code} (${reward} м., ${maxActivations} акт.)`);
    scheduleSave();
    res.json({ promocodes: Object.values(store.promocodes) });
});

app.post('/api/admin/promocodes/delete', authMiddleware, adminMiddleware, (req, res) => {
    delete store.promocodes[String(req.body.code || '').trim().toUpperCase()];
    scheduleSave();
    res.json({ promocodes: Object.values(store.promocodes) });
});

app.get('/api/admin/deposits', authMiddleware, adminMiddleware, (req, res) => {
    res.json({ deposits: store.deposits });
});

app.post('/api/admin/deposits/assign', authMiddleware, adminMiddleware, (req, res) => {
    const dep = store.deposits.find(d => d.id === String(req.body.depositId || ''));
    const targetNick = String(req.body.targetNick || '').trim().slice(0, 40);
    if (!dep || !targetNick) return res.status(400).json({ error: 'Ошибка данных' });
    dep.operatorTargetNick = targetNick;
    addLog(`Назначен ник ${targetNick} для пополнения #${dep.id}`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/api/admin/deposits/complete', authMiddleware, adminMiddleware, (req, res) => {
    const dep = store.deposits.find(d => d.id === String(req.body.depositId || ''));
    if (!dep || dep.status === 'completed') return res.status(400).json({ error: 'Заявка недоступна' });
    dep.status = 'completed';
    const user = store.users[String(dep.userId)];
    if (user) {
        user.balance += dep.totalCoins;
        user.totalDeposited = (Number(user.totalDeposited) || 0) + dep.totalCoins;
    }
    addLog(`Подтверждено пополнение #${dep.id} (+${dep.totalCoins} м.)`);
    scheduleSave();
    res.json({ ok: true });
});

app.get('/api/admin/withdrawals', authMiddleware, adminMiddleware, (req, res) => {
    recomputeWithdrawPositions();
    const queue = store.withdrawals.filter(w => w.status === 'queued' || w.status === 'waiting_trade');
    res.json({ withdrawalsEnabled: store.withdrawalsEnabled !== false, queue });
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, adminMiddleware, (req, res) => {
    store.withdrawalsEnabled = Boolean(req.body.enabled);
    addLog(`Выводы ${store.withdrawalsEnabled ? 'ОТКРЫТЫ' : 'ЗАКРЫТЫ'}`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/assign', authMiddleware, adminMiddleware, (req, res) => {
    const w = store.withdrawals.find(x => x.id === String(req.body.withdrawId || ''));
    const targetNick = String(req.body.targetNick || '').trim().slice(0, 40);
    if (!w || !targetNick) return res.status(400).json({ error: 'Ошибка данных' });
    w.operatorTargetNick = targetNick;
    w.status = 'waiting_trade';
    w.tradeExpiresAt = Date.now() + 5 * 60 * 1000;
    addLog(`Назначен ник ${targetNick} для вывода #${w.id}`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/complete', authMiddleware, adminMiddleware, (req, res) => {
    const w = store.withdrawals.find(x => x.id === String(req.body.withdrawId || ''));
    if (!w) return res.status(400).json({ error: 'Заявка не найдена' });
    w.status = 'completed';
    const user = store.users[String(w.userId)];
    if (user && Array.isArray(w.items)) {
        const removeSet = new Set(w.items.map(it => it.uid));
        user.inventory = user.inventory.filter(entry => !removeSet.has(entry.uid));
    }
    recomputeWithdrawPositions();
    addLog(`Выдача по заявке #${w.id} завершена`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/cancel', authMiddleware, adminMiddleware, (req, res) => {
    const w = store.withdrawals.find(x => x.id === String(req.body.withdrawId || ''));
    if (!w) return res.status(400).json({ error: 'Заявка не найдена' });
    w.status = 'cancelled';
    recomputeWithdrawPositions();
    addLog(`Заявка на вывод #${w.id} отменена`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/telegram/webhook', async (req, res) => {
    if (WEBHOOK_SECRET) {
        const headerToken = req.headers['x-telegram-bot-api-secret-token'];
        if (headerToken !== WEBHOOK_SECRET) return res.sendStatus(403);
    }
    res.sendStatus(200);
    const msg = req.body && req.body.message;
    if (!msg || !msg.chat || !msg.text) return;
    if (msg.text.startsWith('/start')) {
        store.botVisits = (Number(store.botVisits) || 0) + 1;
        if (msg.from && msg.from.id) getOrCreateUser(msg.from);
        scheduleSave();
        const welcome = store.announcement
            ? `${store.announcement}\n\nДобро пожаловать в BrainAero! Открывайте кейсы, играйте в Мины и прокачивайте брейнротов.`
            : 'Добро пожаловать в BrainAero! Открывайте кейсы, играйте в Мины и прокачивайте брейнротов.';
        await callTelegramApi('sendMessage', {
            chat_id: msg.chat.id,
            text: welcome,
            reply_markup: {
                inline_keyboard: [[{ text: 'Открыть BrainAero', web_app: { url: WEBAPP_URL } }]]
            }
        });
    }
});

app.use((req, res, next) => {
    const p = req.path.toLowerCase();
    if (p.startsWith('/data/') || p === '/server.js' || p === '/.env' || p === '/package.json') {
        return res.sendStatus(403);
    }
    next();
});

app.use(express.static(__dirname, { index: 'index.html' }));
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

initStorage().then(() => {
    app.listen(PORT, async () => {
        console.log(`BrainAero server запущен на порту ${PORT}`);
        if (BOT_TOKEN && WEBAPP_URL) {
            await callTelegramApi('setWebhook', {
                url: `${WEBAPP_URL.replace(/\/$/, '')}/telegram/webhook`,
                secret_token: WEBHOOK_SECRET || undefined
            });
        }
    });
});
