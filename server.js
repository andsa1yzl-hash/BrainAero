'use strict';

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const ADMIN_IDS = new Set(
    String(process.env.ADMIN_IDS || '')
        .split(',')
        .map(s => Number(s.trim()))
        .filter(Boolean)
);

app.use(express.json({ limit: '256kb' }));

// Локальная раздача статики с Render (корень проекта, /public и /fonts)
app.use('/fonts', express.static(path.join(__dirname, 'fonts')));
app.use('/assets', express.static(__dirname));
app.use('/assets', express.static(path.join(__dirname, 'public')));

// Автоматический CSS для локального шрифта Unbounded без обращения к Google Fonts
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

// Локальная точка монтирования для telegram-web-app.js (если файл лежит локально в /public/telegram-web-app.js)
app.get('/telegram-web-app.js', (req, res) => {
    const localSdk = path.join(__dirname, 'public', 'telegram-web-app.js');
    if (fs.existsSync(localSdk)) {
        return res.sendFile(localSdk);
    }
    // Внутри Telegram WebView объект window.Telegram.WebApp инжектится самим клиентом Telegram автоматически
    res.type('application/javascript').send('window.Telegram = window.Telegram || {};');
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/api/ping', (req, res) => {
    res.json({ ok: true, ts: Date.now() });
});

/* ================= КОНФИГУРАЦИЯ И КАТАЛОГ (ТОЛЬКО ЛОКАЛЬНЫЕ ПУТИ) ================= */
const CONFIG = {
    minDepositForWithdraw: 41,
    rtpFactor: 0.94,
    maxUpgradeChance: 75,
    caseMinDropRatio: 0.48,
    caseProfitChance: 0.42,
    freeCaseCooldownMs: 86400000,
    requiredChannelUsername: '@BrainrotAero',
    requiredNickTag: '@BrainAeroBot',
    coinImg: '/assets/Moneta.png',
    logoImg: '/assets/Logo.png',
    arrowImg: '/assets/Strelka.png',
    bgImg: '/assets/Phon.png',
    withdrawableIds: ['garama', 'burguro', 'cerberus', 'dragon']
};

const BRAINROTS = [
    { id: 'la_grande', name: 'La Grande Combination', price: 12, img: '/assets/LaGrandeCombination.png' },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 24, img: '/assets/NuclearoDinasauro.png' },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 45, img: '/assets/TangTangKeletang.png' },
    { id: 'garama', name: 'Garama and Madundung', price: 85, img: '/assets/GaramaAndMadundung.png' },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 160, img: '/assets/BurguroAndFryuro.png' },
    { id: 'cerberus', name: 'Cerberus', price: 320, img: '/assets/Cerberus.png' },
    { id: 'dragon', name: 'Dragon Cannelloni', price: 650, img: '/assets/DragonCannelloni.png' }
];

const CASES = [
    {
        id: 'tg_case',
        type: 'free_tg',
        name: 'ТГК кейс',
        price: 0,
        img: '/assets/TgCase.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        rewards: [2, 3, 4, 5, 6]
    },
    {
        id: 'nick_case',
        type: 'free_nick',
        name: 'Юзернейм кейс',
        price: 0,
        img: '/assets/NickCase.png',
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        rewards: [2, 3, 4, 5, 6]
    },
    {
        id: 'basic_case',
        type: 'paid',
        name: 'Базовый кейс',
        price: 15,
        img: '/assets/BasicCase.png',
        barColor: 'linear-gradient(90deg, #22b573, #157a4c)',
        poolIds: ['la_grande', 'nuclearo', 'tang_tang']
    },
    {
        id: 'autumn_case',
        type: 'paid',
        name: 'Осенний кейс',
        price: 30,
        img: '/assets/AutumnCase.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #b8142a)',
        poolIds: ['la_grande', 'nuclearo', 'tang_tang', 'garama']
    },
    {
        id: 'money_case',
        type: 'paid',
        name: 'Денежный кейс',
        price: 60,
        img: '/assets/MoneyCase.png',
        barColor: 'linear-gradient(90deg, #22b573, #ef2b44)',
        poolIds: ['nuclearo', 'tang_tang', 'garama', 'burguro']
    },
    {
        id: 'winter_case',
        type: 'paid',
        name: 'Зимний кейс',
        price: 110,
        img: '/assets/WinterCase.png',
        barColor: 'linear-gradient(90deg, #157a4c, #22b573)',
        poolIds: ['tang_tang', 'garama', 'burguro', 'cerberus']
    },
    {
        id: 'newyear_case',
        type: 'paid',
        name: 'Новогодний кейс',
        price: 190,
        img: '/assets/NewYearCase.png',
        barColor: 'linear-gradient(90deg, #ef2b44, #22b573)',
        poolIds: ['garama', 'burguro', 'cerberus', 'dragon']
    },
    {
        id: 'royal_case',
        type: 'paid',
        name: 'Королевский кейс',
        price: 340,
        img: '/assets/RoyalCase.png',
        barColor: 'linear-gradient(90deg, #c91c32, #ef2b44)',
        poolIds: ['burguro', 'cerberus', 'dragon']
    }
];

const DEPOSIT_CATALOG = [
    { id: 'dep_la_grande', name: 'La Grande Combination', price: 12, img: '/assets/LaGrandeCombination.png' },
    { id: 'dep_nuclearo', name: 'Nuclearo Dinasauro', price: 24, img: '/assets/NuclearoDinasauro.png' },
    { id: 'dep_tang_tang', name: 'Tang Tang Keletang', price: 45, img: '/assets/TangTangKeletang.png' },
    { id: 'dep_garama', name: 'Garama and Madundung', price: 85, img: '/assets/GaramaAndMadundung.png' },
    { id: 'dep_burguro', name: 'Burguro and Fryuro', price: 160, img: '/assets/BurguroAndFryuro.png' },
    { id: 'dep_cerberus', name: 'Cerberus', price: 320, img: '/assets/Cerberus.png' },
    { id: 'dep_dragon', name: 'Dragon Cannelloni', price: 650, img: '/assets/DragonCannelloni.png' }
];

/* ================= ХРАНИЛИЩЕ СОСТОЯНИЯ ================= */
const users = new Map();
const deposits = [];
const withdrawals = [];
let withdrawalsEnabled = true;

function getOrCreateUser(tgUser) {
    const id = Number(tgUser.id);
    if (!users.has(id)) {
        users.set(id, {
            id,
            username: String(tgUser.username || tgUser.first_name || `id${id}`).replace(/^@/, ''),
            firstName: String(tgUser.first_name || ''),
            balance: 0,
            totalDeposited: 0,
            inventory: [],
            bestDrop: null,
            nextTgCaseAt: 0,
            nextNickCaseAt: 0
        });
    } else {
        const u = users.get(id);
        if (tgUser.username) u.username = String(tgUser.username).replace(/^@/, '');
        if (tgUser.first_name) u.firstName = String(tgUser.first_name);
    }
    return users.get(id);
}

function serializeUserState(u) {
    const myRequests = withdrawals
        .filter(w => w.userId === u.id)
        .map(w => {
            const activeQueue = withdrawals.filter(x => x.status === 'queued' || x.status === 'waiting_trade');
            const posIdx = activeQueue.findIndex(x => x.id === w.id);
            return { ...w, position: posIdx >= 0 ? posIdx + 1 : null };
        });

    const activeQueueLen = withdrawals.filter(x => x.status === 'queued' || x.status === 'waiting_trade').length;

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
        queueLength: activeQueueLen
    };
}

/* ================= ВАЛИДАЦИЯ TELEGRAM WEBAPP INITDATA ================= */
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
        const dataCheckString = pairs.join('\n');
        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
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

function authMiddleware(req, res, next) {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (!tgUser) {
        return res.status(401).json({ error: 'Недействительная сессия Telegram WebApp' });
    }
    req.tgUser = tgUser;
    req.user = getOrCreateUser(tgUser);
    next();
}

function adminMiddleware(req, res, next) {
    if (!ADMIN_IDS.has(req.user.id)) {
        return res.status(403).json({ error: 'Доступ запрещён' });
    }
    next();
}

/* ================= ПУБЛИЧНЫЙ КОНФИГ ================= */
app.get('/api/public-config', (req, res) => {
    res.json({
        ...CONFIG,
        brainrots: BRAINROTS,
        cases: CASES,
        depositCatalog: DEPOSIT_CATALOG
    });
});

/* ================= ИГРОВЫЕ МАРШРУТЫ ================= */
app.get('/api/state', authMiddleware, (req, res) => {
    res.json(serializeUserState(req.user));
});

app.post('/api/cases/open', authMiddleware, (req, res) => {
    const u = req.user;
    const caseId = String(req.body?.caseId || '');
    const mult = Math.max(1, Math.min(10, Math.floor(Number(req.body?.mult) || 1)));
    const c = CASES.find(x => x.id === caseId);
    if (!c) return res.status(404).json({ error: 'Кейс не найден' });

    const now = Date.now();
    if (c.type === 'free_tg') {
        if (now < u.nextTgCaseAt) return res.status(400).json({ error: 'Кейс ещё на перезарядке' });
        const reward = c.rewards[crypto.randomInt(0, c.rewards.length)];
        u.balance += reward;
        u.nextTgCaseAt = now + CONFIG.freeCaseCooldownMs;
        return res.json({
            ...serializeUserState(u),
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
        return res.json({
            ...serializeUserState(u),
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
    const pool = (c.poolIds || [])
        .map(id => BRAINROTS.find(b => b.id === id))
        .filter(b => b && b.price >= minPrice);
    const effectivePool = pool.length ? pool : [BRAINROTS[0]];

    const drops = [];
    for (let i = 0; i < mult; i++) {
        const profitPool = effectivePool.filter(b => b.price >= c.price);
        const lossPool = effectivePool.filter(b => b.price < c.price);
        const isProfit = crypto.randomInt(0, 10000) / 10000 < CONFIG.caseProfitChance;
        const pickFrom = (isProfit && profitPool.length) ? profitPool : (lossPool.length ? lossPool : effectivePool);
        const won = pickFrom[crypto.randomInt(0, pickFrom.length)];

        const itemEntry = {
            uid: crypto.randomUUID(),
            brainrotId: won.id,
            withdrawableEligible: u.totalDeposited >= CONFIG.minDepositForWithdraw,
            obtainedAt: now
        };
        u.inventory.push(itemEntry);
        if (!u.bestDrop || won.price > u.bestDrop.price) {
            u.bestDrop = { id: won.id, name: won.name, price: won.price, img: won.img };
        }
        drops.push({ brainrotId: won.id, price: won.price });
    }

    res.json({
        ...serializeUserState(u),
        balanceAfterDebit,
        drops
    });
});

app.post('/api/upgrade', authMiddleware, (req, res) => {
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

    res.json({
        ...serializeUserState(u),
        win,
        chance,
        stopDeg: rollDeg
    });
});

app.post('/api/inventory/sell', authMiddleware, (req, res) => {
    const u = req.user;
    const uid = String(req.body?.uid || '');
    const idx = u.inventory.findIndex(i => i.uid === uid);
    if (idx === -1) return res.status(404).json({ error: 'Предмет не найден' });

    const inQueue = withdrawals.some(w => (w.status === 'queued' || w.status === 'waiting_trade') && (w.uid === uid || w.items?.some(s => s.uid === uid)));
    if (inQueue) return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });

    const [removed] = u.inventory.splice(idx, 1);
    const b = BRAINROTS.find(x => x.id === removed.brainrotId);
    const gained = b ? b.price : 0;
    u.balance += gained;

    res.json({ ...serializeUserState(u), gained });
});

app.post('/api/inventory/sell-all', authMiddleware, (req, res) => {
    const u = req.user;
    const lockedUids = new Set();
    withdrawals.forEach(w => {
        if (w.status === 'queued' || w.status === 'waiting_trade') {
            if (w.uid) lockedUids.add(w.uid);
            if (Array.isArray(w.items)) w.items.forEach(s => s.uid && lockedUids.add(s.uid));
        }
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

    res.json({ ...serializeUserState(u), gained });
});

/* ================= ПОПОЛНЕНИЯ И ВЫВОДЫ ================= */
app.post('/api/deposits', authMiddleware, (req, res) => {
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
    deposits.unshift(dep);
    res.json({ deposit: dep });
});

app.get('/api/deposits/my', authMiddleware, (req, res) => {
    const id = String(req.query.id || '');
    const dep = deposits.find(d => d.id === id && d.userId === req.user.id) || null;
    res.json({ deposit: dep });
});

app.get('/api/withdrawals/status', authMiddleware, (req, res) => {
    res.json(serializeUserState(req.user));
});

app.post('/api/withdrawals', authMiddleware, (req, res) => {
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
    withdrawals.push(reqObj);
    const activeQueue = withdrawals.filter(x => x.status === 'queued' || x.status === 'waiting_trade');
    res.json({ request: { ...reqObj, position: activeQueue.length } });
});

/* ================= АДМИН-МАРШРУТЫ ================= */
app.post('/api/admin/grant-coins', authMiddleware, adminMiddleware, (req, res) => {
    const coins = Math.max(1, Math.min(100000, Math.floor(Number(req.body?.coins) || 0)));
    req.user.balance += coins;
    if (req.body?.countAsDeposit) req.user.totalDeposited += coins;
    res.json(serializeUserState(req.user));
});

app.post('/api/admin/grant-item', authMiddleware, adminMiddleware, (req, res) => {
    const b = BRAINROTS.find(x => x.id === String(req.body?.brainrotId || ''));
    if (!b) return res.status(404).json({ error: 'Предмет не найден' });
    req.user.inventory.push({
        uid: crypto.randomUUID(),
        brainrotId: b.id,
        withdrawableEligible: true,
        obtainedAt: Date.now()
    });
    res.json(serializeUserState(req.user));
});

app.get('/api/admin/deposits', authMiddleware, adminMiddleware, (req, res) => {
    res.json({ deposits: deposits.slice(0, 50) });
});

app.post('/api/admin/deposits/assign', authMiddleware, adminMiddleware, (req, res) => {
    const dep = deposits.find(d => d.id === String(req.body?.depositId || ''));
    if (!dep) return res.status(404).json({ error: 'Заявка не найдена' });
    dep.operatorTargetNick = String(req.body?.targetNick || '').trim();
    dep.status = 'waiting_trade';
    res.json({ ok: true, deposit: dep });
});

app.post('/api/admin/deposits/complete', authMiddleware, adminMiddleware, (req, res) => {
    const dep = deposits.find(d => d.id === String(req.body?.depositId || ''));
    if (!dep || dep.status === 'completed') return res.status(400).json({ error: 'Заявка уже закрыта или не найдена' });
    dep.status = 'completed';
    const targetUser = users.get(dep.userId);
    if (targetUser) {
        targetUser.balance += dep.totalCoins;
        targetUser.totalDeposited += dep.totalCoins;
    }
    res.json({ ok: true });
});

app.get('/api/admin/withdrawals', authMiddleware, adminMiddleware, (req, res) => {
    const queue = withdrawals
        .filter(w => w.status === 'queued' || w.status === 'waiting_trade')
        .map((w, i) => ({ ...w, position: i + 1 }));
    res.json({ withdrawalsEnabled, queue });
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, adminMiddleware, (req, res) => {
    withdrawalsEnabled = Boolean(req.body?.enabled);
    res.json({ withdrawalsEnabled });
});

app.post('/api/admin/withdrawals/assign', authMiddleware, adminMiddleware, (req, res) => {
    const w = withdrawals.find(x => x.id === String(req.body?.withdrawId || ''));
    if (!w) return res.status(404).json({ error: 'Заявка не найдена' });
    w.operatorTargetNick = String(req.body?.targetNick || '').trim();
    w.status = 'waiting_trade';
    w.tradeExpiresAt = Date.now() + 5 * 60 * 1000;
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/complete', authMiddleware, adminMiddleware, (req, res) => {
    const w = withdrawals.find(x => x.id === String(req.body?.withdrawId || ''));
    if (!w) return res.status(404).json({ error: 'Заявка не найдена' });
    w.status = 'completed';
    const targetUser = users.get(w.userId);
    if (targetUser) {
        const removeUids = new Set((w.items || []).map(i => i.uid));
        targetUser.inventory = targetUser.inventory.filter(i => !removeUids.has(i.uid));
    }
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/cancel', authMiddleware, adminMiddleware, (req, res) => {
    const w = withdrawals.find(x => x.id === String(req.body?.withdrawId || ''));
    if (!w) return res.status(404).json({ error: 'Заявка не найдена' });
    w.status = 'cancelled';
    res.json({ ok: true });
});

app.listen(PORT, () => {
    console.log(`BrainAero server listening on port ${PORT}`);
});
