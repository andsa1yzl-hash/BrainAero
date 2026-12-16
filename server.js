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

const ADMIN_USERNAMES = new Set(['saintezz7', 'vortyn1']);
const ADMIN_TG_IDS = new Set(
    [
        Number(process.env.ADMIN_TG_ID || 7765188916),
        ...String(process.env.ADMIN_TG_IDS || '')
            .split(',')
            .map(s => Number(s.trim()))
            .filter(Boolean)
    ].filter(Boolean)
);

const BONUS_CHANNEL = '@BrainrotAero';
const BONUS_COOLDOWN_MS = 20 * 60 * 60 * 1000;
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const ONLINE_WINDOW_MS = 2 * 60 * 1000;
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
    { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34 },
    { id: 'la_jolly_grande', name: 'La Jolly Grande', price: 41 },
    { id: 'garama', name: 'Garama and Madundung', price: 46 },
    { id: 'gold_gold_gold', name: 'Gold Gold Gold', price: 51 },
    { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58 },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 69 },
    { id: 'celestial_pegasus', name: 'Celestial Pegasus', price: 81 },
    { id: 'capitano_moby', name: 'Capitano Moby', price: 102 },
    { id: 'los_amigos_new', name: 'Los Amigos', price: 121 },
    { id: 'noo_my_examen', name: 'Noo my Examen', price: 123 },
    { id: 'cerberus', name: 'Cerberus', price: 131 },
    { id: 'cooki_and_milki', name: 'Cooki and Milki', price: 159 },
    { id: 'jolly_jolly_sahur', name: 'Jolly Jolly Sahur', price: 201 },
    { id: 'los_amigos_orig', name: 'Los Amigos', price: 241 },
    { id: 'rico_dinero', name: 'Rico Dinero', price: 290 },
    { id: 'quackini_snakini', name: 'Quackini Snakini', price: 291 },
    { id: 'steakini_fattini', name: 'Steakini Fattini', price: 340 },
    { id: 'la_casa_boo', name: 'La Casa Boo', price: 410 },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 640 },
    { id: 'la_breakfast', name: 'La Breakfast Combinasion', price: 921 }
];

const BRAINROT_MAP = new Map(BRAINROTS.map(b => [b.id, b]));

const CASES = {
    base_case: {
        id: 'base_case',
        name: 'Базовый кейс',
        price: 9,
        poolIds: ['la_grande', 'summer_base', 'taco_base', 'nuclearo', 'pot_of_gold_base', 'tang_tang', 'bunny_base', 'tictac_sahur']
    },
    autumn_case: {
        id: 'autumn_case',
        name: 'Осенний кейс',
        price: 49,
        poolIds: ['ventoliero', 'orcaledon', 'yes_my_examen', 'money_puggy', 'lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro']
    },
    money_case: {
        id: 'money_case',
        name: 'Денежный кейс',
        price: 99,
        poolIds: ['lavadarito', 'la_jolly_grande', 'garama', 'gold_gold_gold', 'boppin_bunny', 'burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus']
    },
    king_case: {
        id: 'king_case',
        name: 'Королевский кейс',
        price: 199,
        poolIds: ['burguro', 'celestial_pegasus', 'capitano_moby', 'los_amigos_new', 'noo_my_examen', 'cerberus', 'cooki_and_milki', 'jolly_jolly_sahur', 'los_amigos_orig', 'rico_dinero', 'quackini_snakini']
    }
};

const DEPOSIT_PRICES = {
    dep_garama: { name: 'Garama and Madundung', price: 51 },
    dep_cerberus: { name: 'Cerberus', price: 121 },
    dep_capitano: { name: 'Capitano Moby', price: 110 },
    dep_dragon: { name: 'Dragon Cannelloni', price: 950 }
};

const WITHDRAWABLE_IDS = new Set(['garama', 'burguro', 'cerberus', 'dragon_cannelloni']);

/* Хранилище (PostgreSQL при наличии DATABASE_URL + pg, иначе атомарный JSON-файл) */
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

let store = {
    users: {},
    deposits: [],
    withdrawals: [],
    promocodes: {},
    withdrawalsEnabled: true,
    consoleLogs: []
};

/* Трекер онлайна (userId -> timestamp последней активности) */
const onlineActivity = new Map();

function touchUserOnline(userId) {
    if (!userId) return;
    onlineActivity.set(String(userId), Date.now());
}

function getOnlineCount() {
    const cutoff = Date.now() - ONLINE_WINDOW_MS;
    let count = 0;
    for (const [uid, ts] of onlineActivity.entries()) {
        if (ts >= cutoff) count++;
        else onlineActivity.delete(uid);
    }
    return Math.max(1, count);
}

let pgPool = null;
if (Pool && DATABASE_URL) {
    pgPool = new Pool({
        connectionString: DATABASE_URL,
        ssl: DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false }
    });
}

function loadFileStore() {
    try {
        if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
        if (fs.existsSync(DB_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
            store = {
                users: parsed.users || {},
                deposits: Array.isArray(parsed.deposits) ? parsed.deposits : [],
                withdrawals: Array.isArray(parsed.withdrawals) ? parsed.withdrawals : [],
                promocodes: parsed.promocodes || {},
                withdrawalsEnabled: parsed.withdrawalsEnabled !== false,
                consoleLogs: Array.isArray(parsed.consoleLogs) ? parsed.consoleLogs : []
            };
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
            if (res.rows[0] && res.rows[0].v) {
                const v = res.rows[0].v;
                store = {
                    users: v.users || {},
                    deposits: Array.isArray(v.deposits) ? v.deposits : [],
                    withdrawals: Array.isArray(v.withdrawals) ? v.withdrawals : [],
                    promocodes: v.promocodes || {},
                    withdrawalsEnabled: v.withdrawalsEnabled !== false,
                    consoleLogs: Array.isArray(v.consoleLogs) ? v.consoleLogs : []
                };
            }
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

/* Очередь блокировки на пользователя против гонок запросов */
const userLocks = new Map();
function withUserLock(userKey, fn) {
    const prev = userLocks.get(userKey) || Promise.resolve();
    const next = prev.then(() => fn()).finally(() => {
        if (userLocks.get(userKey) === next) userLocks.delete(userKey);
    });
    userLocks.set(userKey, next);
    return next;
}

/* Проверка подписи Telegram WebApp initData */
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
        const dataCheckString = pairs.join('\n');

        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

        const a = Buffer.from(computedHash, 'hex');
        const b = Buffer.from(hash, 'hex');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

        const userStr = params.get('user');
        if (!userStr) return null;
        return JSON.parse(userStr);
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
            usedPromos: []
        };
        scheduleSave();
    } else {
        const u = store.users[idKey];
        if (tgUser.username !== undefined) u.username = tgUser.username || '';
        if (tgUser.first_name !== undefined) u.firstName = tgUser.first_name || u.firstName;
        if (tgUser.last_name !== undefined) u.lastName = tgUser.last_name || '';
        if (tgUser.photo_url) u.photoUrl = tgUser.photo_url;
        if (!Array.isArray(u.usedPromos)) u.usedPromos = [];
    }
    return store.users[idKey];
}

function isAdminUser(u) {
    if (!u) return false;
    if (ADMIN_TG_IDS.has(Number(u.id))) return true;
    const uname = String(u.username || '').trim().toLowerCase().replace(/^@/, '');
    return Boolean(uname && ADMIN_USERNAMES.has(uname));
}

function buildPublicState(u) {
    const isAdmin = isAdminUser(u);
    const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок';
    return {
        user: {
            id: u.id,
            username: u.username || '',
            fullName,
            photoUrl: u.photoUrl || ''
        },
        balance: Math.round(Number(u.balance) || 0),
        totalDeposited: Math.round(Number(u.totalDeposited) || 0),
        canWithdrawByDeposit: Number(u.totalDeposited || 0) >= MIN_DEPOSIT_FOR_WITHDRAW,
        inventory: u.inventory || [],
        bestDrop: u.bestDrop || null,
        tgBonusLastAt: Number(u.tgBonusLastAt) || 0,
        nickBonusLastAt: Number(u.nickBonusLastAt) || 0,
        bonusCooldownMs: BONUS_COOLDOWN_MS,
        isAdmin,
        withdrawalsEnabled: store.withdrawalsEnabled !== false,
        onlineCount: getOnlineCount(),
        consoleLogs: isAdmin ? store.consoleLogs.slice(-40) : []
    };
}

function authMiddleware(req, res, next) {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (!tgUser || !tgUser.id) {
        return res.status(401).json({ error: 'Откройте приложение внутри Telegram' });
    }
    touchUserOnline(tgUser.id);
    req.tgUser = tgUser;
    req.dbUser = getOrCreateUser(tgUser);
    next();
}

function adminMiddleware(req, res, next) {
    if (!isAdminUser(req.dbUser)) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }
    next();
}

/* Вызов Telegram Bot API */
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

async function notifyAdmins(text) {
    const notifiedIds = new Set();
    for (const id of ADMIN_TG_IDS) {
        if (id && !notifiedIds.has(id)) {
            notifiedIds.add(id);
            callTelegramApi('sendMessage', { chat_id: id, text });
        }
    }
    for (const u of Object.values(store.users)) {
        if (isAdminUser(u) && u.id && !notifiedIds.has(Number(u.id))) {
            notifiedIds.add(Number(u.id));
            callTelegramApi('sendMessage', { chat_id: Number(u.id), text });
        }
    }
}

async function checkChannelSubscription(userId) {
    const data = await callTelegramApi('getChatMember', {
        chat_id: BONUS_CHANNEL,
        user_id: Number(userId)
    });
    if (!data || !data.ok || !data.result) return false;
    const status = data.result.status;
    return status === 'member' || status === 'administrator' || status === 'creator';
}

/* Взвешенный дроп из кейса: шанс окупа ~31%, мин. дроп >= 35% цены кейса */
function rollCaseDrop(caseObj) {
    const minPrice = Math.floor(caseObj.price * 0.35);
    const pool = caseObj.poolIds
        .map(id => BRAINROT_MAP.get(id))
        .filter(b => b && b.price >= minPrice);

    if (pool.length === 0) return BRAINROTS[0];

    const cheap = pool.filter(b => b.price < caseObj.price);
    const profit = pool.filter(b => b.price >= caseObj.price);

    let bucket = pool;
    if (cheap.length > 0 && profit.length > 0) {
        bucket = Math.random() < 0.31 ? profit : cheap;
    }

    const weights = bucket.map(b => 1 / Math.pow(b.price, 1.35));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    for (let i = 0; i < bucket.length; i++) {
        r -= weights[i];
        if (r <= 0) return bucket[i];
    }
    return bucket[bucket.length - 1];
}

/* API маршруты */
app.get('/api/online', (req, res) => {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (tgUser && tgUser.id) touchUserOnline(tgUser.id);
    res.json({ onlineCount: getOnlineCount() });
});

app.get('/api/state', authMiddleware, (req, res) => {
    res.json(buildPublicState(req.dbUser));
});

/* Открытие платного кейса (1, 2, 3, 5, 10x) */
app.post('/api/cases/open', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const caseId = String(req.body.caseId || '');
        const count = Number(req.body.count);
        const allowedCounts = new Set([1, 2, 3, 5, 10]);

        const caseObj = CASES[caseId];
        if (!caseObj || !allowedCounts.has(count)) {
            return res.status(400).json({ error: 'Некорректные параметры кейса' });
        }

        if (u.inventory.length + count > 100) {
            return res.status(400).json({ error: 'Недостаточно места в инвентаре (макс. 100)' });
        }

        const totalCost = caseObj.price * count;
        if (u.balance < totalCost) {
            return res.status(400).json({ error: `Недостаточно монет (нужно ${totalCost} м.)` });
        }

        u.balance -= totalCost;
        const wonItems = [];

        for (let i = 0; i < count; i++) {
            const drop = rollCaseDrop(caseObj);
            const uid = crypto.randomBytes(6).toString('hex');
            u.inventory.push({ uid, brainrotId: drop.id, obtainedAt: Date.now() });
            wonItems.push({ uid, id: drop.id, name: drop.name, price: drop.price });
            if (!u.bestDrop || drop.price > u.bestDrop.price) {
                u.bestDrop = { id: drop.id, name: drop.name, price: drop.price };
            }
        }

        addLog(`@${u.username || u.id} открыл ${caseObj.name} x${count}`);
        scheduleSave();
        res.json({ ...buildPublicState(u), wonItems });
    });
});

/* Бонусные кейсы раз в 20 часов (ТГК @BrainrotAero и @BrainrotAero в имени) */
app.post('/api/cases/bonus', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), async () => {
        const type = String(req.body.type || '');
        const now = Date.now();

        if (type === 'tg_channel') {
            if (now - (u.tgBonusLastAt || 0) < BONUS_COOLDOWN_MS) {
                return res.status(400).json({ error: 'Кейс доступен раз в 20 часов' });
            }
            const subscribed = await checkChannelSubscription(u.id);
            if (!subscribed) {
                return res.status(400).json({ error: `Подпишитесь на канал ${BONUS_CHANNEL} для получения` });
            }
            const reward = 2 + crypto.randomInt(0, 4);
            u.balance += reward;
            u.tgBonusLastAt = now;
            addLog(`@${u.username || u.id} забрал ТГК кейс (+${reward} м.)`);
            scheduleSave();
            return res.json({ ...buildPublicState(u), reward });
        }

        if (type === 'tg_nickname') {
            if (now - (u.nickBonusLastAt || 0) < BONUS_COOLDOWN_MS) {
                return res.status(400).json({ error: 'Кейс доступен раз в 20 часов' });
            }
            const displayStr = `${req.tgUser.first_name || ''} ${req.tgUser.last_name || ''}`.toLowerCase();
            if (!displayStr.includes('@brainrotaero')) {
                return res.status(400).json({ error: 'Добавьте @BrainrotAero в имя профиля Telegram' });
            }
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

/* Апгрейдер: поддержка выбора до 3 предметов */
app.post('/api/upgrade/spin', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const rawUids = Array.isArray(req.body.sourceUids)
            ? req.body.sourceUids
            : (req.body.sourceUid ? [req.body.sourceUid] : []);

        const uniqueUids = Array.from(new Set(rawUids.map(x => String(x || '').trim()).filter(Boolean)));
        if (uniqueUids.length === 0 || uniqueUids.length > 3) {
            return res.status(400).json({ error: 'Выберите от 1 до 3 предметов для прокачки' });
        }

        const targetId = String(req.body.targetBrainrotId || '');
        const tgt = BRAINROT_MAP.get(targetId);
        if (!tgt) {
            return res.status(400).json({ error: 'Некорректная цель прокачки' });
        }

        const activeWithdrawUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') {
                (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
            }
        });

        let totalSrcPrice = 0;
        for (const uid of uniqueUids) {
            if (activeWithdrawUids.has(uid)) {
                return res.status(400).json({ error: 'Один из предметов находится в очереди на вывод' });
            }
            const entry = u.inventory.find(i => i.uid === uid);
            if (!entry) {
                return res.status(400).json({ error: 'Предмет не найден в инвентаре' });
            }
            const b = BRAINROT_MAP.get(entry.brainrotId);
            if (!b) {
                return res.status(400).json({ error: 'Неизвестный предмет в инвентаре' });
            }
            totalSrcPrice += b.price;
        }

        if (tgt.price <= totalSrcPrice) {
            return res.status(400).json({ error: 'Цель должна быть дороже суммы выбранных предметов' });
        }

        const rawChance = (totalSrcPrice / tgt.price) * RTP_FACTOR * 100;
        const chance = Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(rawChance.toFixed(2))));

        const roll = (crypto.randomInt(0, 1000000) / 10000);
        const isWin = roll < chance;

        const removeSet = new Set(uniqueUids);
        u.inventory = u.inventory.filter(i => !removeSet.has(i.uid));
        let newEntry = null;

        if (isWin) {
            newEntry = { uid: crypto.randomBytes(6).toString('hex'), brainrotId: tgt.id, obtainedAt: Date.now() };
            u.inventory.push(newEntry);
            if (!u.bestDrop || tgt.price > u.bestDrop.price) {
                u.bestDrop = { id: tgt.id, name: tgt.name, price: tgt.price };
            }
            addLog(`@${u.username || u.id} апгрейд УСПЕХ (${uniqueUids.length} шт. -> ${tgt.name}, ${chance}%)`);
        } else {
            addLog(`@${u.username || u.id} апгрейд НЕУДАЧА (${uniqueUids.length} шт. -> ${tgt.name}, ${chance}%)`);
        }

        scheduleSave();
        res.json({ ...buildPublicState(u), isWin, chance, newEntry });
    });
});

/* Продажа одного или нескольких предметов */
app.post('/api/inventory/sell', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const uids = Array.isArray(req.body.uids)
            ? req.body.uids.map(x => String(x || ''))
            : (req.body.uid ? [String(req.body.uid)] : []);

        const uniqueSet = new Set(uids.filter(Boolean));
        if (uniqueSet.size === 0) return res.status(400).json({ error: 'Предмет не выбран' });

        const activeWithdrawUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') {
                (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
            }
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
            if (w.status === 'queued' || w.status === 'waiting_trade') {
                (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
            }
        });

        let gain = 0;
        const kept = [];
        for (const entry of u.inventory) {
            if (activeWithdrawUids.has(entry.uid)) {
                kept.push(entry);
            } else {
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

/* Активация промокода игроком */
app.post('/api/promocodes/redeem', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        const rawCode = String(req.body.code || '').trim().toUpperCase();
        if (!rawCode || rawCode.length > 32) {
            return res.status(400).json({ error: 'Введите корректный промокод' });
        }

        const promo = store.promocodes[rawCode];
        if (!promo) {
            return res.status(404).json({ error: 'Промокод не найден' });
        }

        if ((promo.usedCount || 0) >= promo.maxActivations) {
            return res.status(400).json({ error: 'У промокода закончились активации' });
        }

        if (u.usedPromos.includes(rawCode)) {
            return res.status(400).json({ error: 'Вы уже активировали этот промокод' });
        }

        promo.usedCount = (promo.usedCount || 0) + 1;
        u.usedPromos.push(rawCode);
        u.balance += Number(promo.reward) || 0;

        addLog(`@${u.username || u.id} активировал промокод ${rawCode} (+${promo.reward} м.)`);
        scheduleSave();
        res.json({ ...buildPublicState(u), reward: promo.reward, code: rawCode });
    });
});

/* Пополнения */
app.post('/api/deposits', authMiddleware, (req, res) => {
    const u = req.dbUser;
    const robloxNick = String(req.body.robloxNick || '').trim().slice(0, 40);
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

    if (robloxNick.length < 3) {
        return res.status(400).json({ error: 'Ник в Roblox должен быть от 3 символов' });
    }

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

    if (totalQty === 0 || totalQty > 10) {
        return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
    }

    const dep = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        userId: u.id,
        username: u.username || String(u.id),
        robloxNick,
        items: cleanItems,
        totalCoins,
        status: 'pending',
        operatorTargetNick: '',
        cancelReason: '',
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

/* Выводы */
function recomputeWithdrawPositions() {
    let pos = 1;
    for (const w of store.withdrawals) {
        if (w.status === 'queued' || w.status === 'waiting_trade') {
            w.position = pos++;
        } else {
            w.position = null;
        }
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
        queueLength,
        onlineCount: getOnlineCount()
    });
});

app.post('/api/withdrawals', authMiddleware, (req, res) => {
    const u = req.dbUser;
    return withUserLock(String(u.id), () => {
        if (store.withdrawalsEnabled === false) {
            return res.status(400).json({ error: 'Выводы временно закрыты' });
        }
        if (Number(u.totalDeposited || 0) < MIN_DEPOSIT_FOR_WITHDRAW) {
            return res.status(400).json({ error: `Требуется пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
        }

        const robloxNick = String(req.body.robloxNick || '').trim().slice(0, 40);
        if (robloxNick.length < 3) {
            return res.status(400).json({ error: 'Ник в Roblox должен быть от 3 символов' });
        }

        const activeUids = new Set();
        store.withdrawals.forEach(w => {
            if (w.status === 'queued' || w.status === 'waiting_trade') {
                (w.items || []).forEach(it => activeUids.add(it.uid));
            }
        });

        const reqItems = Array.isArray(req.body.items) ? req.body.items : [];
        const verifiedItems = [];

        for (const it of reqItems) {
            const uid = String(it.uid || '');
            if (!uid || activeUids.has(uid)) continue;
            const entry = u.inventory.find(x => x.uid === uid);
            if (!entry) continue;
            const b = BRAINROT_MAP.get(entry.brainrotId);
            if (!b || !WITHDRAWABLE_IDS.has(b.id)) continue;
            verifiedItems.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
        }

        if (verifiedItems.length === 0) {
            return res.status(400).json({ error: 'Нет доступных для вывода предметов' });
        }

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

/* Админ-маршруты */
app.post('/api/admin/give-coins', authMiddleware, adminMiddleware, (req, res) => {
    const amount = Math.floor(Number(req.body.amount) || 0);
    const asDepositQuota = Boolean(req.body.asDepositQuota);
    if (amount <= 0 || amount > 100000) return res.status(400).json({ error: 'Неверная сумма' });

    const u = req.dbUser;
    u.balance += amount;
    if (asDepositQuota) u.totalDeposited = (Number(u.totalDeposited) || 0) + amount;
    addLog(`Админ @${u.username || u.id} начислил себе +${amount} м.`);
    scheduleSave();
    res.json(buildPublicState(u));
});

app.post('/api/admin/give-item', authMiddleware, adminMiddleware, (req, res) => {
    const b = BRAINROT_MAP.get(String(req.body.brainrotId || ''));
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });
    const u = req.dbUser;
    u.inventory.push({ uid: crypto.randomBytes(6).toString('hex'), brainrotId: b.id, obtainedAt: Date.now() });
    addLog(`Админ @${u.username || u.id} выдал себе ${b.name}`);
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

    if (code.length < 2 || code.length > 24) {
        return res.status(400).json({ error: 'Название промокода: от 2 до 24 латинских символов/цифр' });
    }
    if (maxActivations < 1 || maxActivations > 100000) {
        return res.status(400).json({ error: 'Количество активаций: от 1 до 100 000' });
    }
    if (reward < 1 || reward > 100000) {
        return res.status(400).json({ error: 'Награда: от 1 до 100 000 монет' });
    }

    store.promocodes[code] = {
        code,
        maxActivations,
        usedCount: 0,
        reward,
        createdAt: Date.now()
    };

    addLog(`Админ @${req.dbUser.username || req.dbUser.id} создал промокод ${code} (${reward} м., ${maxActivations} акт.)`);
    scheduleSave();
    res.json({ promocodes: Object.values(store.promocodes) });
});

app.post('/api/admin/promocodes/delete', authMiddleware, adminMiddleware, (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase();
    delete store.promocodes[code];
    scheduleSave();
    res.json({ promocodes: Object.values(store.promocodes) });
});

app.get('/api/admin/deposits', authMiddleware, adminMiddleware, (req, res) => {
    res.json({ deposits: store.deposits });
});

app.post('/api/admin/deposits/assign', authMiddleware, adminMiddleware, (req, res) => {
    const dep = store.deposits.find(d => d.id === String(req.body.depositId || ''));
    const targetNick = String(req.body.targetNick || '').trim().slice(0, 40);
    if (!dep || dep.status !== 'pending' || !targetNick) {
        return res.status(400).json({ error: 'Заявка недоступна или некорректный ник' });
    }
    dep.operatorTargetNick = targetNick;
    addLog(`Админ @${req.dbUser.username || req.dbUser.id} назначил ник ${targetNick} для пополнения #${dep.id}`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/api/admin/deposits/complete', authMiddleware, adminMiddleware, (req, res) => {
    const dep = store.deposits.find(d => d.id === String(req.body.depositId || ''));
    if (!dep || dep.status !== 'pending') {
        return res.status(400).json({ error: 'Заявка уже обработана или не найдена' });
    }

    dep.status = 'completed';
    const user = store.users[String(dep.userId)];
    if (user) {
        user.balance += dep.totalCoins;
        user.totalDeposited = (Number(user.totalDeposited) || 0) + dep.totalCoins;
    }
    addLog(`Админ @${req.dbUser.username || req.dbUser.id} подтвердил пополнение #${dep.id} (+${dep.totalCoins} м.)`);
    scheduleSave();
    res.json({ ok: true });
});

app.post('/api/admin/deposits/cancel', authMiddleware, adminMiddleware, (req, res) => {
    const dep = store.deposits.find(d => d.id === String(req.body.depositId || ''));
    if (!dep || dep.status !== 'pending') {
        return res.status(400).json({ error: 'Заявка уже обработана или не найдена' });
    }

    const reason = String(req.body.reason || '').trim().slice(0, 120);
    dep.status = 'cancelled';
    dep.cancelReason = reason;
    addLog(`Админ @${req.dbUser.username || req.dbUser.id} отменил пополнение #${dep.id}${reason ? ` (${reason})` : ''}`);
    scheduleSave();

    if (dep.userId) {
        callTelegramApi('sendMessage', {
            chat_id: Number(dep.userId),
            text: `Ваша заявка на пополнение #${dep.id} была отклонена.${reason ? `\nПричина: ${reason}` : ''}`
        });
    }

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

/* Telegram Webhook */
app.post('/telegram/webhook', async (req, res) => {
    if (WEBHOOK_SECRET) {
        const headerToken = req.headers['x-telegram-bot-api-secret-token'];
        if (headerToken !== WEBHOOK_SECRET) return res.sendStatus(403);
    }
    res.sendStatus(200);

    const msg = req.body && req.body.message;
    if (!msg || !msg.chat || !msg.text) return;

    if (msg.text.startsWith('/start')) {
        await callTelegramApi('sendMessage', {
            chat_id: msg.chat.id,
            text: 'Добро пожаловать в BrainAero! Открывайте кейсы и прокачивайте брейнротов.',
            reply_markup: {
                inline_keyboard: [[{ text: 'Открыть BrainAero', web_app: { url: WEBAPP_URL } }]]
            }
        });
    }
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
