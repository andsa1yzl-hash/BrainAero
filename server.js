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
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || ''; // chat_id админа для уведомлений
const DB_FILE = path.join(__dirname, 'database.json');
const BANNER_URL = 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/banner.png';

app.use(express.json({ limit: '2mb' }));
app.use(express.static(__dirname));

// --- Простое файловое хранилище пользователей ---
function loadDB() {
    try {
        if (fs.existsSync(DB_FILE)) {
            const db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
            if (!db.users) db.users = {};
            if (!db.botUsers) db.botUsers = {}; // уникальные пользователи бота
            return db;
        }
    } catch (e) {
        console.error('Ошибка чтения database.json:', e);
    }
    return { users: {}, botUsers: {} };
}

function saveDB(db) {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
    } catch (e) {
        console.error('Ошибка записи database.json:', e);
    }
}

// --- Проверка подписи Telegram WebApp initData ---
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
        return verifiedUser.username;
    }
    const headerUser = req.headers['x-telegram-username'] || req.query.username || (req.body && req.body.username) || '';
    return String(headerUser).replace(/^@/, '').trim();
}

function isAdminUser(username) {
    return username.toLowerCase() === ADMIN_USERNAME.toLowerCase();
}

// --- Отправка сообщения в Telegram ---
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

// --- Найти chat_id админа по username среди известных пользователей ---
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
        isAdmin: isAdminUser(username)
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
    res.json({ ok: true, isAdmin: isAdminUser(username) });
});

// --- Webhook для Telegram-бота ---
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

    // Фиксируем chat_id любого, кто пишет боту (пригодится для поиска админа)
    const dbPre = loadDB();
    if (tgUsername) {
        const key = tgUsername.toLowerCase();
        if (!dbPre.botUsers[key]) dbPre.botUsers[key] = { username: tgUsername, chatId };
        else dbPre.botUsers[key].chatId = chatId;
        saveDB(dbPre);
    }

    if (text.startsWith('/start')) {
        // --- Учёт уникальных пользователей, запустивших бота ---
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

        // --- Уведомление админу @Saintezz7 ---
        const adminChatId = findAdminChatId(db);
        if (adminChatId && !isAdminUser(tgUsername)) {
            const note = isNew ? '🆕 первый раз зашёл' : '↩️ повторно зашёл';
            await sendTelegramMessage(
                adminChatId,
                `зашел ${displayName}\n${note}\nчеловек всего: ${totalUsers}`
            );
        }

        // --- Баннер + кнопка игроку ---
        try {
            await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendPhoto`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    photo: BANNER_URL,
                    caption: '🚀 Добро пожаловать в Aero Upgrader! Нажмите кнопку ниже, чтобы запустить игру:',
                    reply_markup: {
                        inline_keyboard: [[
                            {
                                text: '⚡ Открыть Aero Upgrader',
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
});
