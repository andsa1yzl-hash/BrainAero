// Aero Upgrader — Telegram WebApp & Bot Backend Server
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

const WITHDRAW_ALLOWED_NAMES = new Set([
    'Garama and Madundung',
    'Burguro and Fryuro',
    'Cerberus',
    'Dragon Cannelloni'
]);

app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, x-telegram-username, x-telegram-init-data');
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});
app.use(express.static(__dirname));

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

function saveDB(db) {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
    } catch (e) {
        console.error('Ошибка записи database.json:', e);
    }
}

function verifyTelegramWebAppData(initData) {
    if (!BOT_TOKEN || !initData) return null;
    try {
        const urlParams = new URLSearchParams(initData);
        const hash = urlParams.get('hash');
        if (!hash) return null;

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

        if (calculatedHash !== hash) return null;

        const userRaw = urlParams.get('user');
        return userRaw ? JSON.parse(userRaw) : null;
    } catch (e) {
        return null;
    }
}

function resolveUsername(req) {
    const initData = req.headers['x-telegram-init-data'] || '';
    const verifiedUser = verifyTelegramWebAppData(initData);
    if (verifiedUser && verifiedUser.username) {
        return String(verifiedUser.username).replace(/^@/, '').trim();
    }
    const headerUser = req.headers['x-telegram-username'] || '';
    if (headerUser) {
        return String(headerUser).replace(/^@/, '').trim();
    }
    const queryUser = (req.query && req.query.username) || '';
    if (queryUser) {
        return String(queryUser).replace(/^@/, '').trim();
    }
    const bodyUser = (req.body && req.body.username) || '';
    return String(bodyUser).replace(/^@/, '').trim();
}

function isAdminUser(username) {
    return String(username || '').toLowerCase() === ADMIN_USERNAME.toLowerCase();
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

function findPlayerChatId(db, username) {
    if (!username) return null;
    const key = String(username).replace(/^@/, '').toLowerCase();
    if (db.botUsers[key] && db.botUsers[key].chatId) {
        return db.botUsers[key].chatId;
    }
    return null;
}

function getActiveWithdrawQueue(db) {
    return (db.withdrawQueue || []).filter(w => w && (w.status === 'queued' || w.status === 'waiting_trade'));
}

function normalizeWithdrawItems(body) {
    if (Array.isArray(body.items) && body.items.length > 0) {
        return body.items.map(it => ({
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

// --- API получения состояния игрока ---
app.get('/api/state', (req, res) => {
    const username = resolveUsername(req);
    if (!username) {
        return res.status(400).json({ error: 'Username не передан' });
    }

    const db = loadDB();
    const key = username.toLowerCase();

    if (!db.users[key]) {
        db.users[key] = {
            username,
            balance: 1000,
            inventory: [],
            consoleLogs: [],
            updatedAt: new Date().toISOString()
        };
        saveDB(db);
    }

    res.json({
        ...db.users[key],
        isAdmin: isAdminUser(username),
        withdrawalsEnabled: Boolean(db.withdrawalsEnabled)
    });
});

// --- API синхронизации состояния и защиты админ-действий ---
app.post('/api/sync', (req, res) => {
    const username = resolveUsername(req);
    if (!username) {
        return res.status(400).json({ error: 'Username не определён' });
    }

    const { action, balance, inventory, consoleLogs } = req.body || {};
    const db = loadDB();
    const key = username.toLowerCase();

    if (String(action || '').startsWith('admin_') && !isAdminUser(username)) {
        return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
    }

    db.users[key] = {
        username,
        balance: typeof balance === 'number' ? Math.max(0, Math.round(balance)) : 1000,
        inventory: Array.isArray(inventory) ? inventory.slice(0, 100) : [],
        consoleLogs: Array.isArray(consoleLogs) ? consoleLogs.slice(-200) : [],
        updatedAt: new Date().toISOString()
    };

    saveDB(db);
    res.json({
        ok: true,
        isAdmin: isAdminUser(username),
        withdrawalsEnabled: Boolean(db.withdrawalsEnabled)
    });
});

// =========================================================================
// СИСТЕМА ПОПОЛНЕНИЙ
// =========================================================================

app.post('/api/deposits', async (req, res) => {
    const username = resolveUsername(req) || 'guest';
    const { robloxNick, items, totalCoins } = req.body || {};
    const cleanNick = String(robloxNick || '').trim();

    if (cleanNick.length < 4) {
        return res.status(400).json({ error: 'Ник в Roblox должен быть минимум 4 символа' });
    }
    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Выберите предметы для пополнения' });
    }

    const db = loadDB();
    const deposit = {
        id: Math.random().toString(36).slice(2, 8).toUpperCase(),
        username,
        robloxNick: cleanNick,
        items,
        totalCoins: Math.max(1, Math.round(Number(totalCoins) || 0)),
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
        const lines = items.map(i => `*x${i.qty} ${i.name}`).join('\n');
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
    const id = String(req.query.id || '').trim();
    if (!id) return res.json({ deposit: null });
    const db = loadDB();
    const deposit = db.deposits.find(d => d.id === id) || null;
    res.json({ deposit });
});

app.get('/api/admin/deposits', (req, res) => {
    try {
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
        }

        const { depositId, targetNick } = req.body || {};
        const cleanTarget = String(targetNick || '').trim();
        if (!depositId || !cleanTarget) {
            return res.status(400).json({ error: 'Укажите ID заявки и ник аккаунта для трейда' });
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

        const playerChatId = findPlayerChatId(db, dep.username);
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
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

            const userKey = String(dep.username || '').toLowerCase();
            if (userKey) {
                if (!db.users[userKey]) {
                    db.users[userKey] = {
                        username: dep.username,
                        balance: 1000,
                        inventory: [],
                        consoleLogs: [],
                        updatedAt: new Date().toISOString()
                    };
                }
                db.users[userKey].balance = Math.max(0, Math.round(Number(db.users[userKey].balance) || 0)) + Number(dep.totalCoins || 0);
                db.users[userKey].updatedAt = new Date().toISOString();
            }

            saveDB(db);

            const playerChatId = findPlayerChatId(db, dep.username);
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
    const username = resolveUsername(req);
    const db = loadDB();
    const activeQueue = getActiveWithdrawQueue(db);

    let myRequests = [];
    if (username) {
        const lower = username.toLowerCase();
        myRequests = (db.withdrawQueue || [])
            .filter(w => String(w.username || '').replace(/^@/, '').toLowerCase() === lower)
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
        queueLength: activeQueue.length,
        myRequests
    });
});

app.post('/api/withdrawals', async (req, res) => {
    const username = resolveUsername(req) || 'guest';
    const { robloxNick } = req.body || {};
    const cleanNick = String(robloxNick || '').trim();
    const items = normalizeWithdrawItems(req.body || {});

    const db = loadDB();

    if (!db.withdrawalsEnabled) {
        return res.status(403).json({ error: 'Выводы сейчас закрыты администратором' });
    }
    if (cleanNick.length < 4) {
        return res.status(400).json({ error: 'Ник в Roblox должен быть минимум 4 символа' });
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
        id: Math.random().toString(36).slice(2, 8).toUpperCase(),
        username,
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
            `Игрок: @${username} | Roblox: ${cleanNick}\n` +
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
        }

        const { withdrawId, targetNick } = req.body || {};
        const cleanTarget = String(targetNick || '').trim();
        if (!withdrawId || !cleanTarget) {
            return res.status(400).json({ error: 'Укажите ID вывода и ник аккаунта для трейда' });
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

        const playerChatId = findPlayerChatId(db, item.username);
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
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

            const userKey = String(item.username || '').replace(/^@/, '').toLowerCase();
            if (userKey && db.users[userKey] && Array.isArray(db.users[userKey].inventory)) {
                for (const rem of itemsToRemove) {
                    let idx = rem.uid
                        ? db.users[userKey].inventory.findIndex(it => it.uid === rem.uid)
                        : -1;
                    if (idx === -1 && rem.brainrotId) {
                        idx = db.users[userKey].inventory.findIndex(it => it.brainrotId === rem.brainrotId);
                    }
                    if (idx !== -1) {
                        db.users[userKey].inventory.splice(idx, 1);
                    }
                }
                db.users[userKey].updatedAt = new Date().toISOString();
            }

            saveDB(db);

            const playerChatId = findPlayerChatId(db, item.username);
            if (playerChatId) {
                await sendTelegramMessage(
                    playerChatId,
                    `Вывод (${item.brainrotName}) успешно завершён.`
                );
            }

            const remainingQueue = getActiveWithdrawQueue(db);
            if (remainingQueue.length > 0) {
                const nextPlayer = remainingQueue[0];
                const nextChatId = findPlayerChatId(db, nextPlayer.username);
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
        const username = resolveUsername(req);
        if (!isAdminUser(username)) {
            return res.status(403).json({ error: 'Доступ запрещён: админка только у @Saintezz7' });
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

            const playerChatId = findPlayerChatId(db, item.username);
            if (playerChatId) {
                const note = reason ? ` Причина: ${reason}` : ' Время ожидания истекло или заявка отменена оператором.';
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
    const displayName = tgUsername ? `@${tgUsername}` : (from.first_name || 'без_username');

    const dbPre = loadDB();
    if (tgUsername) {
        const key = tgUsername.toLowerCase();
        if (!dbPre.botUsers[key]) dbPre.botUsers[key] = { username: tgUsername, chatId };
        else dbPre.botUsers[key].chatId = chatId;
        saveDB(dbPre);
    }

    if (text.startsWith('/start')) {
        const db = loadDB();
        let isNew = false;

        if (tgUsername) {
            const key = tgUsername.toLowerCase();
            if (!db.botUsers[key] || !db.botUsers[key].startedAt) {
                isNew = true;
            }
            db.botUsers[key] = {
                username: tgUsername,
                chatId,
                startedAt: (db.botUsers[key] && db.botUsers[key].startedAt) || new Date().toISOString()
            };
            saveDB(db);
        }

        const totalUsers = Object.keys(db.botUsers).filter(k => db.botUsers[k].startedAt).length;

        const adminChatId = findAdminChatId(db);
        if (adminChatId && !isAdminUser(tgUsername)) {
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
