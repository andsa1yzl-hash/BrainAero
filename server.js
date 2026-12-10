// Aero Upgrader — Telegram WebApp & Bot Backend Server (Hardened)
// Запуск: BOT_TOKEN=ваш_токен_бота WEBAPP_URL=https://ваш-домен.com node server.js

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const WEBAPP_URL = process.env.WEBAPP_URL || `http://localhost:${PORT}`;
const ADMIN_USERNAME = 'Saintezz7';
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '';
const DB_FILE = path.join(__dirname, 'database.json');
const BANNER_URL = 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/bannner.png';
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const INIT_DATA_MAX_AGE_SEC = 86400; // 24 часа

const WITHDRAW_ALLOWED_NAMES = new Set([
    'Garama and Madundung',
    'Burguro and Fryuro',
    'Cerberus',
    'Dragon Cannelloni'
]);

const ALLOWED_ORIGINS = new Set([
    WEBAPP_URL.replace(/\/+$/, ''),
    'https://brainaero.onrender.com'
].filter(Boolean));

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

// Ограничение CORS
app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.has(origin)) {
        res.header('Access-Control-Allow-Origin', origin);
        res.header('Vary', 'Origin');
    }
    res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, x-telegram-username, x-telegram-init-data');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});

// Простой rate limiter в памяти
const rateBuckets = new Map();
function createRateLimiter(windowMs, maxRequests) {
    return (req, res, next) => {
        const ip = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
        const key = `${req.path}:${ip}`;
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

app.use('/api/', createRateLimiter(15000, 45));
app.use('/telegram/webhook', createRateLimiter(10000, 30));

app.use(express.static(__dirname, {
    index: false,
    dotfiles: 'deny'
}));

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
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                url: webhookUrl,
                allowed_updates: ['message']
            })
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

function loadDB() {
    try {
        if (fs.existsSync(DB_FILE)) {
            const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
            if (!db.users || typeof db.users !== 'object') db.users = {};
            if (!db.botUsers || typeof db.botUsers !== 'object') db.botUsers = {};
            if (!Array.isArray(db.deposits)) db.deposits = [];
            if (!Array.isArray(db.withdrawQueue)) db.withdrawQueue = [];
            if (typeof db.withdrawalsEnabled !== 'boolean') db.withdrawalsEnabled = false;
            return db;
        }
    } catch (e) {
        console.error('Ошибка чтения database.json:', e);
    }
    return {
        users: {},
        botUsers: {},
        deposits: [],
        withdrawQueue: [],
        withdrawalsEnabled: false
    };
}

let writeQueue = Promise.resolve();
function saveDB(db) {
    const serialized = JSON.stringify(db, null, 2);
    writeQueue = writeQueue.then(() => {
        const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
        fs.writeFileSync(tmpFile, serialized, 'utf8');
        fs.renameSync(tmpFile, DB_FILE);
    }).catch((e) => {
        console.error('Ошибка записи database.json:', e);
    });
}

// Строгая проверка подписи initData + проверка auth_date
function verifyTelegramWebAppData(initData) {
    if (!BOT_TOKEN || !initData || typeof initData !== 'string') return null;
    try {
        const urlParams = new URLSearchParams(initData);
        const hash = urlParams.get('hash');
        const authDateStr = urlParams.get('auth_date');
        if (!hash || !authDateStr) return null;

        const authDate = Number(authDateStr);
        const nowSec = Math.floor(Date.now() / 1000);
        if (!Number.isFinite(authDate) || authDate <= 0 || nowSec - authDate > INIT_DATA_MAX_AGE_SEC) {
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
    } catch (e) {
        return null;
    }
}

// Возвращает подтверждённого пользователя только из валидного initData
function resolveVerifiedUser(req) {
    const initData = req.headers['x-telegram-init-data'] || '';
    const verifiedUser = verifyTelegramWebAppData(initData);
    if (!verifiedUser) return null;

    const cleanUsername = String(verifiedUser.username || '').replace(/^@/, '').trim();
    const tgId = verifiedUser.id ? String(verifiedUser.id) : '';
    const fallbackName = cleanUsername || (tgId ? `tg_${tgId}` : '');
    if (!fallbackName) return null;

    return {
        id: tgId,
        username: cleanUsername,
        identityKey: cleanUsername ? cleanUsername.toLowerCase() : `id:${tgId}`,
        displayName: cleanUsername || fallbackName
    };
}

function isAdminIdentity(identity) {
    if (!identity) return false;
    return String(identity.username || '').toLowerCase() === ADMIN_USERNAME.toLowerCase();
}

function sanitizeRobloxNick(nick) {
    const clean = String(nick || '').trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(clean)) {
        return null;
    }
    return clean;
}

function getUserCompletedDepositsTotal(db, identityKey, username = '') {
    const keys = new Set([String(identityKey || '').toLowerCase()]);
    if (username) keys.add(String(username).replace(/^@/, '').toLowerCase());

    const userRecord = db.users && db.users[identityKey];
    const storedTotal = userRecord && typeof userRecord.totalDeposited === 'number' ? userRecord.totalDeposited : 0;

    const completedFromHistory = (db.deposits || [])
        .filter(d => {
            if (!d || d.status !== 'completed') return false;
            const dKey = String(d.identityKey || '').toLowerCase();
            const dUser = String(d.username || '').replace(/^@/, '').toLowerCase();
            return (dKey && keys.has(dKey)) || (dUser && keys.has(dUser));
        })
        .reduce((sum, d) => sum + Math.max(0, Number(d.totalCoins) || 0), 0);

    return Math.max(storedTotal, completedFromHistory);
}

function hasQualifyingDeposit(db, identity) {
    if (!identity) return false;
    if (isAdminIdentity(identity)) return true;

    const keys = new Set([String(identity.identityKey || '').toLowerCase()]);
    if (identity.username) keys.add(String(identity.username).replace(/^@/, '').toLowerCase());

    const completedList = (db.deposits || []).filter(d => {
        if (!d || d.status !== 'completed') return false;
        const dKey = String(d.identityKey || '').toLowerCase();
        const dUser = String(d.username || '').replace(/^@/, '').toLowerCase();
        return (dKey && keys.has(dKey)) || (dUser && keys.has(dUser));
    });

    const hasSingle41 = completedList.some(d => (Number(d.totalCoins) || 0) >= MIN_DEPOSIT_FOR_WITHDRAW);
    const totalDeposited = getUserCompletedDepositsTotal(db, identity.identityKey, identity.username);

    return hasSingle41 || totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW;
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
        if (u && u.username && u.username.toLowerCase() === ADMIN_USERNAME.toLowerCase()) {
            return u.chatId;
        }
    }
    return null;
}

function findPlayerChatId(db, identityOrUsername) {
    if (!identityOrUsername) return null;
    const raw = typeof identityOrUsername === 'string'
        ? identityOrUsername.replace(/^@/, '').toLowerCase()
        : String(identityOrUsername.identityKey || identityOrUsername.username || '').replace(/^@/, '').toLowerCase();

    if (db.botUsers[raw] && db.botUsers[raw].chatId) {
        return db.botUsers[raw].chatId;
    }
    for (const key of Object.keys(db.botUsers)) {
        const u = db.botUsers[key];
        if (u && ((u.username && u.username.toLowerCase() === raw) || (u.tgId && String(u.tgId) === raw))) {
            return u.chatId;
        }
    }
    return null;
}

function getActiveWithdrawQueue(db) {
    return (db.withdrawQueue || []).filter(w => w && (w.status === 'queued' || w.status === 'waiting_trade'));
}

function normalizeWithdrawItems(body) {
    if (Array.isArray(body.items) && body.items.length > 0) {
        return body.items.slice(0, 20).map(it => ({
            uid: String(it.uid || ''),
            brainrotId: String(it.brainrotId || ''),
            name: String(it.name || it.brainrotName || '').trim(),
            price: Math.max(0, Math.round(Number(it.price || it.brainrotPrice) || 0)),
            img: String(it.img || it.brainrotImg || '')
        }));
    }
    if (body.brainrotName || body.brainrotId) {
        return [{
            uid: String(body.uid || ''),
            brainrotId: String(body.brainrotId || ''),
            name: String(body.brainrotName || '').trim(),
            price: Math.max(0, Math.round(Number(body.brainrotPrice) || 0)),
            img: String(body.brainrotImg || '')
        }];
    }
    return [];
}

function ensureUserRecord(db, identity) {
    const key = identity.identityKey;
    if (!db.users[key]) {
        db.users[key] = {
            username: identity.username || '',
            tgId: identity.id || '',
            balance: 1000,
            totalDeposited: 0,
            inventory: [],
            consoleLogs: [],
            updatedAt: new Date().toISOString()
        };
    } else {
        if (identity.username) db.users[key].username = identity.username;
        if (identity.id) db.users[key].tgId = identity.id;
    }
    return db.users[key];
}

// --- API получения состояния игрока ---
app.get('/api/state', (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Требуется действующий Telegram initData' });
    }

    const db = loadDB();
    const userRec = ensureUserRecord(db, identity);
    saveDB(db);

    const totalDeposited = getUserCompletedDepositsTotal(db, identity.identityKey, identity.username);
    const canWithdrawByDeposit = hasQualifyingDeposit(db, identity);

    res.json({
        ...userRec,
        username: identity.displayName,
        totalDeposited,
        canWithdrawByDeposit,
        isAdmin: isAdminIdentity(identity),
        withdrawalsEnabled: Boolean(db.withdrawalsEnabled)
    });
});

// --- API синхронизации состояния (баланс и инвентарь защищены от подделки) ---
app.post('/api/sync', (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Требуется действующий Telegram initData' });
    }

    const { action, consoleLogs } = req.body || {};
    const db = loadDB();
    const isAdmin = isAdminIdentity(identity);

    if (String(action || '').startsWith('admin_') && !isAdmin) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }

    const userRec = ensureUserRecord(db, identity);
    if (Array.isArray(consoleLogs)) {
        userRec.consoleLogs = consoleLogs
            .filter(line => typeof line === 'string')
            .slice(-100)
            .map(line => line.slice(0, 240));
    }
    userRec.updatedAt = new Date().toISOString();
    saveDB(db);

    const totalDeposited = getUserCompletedDepositsTotal(db, identity.identityKey, identity.username);
    res.json({
        ok: true,
        balance: userRec.balance,
        inventory: userRec.inventory,
        totalDeposited,
        canWithdrawByDeposit: hasQualifyingDeposit(db, identity),
        isAdmin,
        withdrawalsEnabled: Boolean(db.withdrawalsEnabled)
    });
});

// =========================================================================
// СИСТЕМА ПОПОЛНЕНИЙ
// =========================================================================

app.post('/api/deposits', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Требуется действующий Telegram initData' });
    }

    const { robloxNick, items, totalCoins } = req.body || {};
    const cleanNick = sanitizeRobloxNick(robloxNick);
    if (!cleanNick) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox (3-20 символов: латиница, цифры, _)' });
    }
    if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
        return res.status(400).json({ error: 'Выберите предметы для пополнения' });
    }

    const safeItems = items.map(i => ({
        name: String(i.name || '').slice(0, 80),
        qty: Math.max(1, Math.min(50, Math.round(Number(i.qty) || 1)))
    }));

    const db = loadDB();
    ensureUserRecord(db, identity);

    const deposit = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        identityKey: identity.identityKey,
        username: identity.displayName,
        robloxNick: cleanNick,
        items: safeItems,
        totalCoins: Math.max(1, Math.min(1000000, Math.round(Number(totalCoins) || 0))),
        status: 'pending_operator',
        operatorTargetNick: '',
        tradeExpiresAt: null,
        createdAt: new Date().toISOString()
    };

    db.deposits.unshift(deposit);
    if (db.deposits.length > 200) db.deposits = db.deposits.slice(0, 200);
    saveDB(db);

    const adminChatId = findAdminChatId(db);
    if (adminChatId) {
        const lines = safeItems.map(i => `*x${i.qty} ${i.name}`).join('\n');
        const msg =
            `Новая заявка на пополнение\n` +
            `${lines}\n` +
            `Ник: ${cleanNick}\n` +
            `Напишите юзернейм на который игрок должен отправить трейд`;
        await sendTelegramMessage(adminChatId, msg);
    }

    res.json({ ok: true, deposit });
});

app.get('/api/deposits/my', (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Требуется действующий Telegram initData' });
    }

    const id = String(req.query.id || '').trim();
    if (!id) return res.json({ deposit: null });
    const db = loadDB();
    const deposit = db.deposits.find(d => d.id === id && d.identityKey === identity.identityKey) || null;
    res.json({ deposit });
});

app.get('/api/admin/deposits', (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }
        const db = loadDB();
        res.json({ ok: true, deposits: db.deposits || [] });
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

        const db = loadDB();
        const dep = db.deposits.find(d => d.id === depositId);
        if (!dep) {
            return res.status(404).json({ error: 'Заявка не найдена' });
        }

        dep.operatorTargetNick = cleanTarget;
        dep.status = 'waiting_trade';
        dep.tradeExpiresAt = Date.now() + 5 * 60 * 1000;
        saveDB(db);

        const playerChatId = findPlayerChatId(db, dep.identityKey || dep.username);
        if (playerChatId) {
            await sendTelegramMessage(
                playerChatId,
                `У вас есть 5 минут чтобы отправить трейд на аккаунт ${cleanTarget}`
            );
        }

        res.json({ ok: true, deposit: dep });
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

        const { depositId } = req.body || {};
        if (!depositId) {
            return res.status(400).json({ error: 'Не передан ID заявки' });
        }

        const db = loadDB();
        const dep = db.deposits.find(d => d.id === depositId);
        if (!dep) {
            return res.status(404).json({ error: 'Заявка не найдена' });
        }

        if (dep.status !== 'completed') {
            dep.status = 'completed';
            dep.completedAt = new Date().toISOString();

            const userKey = String(dep.identityKey || dep.username || '').toLowerCase();
            if (userKey) {
                if (!db.users[userKey]) {
                    db.users[userKey] = {
                        username: dep.username,
                        balance: 1000,
                        totalDeposited: 0,
                        inventory: [],
                        consoleLogs: [],
                        updatedAt: new Date().toISOString()
                    };
                }
                const coins = Math.max(0, Math.round(Number(dep.totalCoins) || 0));
                db.users[userKey].balance = Math.max(0, Math.round(Number(db.users[userKey].balance) || 0)) + coins;
                db.users[userKey].totalDeposited = Math.max(0, Math.round(Number(db.users[userKey].totalDeposited) || 0)) + coins;
                db.users[userKey].updatedAt = new Date().toISOString();
            }

            saveDB(db);

            const playerChatId = findPlayerChatId(db, dep.identityKey || dep.username);
            if (playerChatId) {
                await sendTelegramMessage(
                    playerChatId,
                    `Пополнение успешно! На ваш баланс начислено ${dep.totalCoins} монет.`
                );
            }
        }

        res.json({ ok: true, deposit: dep });
    } catch (err) {
        console.error('Ошибка /api/admin/deposits/complete:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// СИСТЕМА ВЫВОДОВ И ОЧЕРЕДИ
// =========================================================================

app.get('/api/withdrawals/status', (req, res) => {
    const identity = resolveVerifiedUser(req);
    const db = loadDB();
    const activeQueue = getActiveWithdrawQueue(db);

    let myRequests = [];
    if (identity) {
        myRequests = (db.withdrawQueue || [])
            .filter(w => {
                const sameKey = w.identityKey && w.identityKey === identity.identityKey;
                const sameUser = identity.username && String(w.username || '').replace(/^@/, '').toLowerCase() === identity.username.toLowerCase();
                return sameKey || sameUser;
            })
            .map(w => {
                const posIdx = activeQueue.findIndex(a => a.id === w.id);
                return {
                    ...w,
                    position: posIdx !== -1 ? posIdx + 1 : null
                };
            });
    }

    res.json({
        ok: true,
        withdrawalsEnabled: Boolean(db.withdrawalsEnabled),
        canWithdrawByDeposit: identity ? hasQualifyingDeposit(db, identity) : false,
        totalDeposited: identity ? getUserCompletedDepositsTotal(db, identity.identityKey, identity.username) : 0,
        minDepositRequired: MIN_DEPOSIT_FOR_WITHDRAW,
        queueLength: activeQueue.length,
        myRequests
    });
});

app.post('/api/withdrawals', async (req, res) => {
    const identity = resolveVerifiedUser(req);
    if (!identity) {
        return res.status(401).json({ error: 'Требуется действующий Telegram initData' });
    }

    const { robloxNick } = req.body || {};
    const cleanNick = sanitizeRobloxNick(robloxNick);
    const items = normalizeWithdrawItems(req.body || {});

    const db = loadDB();

    if (!db.withdrawalsEnabled) {
        return res.status(403).json({ error: 'Выводы сейчас закрыты администратором' });
    }
    if (!hasQualifyingDeposit(db, identity)) {
        return res.status(403).json({
            error: `Вывод доступен только после пополнения баланса от ${MIN_DEPOSIT_FOR_WITHDRAW} монет`
        });
    }
    if (!cleanNick) {
        return res.status(400).json({ error: 'Некорректный ник в Roblox (3-20 символов: латиница, цифры, _)' });
    }
    if (items.length === 0) {
        return res.status(400).json({ error: 'Выберите хотя бы один предмет для вывода' });
    }

    for (const it of items) {
        if (!WITHDRAW_ALLOWED_NAMES.has(it.name)) {
            return res.status(400).json({
                error: 'Вывод доступен только для: Garama and Madundung, Burguro and Fryuro, Cerberus, Dragon Cannelloni'
            });
        }
    }

    const activeUids = new Set();
    getActiveWithdrawQueue(db).forEach(w => {
        if (w.uid) activeUids.add(String(w.uid));
        if (Array.isArray(w.items)) {
            w.items.forEach(sub => {
                if (sub.uid) activeUids.add(String(sub.uid));
            });
        }
    });

    for (const it of items) {
        if (it.uid && activeUids.has(String(it.uid))) {
            return res.status(400).json({ error: `Предмет ${it.name} уже находится в очереди на вывод` });
        }
    }

    const totalPrice = items.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
    const summaryTitle = items.length === 1
        ? items[0].name
        : `${items[0].name} и ещё ${items.length - 1}`;

    const request = {
        id: crypto.randomBytes(3).toString('hex').toUpperCase(),
        identityKey: identity.identityKey,
        username: identity.displayName,
        robloxNick: cleanNick,
        uid: items[0].uid || '',
        brainrotId: items[0].brainrotId || '',
        brainrotName: summaryTitle,
        brainrotPrice: totalPrice,
        brainrotImg: items[0].img || '',
        items,
        status: 'queued',
        operatorTargetNick: '',
        tradeExpiresAt: null,
        createdAt: new Date().toISOString()
    };

    db.withdrawQueue.push(request);
    if (db.withdrawQueue.length > 300) {
        db.withdrawQueue = db.withdrawQueue.slice(-300);
    }
    saveDB(db);

    const activeQueue = getActiveWithdrawQueue(db);
    const position = activeQueue.findIndex(w => w.id === request.id) + 1;

    const adminChatId = findAdminChatId(db);
    if (adminChatId) {
        const itemsLines = items.map(i => `- ${i.name} (${i.price} м.)`).join('\n');
        const msg =
            `Новая заявка на вывод #${request.id}\n` +
            `Предметы (${items.length}):\n${itemsLines}\n` +
            `Игрок: @${identity.displayName} | Roblox: ${cleanNick}\n` +
            `Позиция в очереди: #${position}`;
        await sendTelegramMessage(adminChatId, msg);
    }

    res.json({
        ok: true,
        request: {
            ...request,
            position
        },
        queueLength: activeQueue.length
    });
});

app.get('/api/admin/withdrawals', (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }
        const db = loadDB();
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

        res.json({
            ok: true,
            withdrawalsEnabled: Boolean(db.withdrawalsEnabled),
            queueLength: activeQueue.length,
            queue: activeQueue,
            history
        });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/admin/withdrawals/toggle', (req, res) => {
    try {
        const identity = resolveVerifiedUser(req);
        if (!isAdminIdentity(identity)) {
            return res.status(403).json({ error: 'Доступ запрещён' });
        }
        const db = loadDB();
        const { enabled } = req.body || {};
        db.withdrawalsEnabled = typeof enabled === 'boolean' ? enabled : !db.withdrawalsEnabled;
        saveDB(db);

        res.json({
            ok: true,
            withdrawalsEnabled: db.withdrawalsEnabled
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

        const db = loadDB();
        const item = (db.withdrawQueue || []).find(w => w.id === withdrawId);
        if (!item) {
            return res.status(404).json({ error: 'Заявка на вывод не найдена' });
        }

        item.operatorTargetNick = cleanTarget;
        item.status = 'waiting_trade';
        item.tradeExpiresAt = Date.now() + 5 * 60 * 1000;
        saveDB(db);

        const playerChatId = findPlayerChatId(db, item.identityKey || item.username);
        if (playerChatId) {
            await sendTelegramMessage(
                playerChatId,
                `Назначен ник на вывод: ${cleanTarget}\nКинь заявку чтобы вывести браинрота в роблокс`
            );
        }

        res.json({ ok: true, item });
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

        const db = loadDB();
        const item = (db.withdrawQueue || []).find(w => w.id === withdrawId);
        if (!item) {
            return res.status(404).json({ error: 'Заявка на вывод не найдена' });
        }

        if (item.status !== 'completed') {
            item.status = 'completed';
            item.completedAt = new Date().toISOString();

            const itemsToRemove = Array.isArray(item.items) && item.items.length > 0
                ? item.items
                : [{ uid: item.uid, brainrotId: item.brainrotId, name: item.brainrotName }];

            const userKey = String(item.identityKey || item.username || '').replace(/^@/, '').toLowerCase();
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

            saveDB(db);

            const playerChatId = findPlayerChatId(db, item.identityKey || item.username);
            if (playerChatId) {
                await sendTelegramMessage(
                    playerChatId,
                    `Вывод (${item.brainrotName}) успешно завершён.`
                );
            }

            const remainingQueue = getActiveWithdrawQueue(db);
            if (remainingQueue.length > 0) {
                const nextPlayer = remainingQueue[0];
                const nextChatId = findPlayerChatId(db, nextPlayer.identityKey || nextPlayer.username);
                if (nextChatId && nextPlayer.status === 'queued') {
                    await sendTelegramMessage(
                        nextChatId,
                        `Очередь сдвинулась: вы следующий (#1) на вывод (${nextPlayer.brainrotName}). Ожидайте ник для трейда.`
                    );
                }
            }
        }

        res.json({ ok: true, item });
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

        const db = loadDB();
        const item = (db.withdrawQueue || []).find(w => w.id === withdrawId);
        if (!item) {
            return res.status(404).json({ error: 'Заявка на вывод не найдена' });
        }

        if (item.status === 'queued' || item.status === 'waiting_trade') {
            item.status = 'cancelled';
            item.cancelledAt = new Date().toISOString();
            saveDB(db);

            const playerChatId = findPlayerChatId(db, item.identityKey || item.username);
            if (playerChatId) {
                const safeReason = String(reason || '').replace(/[\r\n]+/g, ' ').slice(0, 120);
                const note = safeReason ? ` Причина: ${safeReason}` : ' Время ожидания истекло или заявка отменена оператором.';
                await sendTelegramMessage(
                    playerChatId,
                    `Заявка на вывод (${item.brainrotName}) отменена.${note} Предметы остаются в вашем инвентаре.`
                );
            }
        }

        res.json({ ok: true, item });
    } catch (err) {
        console.error('Ошибка /api/admin/withdrawals/cancel:', err);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// =========================================================================
// WEBHOOK ДЛЯ TELEGRAM-БОТА
// =========================================================================
app.post('/telegram/webhook', async (req, res) => {
    res.sendStatus(200);
    if (!BOT_TOKEN) return;

    const update = req.body;
    const message = update && update.message;
    if (!message || !message.chat) return;

    const chatId = message.chat.id;
    const text = message.text || '';
    const from = message.from || {};
    const tgUsername = from.username || '';
    const tgId = from.id ? String(from.id) : '';
    const displayName = tgUsername ? `@${tgUsername}` : (from.first_name || 'без_username');

    const dbPre = loadDB();
    const botKey = tgUsername ? tgUsername.toLowerCase() : (tgId ? `id:${tgId}` : '');
    if (botKey) {
        if (!dbPre.botUsers[botKey]) {
            dbPre.botUsers[botKey] = { username: tgUsername, tgId, chatId };
        } else {
            dbPre.botUsers[botKey].chatId = chatId;
            if (tgId) dbPre.botUsers[botKey].tgId = tgId;
        }
        saveDB(dbPre);
    }

    if (text.startsWith('/start')) {
        const db = loadDB();
        let isNew = false;

        if (botKey) {
            if (!db.botUsers[botKey] || !db.botUsers[botKey].startedAt) {
                isNew = true;
            }
            db.botUsers[botKey] = {
                username: tgUsername,
                tgId,
                chatId,
                startedAt: (db.botUsers[botKey] && db.botUsers[botKey].startedAt) || new Date().toISOString()
            };
            saveDB(db);
        }

        const totalUsers = Object.keys(db.botUsers).filter(k => db.botUsers[k].startedAt).length;

        const adminChatId = findAdminChatId(db);
        const isSelfAdmin = tgUsername && tgUsername.toLowerCase() === ADMIN_USERNAME.toLowerCase();
        if (adminChatId && !isSelfAdmin) {
            const note = isNew ? 'первый раз зашёл' : 'повторно зашёл';
            await sendTelegramMessage(
                adminChatId,
                `зашел ${displayName}\n${note}\nчеловек всего: ${totalUsers}`
            );
        }

        try {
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
                                web_app: { url: WEBAPP_URL }
                            }
                        ]]
                    }
                })
            });
        } catch (e) {
            console.error('Ошибка отправки баннера в Telegram:', e);
        }
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`Aero Upgrader server запущен на порту ${PORT}`);
    console.log(`Администратор панели: @${ADMIN_USERNAME}`);
    if (!ADMIN_CHAT_ID) {
        console.log('ADMIN_CHAT_ID не задан — админ получит уведомления после того, как сам напишет боту /start');
    }
    setupTelegramWebhook();
});
