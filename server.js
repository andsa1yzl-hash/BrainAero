'use strict';

require('dotenv').config();
const express = require('express');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT) || 10000;

const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || 'https://brainaero.onrender.com/').trim();
const WEBHOOK_SECRET = String(process.env.WEBHOOK_SECRET || '').trim();
const ADMIN_TG_ID = Number(process.env.ADMIN_TG_ID || 0);
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || ADMIN_TG_ID || '').trim();
const BANNER_URL = String(process.env.BANNER_URL || '').trim();

const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const CASE_MIN_DROP_RATIO = 0.48;
const CASE_PROFIT_CHANCE = 0.42;
const FREE_CASE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const REQUIRED_CHANNEL_USERNAME = '@BrainrotAero';
const REQUIRED_NICK_TAG = '@BrainrotAero';

const BRAINROTS = [
    { id: 'la_grande', name: 'La Grande Combination', price: 4 },
    { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 8 },
    { id: 'tang_tang', name: 'Tang Tang Keletang', price: 12 },
    { id: 'tictac', name: 'TicTac Sahur', price: 15 },
    { id: 'ventoliero', name: 'Ventoliero Pavonero', price: 21 },
    { id: 'orcaledon', name: 'Orcaledon', price: 25 },
    { id: 'money_puggy', name: 'Money Money Puggy', price: 29 },
    { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34 },
    { id: 'la_jolly', name: 'La Jolly Grande', price: 41 },
    { id: 'garama', name: 'Garama and Madundung', price: 46 },
    { id: 'gold_gold', name: 'Gold Gold Gold', price: 51 },
    { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58 },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 69 },
    { id: 'pegasus', name: 'Celestial Pegasus', price: 81 },
    { id: 'capitano_moby', name: 'Capitano Moby', price: 102 },
    { id: 'cerberus', name: 'Cerberus', price: 131 },
    { id: 'cooki_milki', name: 'Cooki and Milki', price: 159 },
    { id: 'jolly_sahur', name: 'Jolly Jolly Sahur', price: 201 },
    { id: 'los_amigos', name: 'Los Amigos', price: 241 },
    { id: 'rico_dinero', name: 'Rico Dinero', price: 290 },
    { id: 'steakini', name: 'Steakini Fattini', price: 340 },
    { id: 'la_casa_boo', name: 'La Casa Boo', price: 410 },
    { id: 'duggy_bros', name: 'Duggy Bros', price: 610 },
    { id: 'grabatron', name: 'Grabatron', price: 721 },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 891 },
    { id: 'ginger_gerat', name: 'Ginger Gerat', price: 1001 },
    { id: 'jelly_moby', name: 'Jelly Moby', price: 1201 },
    { id: 'kraken', name: 'Kraken', price: 1541 }
];

const BRAINROT_MAP = new Map(BRAINROTS.map(b => [b.id, b]));

const CASES = [
    {
        id: 'tg_sub',
        name: 'За подписку ТГК',
        type: 'free_tg',
        price: 0,
        barColor: '#22b573',
        rewards: [2, 3, 4, 5, 6, 7, 8]
    },
    {
        id: 'nick_tag',
        name: 'За тег в нике',
        type: 'free_nick',
        price: 0,
        barColor: '#ef2b44',
        rewards: [2, 3, 4, 5, 6, 7, 8]
    },
    {
        id: 'basic',
        name: 'Базовый',
        type: 'paid',
        price: 9,
        barColor: '#22b573',
        poolIds: ['la_grande', 'nuclearo', 'tang_tang', 'tictac', 'ventoliero', 'orcaledon']
    },
    {
        id: 'autumn',
        name: 'Осенний',
        type: 'paid',
        price: 49,
        barColor: '#ef2b44',
        poolIds: ['orcaledon', 'money_puggy', 'lavadarito', 'la_jolly', 'garama', 'gold_gold', 'boppin_bunny', 'burguro']
    },
    {
        id: 'money',
        name: 'Денежный',
        type: 'paid',
        price: 99,
        barColor: '#22b573',
        poolIds: ['gold_gold', 'boppin_bunny', 'burguro', 'pegasus', 'capitano_moby', 'cerberus', 'cooki_milki']
    },
    {
        id: 'royal',
        name: 'Королевский',
        type: 'paid',
        price: 199,
        barColor: '#ef2b44',
        poolIds: ['capitano_moby', 'cerberus', 'cooki_milki', 'jolly_sahur', 'los_amigos', 'rico_dinero', 'steakini']
    },
    {
        id: 'winter',
        name: 'Зимний',
        type: 'paid',
        price: 1999,
        barColor: '#22b573',
        poolIds: ['la_casa_boo', 'duggy_bros', 'grabatron', 'dragon_cannelloni', 'ginger_gerat', 'jelly_moby', 'kraken']
    }
];

const DEPOSIT_CATALOG = [
    { id: 'garama', name: 'Garama and Madundung', price: 46 },
    { id: 'burguro', name: 'Burguro and Fryuro', price: 69 },
    { id: 'cerberus', name: 'Cerberus', price: 131 },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 891 }
];

const WITHDRAWABLE_IDS = ['garama', 'burguro', 'cerberus', 'dragon_cannelloni'];

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost')
        ? { rejectUnauthorized: false }
        : false,
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 8000
});

const activeSessions = new Map();
const uid = () => crypto.randomBytes(8).toString('hex');
const ROBLOX_NICK_RE = /^[A-Za-z0-9_]{3,20}$/;

const PUBLIC_CONFIG_PAYLOAD = {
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
};

async function initDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            tg_id BIGINT PRIMARY KEY,
            username TEXT DEFAULT '',
            first_name TEXT DEFAULT '',
            photo_url TEXT DEFAULT '',
            balance BIGINT NOT NULL DEFAULT 0,
            total_deposited BIGINT NOT NULL DEFAULT 0,
            has_qualifying_deposit BOOLEAN NOT NULL DEFAULT FALSE,
            inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
            best_drop JSONB,
            next_tg_case_at BIGINT NOT NULL DEFAULT 0,
            next_nick_case_at BIGINT NOT NULL DEFAULT 0,
            last_seen BIGINT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE users ADD COLUMN IF NOT EXISTS has_qualifying_deposit BOOLEAN NOT NULL DEFAULT FALSE;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_tg_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_nick_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT '';

        CREATE TABLE IF NOT EXISTS app_settings (
            id INT PRIMARY KEY DEFAULT 1,
            withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE
        );
        INSERT INTO app_settings (id, withdrawals_enabled) VALUES (1, TRUE) ON CONFLICT (id) DO NOTHING;

        CREATE TABLE IF NOT EXISTS deposits (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT NOT NULL,
            roblox_nick TEXT NOT NULL,
            items JSONB NOT NULL,
            total_coins BIGINT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending_operator',
            operator_target_nick TEXT DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS withdrawals (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT NOT NULL,
            roblox_nick TEXT NOT NULL,
            items JSONB NOT NULL,
            total_price BIGINT NOT NULL,
            status TEXT NOT NULL DEFAULT 'queued',
            operator_target_nick TEXT DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS promos (
            code TEXT PRIMARY KEY,
            reward_coins BIGINT NOT NULL,
            max_uses INT NOT NULL,
            used_count INT NOT NULL DEFAULT 0,
            used_by JSONB NOT NULL DEFAULT '[]'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);
}

function verifyTelegramInitData(initData) {
    if (!BOT_TOKEN || !initData || typeof initData !== 'string') return null;
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;

    const pairs = [];
    for (const [key, value] of params.entries()) {
        if (key !== 'hash') pairs.push(`${key}=${value}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (computedHash.length !== hash.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(hash, 'hex'))) return null;

    const authDate = Number(params.get('auth_date') || 0);
    if (authDate && Math.abs(Math.floor(Date.now() / 1000) - authDate) > 86400) return null;

    try {
        const user = JSON.parse(params.get('user') || '{}');
        if (!user || !user.id) return null;
        return user;
    } catch {
        return null;
    }
}

async function tgApi(method, payload) {
    if (!BOT_TOKEN) return null;
    try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(5000)
        });
        return await res.json();
    } catch {
        return null;
    }
}

function notifyTelegramAsync(method, payload) {
    if (!BOT_TOKEN) return;
    tgApi(method, payload).catch(() => {});
}

async function ensureUser(tgUser) {
    const tgId = Number(tgUser.id);
    const username = String(tgUser.username || '').replace(/^@/, '');
    const firstName = String(tgUser.first_name || '');
    const photoUrl = String(tgUser.photo_url || '');
    const now = Date.now();
    activeSessions.set(tgId, now);

    const res = await pool.query(`
        INSERT INTO users (tg_id, username, first_name, photo_url, balance, total_deposited, has_qualifying_deposit, inventory, last_seen)
        VALUES ($1, $2, $3, $4, 0, 0, FALSE, '[]'::jsonb, $5)
        ON CONFLICT (tg_id) DO UPDATE SET
            username = CASE WHEN EXCLUDED.username <> '' THEN EXCLUDED.username ELSE users.username END,
            first_name = CASE WHEN EXCLUDED.first_name <> '' THEN EXCLUDED.first_name ELSE users.first_name END,
            photo_url = CASE WHEN EXCLUDED.photo_url <> '' THEN EXCLUDED.photo_url ELSE users.photo_url END,
            last_seen = EXCLUDED.last_seen
        RETURNING *
    `, [tgId, username, firstName, photoUrl, now]);

    return res.rows[0];
}

function getOnlineCount() {
    const cutoff = Date.now() - 120000;
    let count = 0;
    for (const [id, ts] of activeSessions.entries()) {
        if (ts >= cutoff) count++;
        else activeSessions.delete(id);
    }
    return Math.max(1, count);
}

async function buildUserPayload(userRow) {
    const tgId = Number(userRow.tg_id);
    const [settingsRes, wRes] = await Promise.all([
        pool.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1'),
        pool.query(`
            SELECT *, ROW_NUMBER() OVER (ORDER BY created_at ASC) AS pos
            FROM withdrawals
            WHERE status IN ('queued', 'waiting_trade')
            ORDER BY created_at ASC
        `)
    ]);

    const withdrawalsEnabled = settingsRes.rows[0]?.withdrawals_enabled ?? true;
    const allQueue = wRes.rows;
    const myRequests = allQueue
        .filter(r => Number(r.tg_id) === tgId)
        .map(r => {
            const items = Array.isArray(r.items) ? r.items : [];
            return {
                id: r.id,
                position: Number(r.pos),
                status: r.status,
                robloxNick: r.roblox_nick,
                operatorTargetNick: r.operator_target_nick || '',
                tradeExpiresAt: Number(r.trade_expires_at) || 0,
                brainrotName: items.map(i => i.name).join(', '),
                brainrotPrice: Number(r.total_price) || 0,
                items
            };
        });

    const totalDeposited = Number(userRow.total_deposited) || 0;
    const canWithdrawByDeposit = Boolean(userRow.has_qualifying_deposit) && totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW;

    return {
        ok: true,
        balance: Number(userRow.balance) || 0,
        totalDeposited,
        canWithdrawByDeposit,
        photoUrl: userRow.photo_url || '',
        inventory: Array.isArray(userRow.inventory) ? userRow.inventory : [],
        bestDrop: userRow.best_drop || null,
        nextTgCaseAt: Number(userRow.next_tg_case_at) || 0,
        nextNickCaseAt: Number(userRow.next_nick_case_at) || 0,
        isAdmin: ADMIN_TG_ID > 0 && tgId === ADMIN_TG_ID,
        onlineCount: getOnlineCount(),
        withdrawalsEnabled,
        myRequests,
        queueLength: allQueue.length
    };
}

app.use(express.json({ limit: '512kb' }));

app.use((req, res, next) => {
    const blocked = ['/server.js', '/package.json', '/package-lock.json', '/.env', '/database.json'];
    if (blocked.some(p => req.path.toLowerCase().endsWith(p))) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    next();
});

app.get('/api/ping', (req, res) => {
    res.json({ ok: true, ts: Date.now() });
});

app.get('/api/public-config', (req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(PUBLIC_CONFIG_PAYLOAD);
});

async function authMiddleware(req, res, next) {
    const initData = req.headers['x-telegram-init-data'];
    const tgUser = verifyTelegramInitData(initData);
    if (!tgUser) {
        return res.status(401).json({ error: 'Доступ разрешён только внутри Telegram Mini App' });
    }
    try {
        req.tgUser = tgUser;
        req.dbUser = await ensureUser(tgUser);
        next();
    } catch (err) {
        console.error('Auth DB error:', err);
        res.status(500).json({ error: 'Ошибка базы данных' });
    }
}

function adminOnly(req, res, next) {
    if (!ADMIN_TG_ID || Number(req.tgUser?.id) !== ADMIN_TG_ID) {
        return res.status(403).json({ error: 'Недостаточно прав' });
    }
    next();
}

app.get('/api/state', authMiddleware, async (req, res) => {
    try {
        res.json(await buildUserPayload(req.dbUser));
    } catch (err) {
        console.error('/api/state error:', err);
        res.status(500).json({ error: 'Ошибка загрузки профиля' });
    }
});

app.post('/api/inventory/sell', authMiddleware, async (req, res) => {
    const targetUid = String(req.body?.uid || '');
    if (!targetUid) return res.status(400).json({ error: 'Не указан предмет' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.dbUser.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? [...user.inventory] : [];
        const idx = inv.findIndex(i => i.uid === targetUid);
        if (idx === -1) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Предмет не найден в инвентаре' });
        }

        const [removed] = inv.splice(idx, 1);
        const br = BRAINROT_MAP.get(removed.brainrotId);
        const gain = br ? br.price : 0;
        const newBal = (Number(user.balance) || 0) + gain;

        const upd = await client.query(
            'UPDATE users SET balance = $1, inventory = $2::jsonb WHERE tg_id = $3 RETURNING *',
            [newBal, JSON.stringify(inv), user.tg_id]
        );
        await client.query('COMMIT');

        const payload = await buildUserPayload(upd.rows[0]);
        payload.gained = gain;
        res.json(payload);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Sell error:', err);
        res.status(500).json({ error: 'Ошибка продажи предмета' });
    } finally {
        client.release();
    }
});

app.post('/api/inventory/sell-all', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.dbUser.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? user.inventory : [];

        const wRes = await client.query(
            "SELECT items FROM withdrawals WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')",
            [user.tg_id]
        );
        const lockedUids = new Set();
        for (const row of wRes.rows) {
            for (const it of (row.items || [])) {
                if (it.uid) lockedUids.add(String(it.uid));
            }
        }

        let gain = 0;
        const kept = [];
        for (const item of inv) {
            if (lockedUids.has(String(item.uid))) {
                kept.push(item);
            } else {
                const br = BRAINROT_MAP.get(item.brainrotId);
                if (br) gain += br.price;
            }
        }

        const newBal = (Number(user.balance) || 0) + gain;
        const upd = await client.query(
            'UPDATE users SET balance = $1, inventory = $2::jsonb WHERE tg_id = $3 RETURNING *',
            [newBal, JSON.stringify(kept), user.tg_id]
        );
        await client.query('COMMIT');

        const payload = await buildUserPayload(upd.rows[0]);
        payload.gained = gain;
        res.json(payload);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Sell-all error:', err);
        res.status(500).json({ error: 'Ошибка массовой продажи' });
    } finally {
        client.release();
    }
});

app.post('/api/cases/open', authMiddleware, async (req, res) => {
    try {
        const caseId = String(req.body?.caseId || '');
        const caseObj = CASES.find(c => c.id === caseId);
        if (!caseObj) return res.status(400).json({ error: 'Кейс не найден' });

        const isFree = caseObj.type === 'free_tg' || caseObj.type === 'free_nick';
        const mult = isFree ? 1 : Math.min(10, Math.max(1, Math.round(Number(req.body?.mult) || 1)));

        if (caseObj.type === 'free_tg') {
            if (!BOT_TOKEN) {
                return res.status(503).json({ error: 'Проверка подписки временно недоступна' });
            }
            const chatRes = await tgApi('getChatMember', {
                chat_id: REQUIRED_CHANNEL_USERNAME,
                user_id: req.dbUser.tg_id
            });
            const status = chatRes?.result?.status;
            if (!['member', 'administrator', 'creator'].includes(status)) {
                return res.status(400).json({ error: `Подпишитесь на канал ${REQUIRED_CHANNEL_USERNAME}` });
            }
        }

        if (caseObj.type === 'free_nick') {
            const fullName = `${req.tgUser.first_name || ''} ${req.tgUser.last_name || ''} ${req.tgUser.username || ''}`.toLowerCase();
            if (!fullName.includes(REQUIRED_NICK_TAG.toLowerCase())) {
                return res.status(400).json({ error: `Добавьте ${REQUIRED_NICK_TAG} в имя профиля Telegram` });
            }
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.dbUser.tg_id]);
            const user = uRes.rows[0];
            const now = Date.now();

            if (caseObj.type === 'free_tg') {
                if (Number(user.next_tg_case_at) > now) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({ error: 'Бесплатный кейс ТГК ещё на перезарядке (24ч)' });
                }
                const rewards = caseObj.rewards || [2, 3, 4, 5, 6, 7, 8];
                const rewardCoins = rewards[crypto.randomInt(0, rewards.length)];
                const newBal = (Number(user.balance) || 0) + rewardCoins;
                const nextAt = now + FREE_CASE_COOLDOWN_MS;

                const upd = await client.query(
                    'UPDATE users SET balance = $1, next_tg_case_at = $2 WHERE tg_id = $3 RETURNING *',
                    [newBal, nextAt, user.tg_id]
                );
                await client.query('COMMIT');

                const payload = await buildUserPayload(upd.rows[0]);
                payload.isFreeCoinDrop = true;
                payload.rewardCoins = rewardCoins;
                payload.drops = [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }];
                return res.json(payload);
            }

            if (caseObj.type === 'free_nick') {
                if (Number(user.next_nick_case_at) > now) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({ error: 'Бесплатный кейс за тег в нике ещё на перезарядке (24ч)' });
                }
                const rewards = caseObj.rewards || [2, 3, 4, 5, 6, 7, 8];
                const rewardCoins = rewards[crypto.randomInt(0, rewards.length)];
                const newBal = (Number(user.balance) || 0) + rewardCoins;
                const nextAt = now + FREE_CASE_COOLDOWN_MS;

                const upd = await client.query(
                    'UPDATE users SET balance = $1, next_nick_case_at = $2 WHERE tg_id = $3 RETURNING *',
                    [newBal, nextAt, user.tg_id]
                );
                await client.query('COMMIT');

                const payload = await buildUserPayload(upd.rows[0]);
                payload.isFreeCoinDrop = true;
                payload.rewardCoins = rewardCoins;
                payload.drops = [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }];
                return res.json(payload);
            }

            const totalCost = caseObj.price * mult;
            const curBal = Number(user.balance) || 0;
            const inv = Array.isArray(user.inventory) ? [...user.inventory] : [];

            if (curBal < totalCost) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Недостаточно монет на балансе' });
            }
            if (inv.length + mult > 100) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Инвентарь переполнен (макс. 100)' });
            }

            const minPrice = Math.floor(caseObj.price * CASE_MIN_DROP_RATIO);
            const poolItems = (caseObj.poolIds || []).map(id => BRAINROT_MAP.get(id)).filter(b => b && b.price >= minPrice);
            const activePool = poolItems.length ? poolItems : BRAINROTS.slice(0, 5);
            const cheapPool = activePool.filter(b => b.price <= caseObj.price);
            const expensivePool = activePool.filter(b => b.price > caseObj.price);

            const canWithdrawNow = Boolean(user.has_qualifying_deposit) && (Number(user.total_deposited) || 0) >= MIN_DEPOSIT_FOR_WITHDRAW;
            let bestDrop = user.best_drop || null;
            const drops = [];

            for (let i = 0; i < mult; i++) {
                const roll = crypto.randomInt(0, 10000) / 10000;
                const pickFrom = (roll < CASE_PROFIT_CHANCE && expensivePool.length)
                    ? expensivePool
                    : (cheapPool.length ? cheapPool : activePool);
                const won = pickFrom[crypto.randomInt(0, pickFrom.length)];
                const newItem = {
                    uid: uid(),
                    brainrotId: won.id,
                    withdrawableEligible: canWithdrawNow && WITHDRAWABLE_IDS.includes(won.id)
                };
                inv.push(newItem);
                drops.push({ brainrotId: won.id, price: won.price });
                if (!bestDrop || won.price > (Number(bestDrop.price) || 0)) {
                    bestDrop = { id: won.id, name: won.name, price: won.price };
                }
            }

            const balanceAfterDebit = curBal - totalCost;
            const upd = await client.query(
                'UPDATE users SET balance = $1, inventory = $2::jsonb, best_drop = $3::jsonb WHERE tg_id = $4 RETURNING *',
                [balanceAfterDebit, JSON.stringify(inv), JSON.stringify(bestDrop), user.tg_id]
            );
            await client.query('COMMIT');

            const payload = await buildUserPayload(upd.rows[0]);
            payload.balanceAfterDebit = balanceAfterDebit;
            payload.drops = drops;
            res.json(payload);
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Case open error:', err);
            res.status(500).json({ error: 'Ошибка открытия кейса' });
        } finally {
            client.release();
        }
    } catch (err) {
        console.error('Case open outer error:', err);
        res.status(500).json({ error: 'Ошибка открытия кейса' });
    }
});

app.post('/api/upgrade', authMiddleware, async (req, res) => {
    const sourceUid = String(req.body?.sourceUid || '');
    const targetBrainrotId = String(req.body?.targetBrainrotId || '');
    const targetBr = BRAINROT_MAP.get(targetBrainrotId);
    if (!sourceUid || !targetBr) return res.status(400).json({ error: 'Неверные параметры апгрейда' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.dbUser.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? [...user.inventory] : [];
        const srcIdx = inv.findIndex(i => i.uid === sourceUid);

        if (srcIdx === -1) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Исходный предмет не найден' });
        }

        const srcEntry = inv[srcIdx];
        const srcBr = BRAINROT_MAP.get(srcEntry.brainrotId);
        if (!srcBr || targetBr.price <= srcBr.price) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Цель должна быть дороже исходного предмета' });
        }

        const chance = Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(((srcBr.price / targetBr.price) * RTP_FACTOR * 100).toFixed(2))));
        const roll = crypto.randomInt(0, 10000) / 100;
        const win = roll < chance;

        const winZoneDeg = (chance / 100) * 360;
        let stopDeg;
        if (win) {
            const margin = Math.min(3, winZoneDeg * 0.15);
            stopDeg = margin + (crypto.randomInt(0, 10000) / 10000) * Math.max(1, winZoneDeg - margin * 2);
        } else {
            const loseSpan = 360 - winZoneDeg;
            const margin = Math.min(4, loseSpan * 0.12);
            stopDeg = winZoneDeg + margin + (crypto.randomInt(0, 10000) / 10000) * Math.max(1, loseSpan - margin * 2);
        }

        inv.splice(srcIdx, 1);
        let bestDrop = user.best_drop || null;
        if (win) {
            const canWithdrawNow = Boolean(user.has_qualifying_deposit) && (Number(user.total_deposited) || 0) >= MIN_DEPOSIT_FOR_WITHDRAW;
            inv.push({
                uid: uid(),
                brainrotId: targetBr.id,
                withdrawableEligible: canWithdrawNow && WITHDRAWABLE_IDS.includes(targetBr.id)
            });
            if (!bestDrop || targetBr.price > (Number(bestDrop.price) || 0)) {
                bestDrop = { id: targetBr.id, name: targetBr.name, price: targetBr.price };
            }
        }

        const upd = await client.query(
            'UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb WHERE tg_id = $3 RETURNING *',
            [JSON.stringify(inv), JSON.stringify(bestDrop), user.tg_id]
        );
        await client.query('COMMIT');

        const payload = await buildUserPayload(upd.rows[0]);
        payload.win = win;
        payload.chance = chance;
        payload.stopDeg = Number(stopDeg.toFixed(2));
        res.json(payload);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Upgrade error:', err);
        res.status(500).json({ error: 'Ошибка выполнения апгрейда' });
    } finally {
        client.release();
    }
});

app.post('/api/promos/redeem', authMiddleware, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    if (!code) return res.status(400).json({ error: 'Введите промокод' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const pRes = await client.query('SELECT * FROM promos WHERE code = $1 FOR UPDATE', [code]);
        const promo = pRes.rows[0];
        if (!promo) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Промокод не найден' });
        }

        const usedBy = Array.isArray(promo.used_by) ? promo.used_by : [];
        if (usedBy.includes(Number(req.dbUser.tg_id))) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Вы уже активировали этот промокод' });
        }
        if (Number(promo.used_count) >= Number(promo.max_uses)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Лимит активаций промокода исчерпан' });
        }

        usedBy.push(Number(req.dbUser.tg_id));
        await client.query(
            'UPDATE promos SET used_count = used_count + 1, used_by = $1::jsonb WHERE code = $2',
            [JSON.stringify(usedBy), code]
        );

        const uRes = await client.query(
            'UPDATE users SET balance = balance + $1 WHERE tg_id = $2 RETURNING *',
            [Number(promo.reward_coins), req.dbUser.tg_id]
        );
        await client.query('COMMIT');

        const payload = await buildUserPayload(uRes.rows[0]);
        payload.code = code;
        payload.rewardCoins = Number(promo.reward_coins);
        res.json(payload);
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Promo redeem error:', err);
        res.status(500).json({ error: 'Ошибка активации промокода' });
    } finally {
        client.release();
    }
});

app.post('/api/deposits', authMiddleware, async (req, res) => {
    try {
        const robloxNick = String(req.body?.robloxNick || '').trim();
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
        if (!ROBLOX_NICK_RE.test(robloxNick)) {
            return res.status(400).json({ error: 'Некорректный ник Roblox (3–20 символов)' });
        }

        let totalQty = 0;
        let totalCoins = 0;
        const parsedItems = [];
        for (const r of rawItems) {
            const catItem = DEPOSIT_CATALOG.find(c => c.id === r.id);
            const qty = Math.max(0, Math.min(10, Math.round(Number(r.qty) || 0)));
            if (catItem && qty > 0) {
                totalQty += qty;
                totalCoins += catItem.price * qty;
                parsedItems.push({ id: catItem.id, name: catItem.name, price: catItem.price, qty });
            }
        }
        if (totalQty < 1 || totalQty > 10) {
            return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
        }

        const depId = `DEP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const username = req.dbUser.username || `id${req.dbUser.tg_id}`;

        const ins = await pool.query(`
            INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending_operator')
            RETURNING *
        `, [depId, req.dbUser.tg_id, username, robloxNick, JSON.stringify(parsedItems), totalCoins]);

        if (ADMIN_CHAT_ID) {
            notifyTelegramAsync('sendMessage', {
                chat_id: ADMIN_CHAT_ID,
                text: `Новая заявка на пополнение ${depId}\nИгрок: @${username}\nRoblox: ${robloxNick}\nПредметы: ${parsedItems.map(i => `${i.name} x${i.qty}`).join(', ')}\nСумма: ${totalCoins} монет`
            });
        }

        const row = ins.rows[0];
        res.json({
            ok: true,
            deposit: {
                id: row.id,
                status: row.status,
                robloxNick: row.roblox_nick,
                items: row.items,
                totalCoins: Number(row.total_coins),
                operatorTargetNick: row.operator_target_nick || '',
                tradeExpiresAt: Number(row.trade_expires_at) || 0
            }
        });
    } catch (err) {
        console.error('Deposit create error:', err);
        res.status(500).json({ error: 'Ошибка создания заявки на пополнение' });
    }
});

app.get('/api/deposits/my', authMiddleware, async (req, res) => {
    try {
        const depId = String(req.query?.id || '');
        const dRes = await pool.query('SELECT * FROM deposits WHERE id = $1 AND tg_id = $2', [depId, req.dbUser.tg_id]);
        const row = dRes.rows[0];
        if (!row) return res.status(404).json({ error: 'Заявка не найдена' });

        if (row.status === 'waiting_trade' && Number(row.trade_expires_at) > 0 && Date.now() > Number(row.trade_expires_at)) {
            await pool.query("UPDATE deposits SET status = 'expired' WHERE id = $1", [row.id]);
            row.status = 'expired';
        }

        res.json({
            ok: true,
            deposit: {
                id: row.id,
                status: row.status,
                robloxNick: row.roblox_nick,
                items: row.items,
                totalCoins: Number(row.total_coins),
                operatorTargetNick: row.operator_target_nick || '',
                tradeExpiresAt: Number(row.trade_expires_at) || 0
            }
        });
    } catch (err) {
        console.error('Deposit status error:', err);
        res.status(500).json({ error: 'Ошибка проверки заявки' });
    }
});

app.post('/api/withdrawals', authMiddleware, async (req, res) => {
    const robloxNick = String(req.body?.robloxNick || '').trim();
    const itemUids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.map(String) : [];
    if (!ROBLOX_NICK_RE.test(robloxNick)) {
        return res.status(400).json({ error: 'Некорректный ник Roblox' });
    }
    if (!itemUids.length) return res.status(400).json({ error: 'Не выбраны предметы' });

    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const sRes = await client.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1');
        if (!(sRes.rows[0]?.withdrawals_enabled ?? true)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Вывод временно отключён администратором' });
        }

        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.dbUser.tg_id]);
        const user = uRes.rows[0];
        const totalDep = Number(user.total_deposited) || 0;
        if (!user.has_qualifying_deposit || totalDep < MIN_DEPOSIT_FOR_WITHDRAW) {
            await client.query('ROLLBACK');
            return res.status(403).json({ error: `Для вывода требуется пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
        }

        const inv = Array.isArray(user.inventory) ? user.inventory : [];
        const activeW = await client.query(
            "SELECT items FROM withdrawals WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')",
            [user.tg_id]
        );
        const alreadyQueued = new Set();
        for (const r of activeW.rows) {
            for (const it of (r.items || [])) alreadyQueued.add(String(it.uid));
        }

        const chosenItems = [];
        let totalPrice = 0;
        for (const u of itemUids) {
            if (alreadyQueued.has(u)) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Один из предметов уже в очереди' });
            }
            const entry = inv.find(i => i.uid === u);
            const br = entry ? BRAINROT_MAP.get(entry.brainrotId) : null;
            if (!entry || !br || !entry.withdrawableEligible || !WITHDRAWABLE_IDS.includes(br.id)) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Один из предметов недоступен для вывода' });
            }
            chosenItems.push({ uid: entry.uid, brainrotId: br.id, name: br.name, price: br.price });
            totalPrice += br.price;
        }

        const wId = `WDR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const username = user.username || `id${user.tg_id}`;

        await client.query(`
            INSERT INTO withdrawals (id, tg_id, username, roblox_nick, items, total_price, status)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'queued')
        `, [wId, user.tg_id, username, robloxNick, JSON.stringify(chosenItems), totalPrice]);

        const qCount = await client.query("SELECT COUNT(*)::int AS cnt FROM withdrawals WHERE status IN ('queued', 'waiting_trade')");
        const position = qCount.rows[0]?.cnt || 1;
        await client.query('COMMIT');

        if (ADMIN_CHAT_ID) {
            notifyTelegramAsync('sendMessage', {
                chat_id: ADMIN_CHAT_ID,
                text: `Новая заявка на вывод ${wId} (#${position})\nИгрок: @${username}\nRoblox: ${robloxNick}\nПредметы: ${chosenItems.map(i => i.name).join(', ')}\nСумма: ${totalPrice} монет`
            });
        }

        res.json({ ok: true, request: { id: wId, position } });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Withdraw create error:', err);
        res.status(500).json({ error: 'Ошибка создания заявки на вывод' });
    } finally {
        client.release();
    }
});

/* ================= АДМИН-РОУТЫ ================= */
app.get('/api/admin/stats', authMiddleware, adminOnly, async (req, res) => {
    try {
        const cntRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM users');
        res.json({
            ok: true,
            onlineCount: getOnlineCount(),
            totalUsers: cntRes.rows[0]?.cnt || 1
        });
    } catch (err) {
        console.error('Admin stats error:', err);
        res.status(500).json({ error: 'Ошибка получения статистики' });
    }
});

app.post('/api/admin/grant-coins', authMiddleware, adminOnly, async (req, res) => {
    try {
        const coins = Math.max(1, Math.min(1000000, Math.round(Number(req.body?.coins) || 0)));
        const countAsDeposit = Boolean(req.body?.countAsDeposit);

        const upd = await pool.query(`
            UPDATE users
            SET balance = balance + $1,
                total_deposited = total_deposited + $2,
                has_qualifying_deposit = CASE WHEN $2 > 0 AND (total_deposited + $2) >= $3 THEN TRUE ELSE has_qualifying_deposit END
            WHERE tg_id = $4
            RETURNING *
        `, [coins, countAsDeposit ? coins : 0, MIN_DEPOSIT_FOR_WITHDRAW, req.dbUser.tg_id]);

        res.json(await buildUserPayload(upd.rows[0]));
    } catch (err) {
        console.error('Admin grant-coins error:', err);
        res.status(500).json({ error: 'Ошибка начисления монет' });
    }
});

app.post('/api/admin/global-grant', authMiddleware, adminOnly, async (req, res) => {
    try {
        const coins = Math.max(1, Math.min(1000000, Math.round(Number(req.body?.coins) || 0)));
        const countAsDeposit = Boolean(req.body?.countAsDeposit);

        const updAll = await pool.query(`
            UPDATE users
            SET balance = balance + $1,
                total_deposited = total_deposited + $2,
                has_qualifying_deposit = CASE WHEN $2 > 0 AND (total_deposited + $2) >= $3 THEN TRUE ELSE has_qualifying_deposit END
        `, [coins, countAsDeposit ? coins : 0, MIN_DEPOSIT_FOR_WITHDRAW]);

        const me = await pool.query('SELECT * FROM users WHERE tg_id = $1', [req.dbUser.tg_id]);
        const payload = await buildUserPayload(me.rows[0]);
        payload.affectedUsers = updAll.rowCount || 0;
        res.json(payload);
    } catch (err) {
        console.error('Admin global-grant error:', err);
        res.status(500).json({ error: 'Ошибка массового начисления' });
    }
});

app.post('/api/admin/global-reset', authMiddleware, adminOnly, async (req, res) => {
    try {
        const updAll = await pool.query('UPDATE users SET balance = 0');
        const me = await pool.query('SELECT * FROM users WHERE tg_id = $1', [req.dbUser.tg_id]);
        const payload = await buildUserPayload(me.rows[0]);
        payload.affectedUsers = updAll.rowCount || 0;
        res.json(payload);
    } catch (err) {
        console.error('Admin global-reset error:', err);
        res.status(500).json({ error: 'Ошибка сброса баланса' });
    }
});

app.post('/api/admin/grant-item', authMiddleware, adminOnly, async (req, res) => {
    const client = await pool.connect();
    try {
        const brainrotId = String(req.body?.brainrotId || '');
        const br = BRAINROT_MAP.get(brainrotId);
        if (!br) return res.status(400).json({ error: 'Предмет не найден' });

        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.dbUser.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? [...user.inventory] : [];
        const canW = Boolean(user.has_qualifying_deposit) && (Number(user.total_deposited) || 0) >= MIN_DEPOSIT_FOR_WITHDRAW;
        inv.push({
            uid: uid(),
            brainrotId: br.id,
            withdrawableEligible: canW && WITHDRAWABLE_IDS.includes(br.id)
        });

        let bestDrop = user.best_drop || null;
        if (!bestDrop || br.price > (Number(bestDrop.price) || 0)) {
            bestDrop = { id: br.id, name: br.name, price: br.price };
        }

        const upd = await client.query(
            'UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb WHERE tg_id = $3 RETURNING *',
            [JSON.stringify(inv), JSON.stringify(bestDrop), req.dbUser.tg_id]
        );
        await client.query('COMMIT');
        res.json(await buildUserPayload(upd.rows[0]));
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Admin grant-item error:', err);
        res.status(500).json({ error: 'Ошибка выдачи предмета' });
    } finally {
        client.release();
    }
});

app.get('/api/admin/promos', authMiddleware, adminOnly, async (req, res) => {
    try {
        const pRes = await pool.query('SELECT * FROM promos ORDER BY created_at DESC');
        res.json({
            ok: true,
            promos: pRes.rows.map(p => ({
                code: p.code,
                rewardCoins: Number(p.reward_coins),
                maxUses: Number(p.max_uses),
                usedCount: Number(p.used_count)
            }))
        });
    } catch (err) {
        console.error('Admin promos list error:', err);
        res.status(500).json({ error: 'Ошибка загрузки промокодов' });
    }
});

app.post('/api/admin/promos/create', authMiddleware, adminOnly, async (req, res) => {
    try {
        const code = String(req.body?.code || '').trim().toUpperCase();
        const rewardCoins = Math.max(1, Math.min(1000000, Math.round(Number(req.body?.rewardCoins) || 0)));
        const maxUses = Math.max(1, Math.min(100000, Math.round(Number(req.body?.maxUses) || 1)));
        if (!code || code.length < 2) return res.status(400).json({ error: 'Введите корректный код' });

        await pool.query(`
            INSERT INTO promos (code, reward_coins, max_uses)
            VALUES ($1, $2, $3)
            ON CONFLICT (code) DO UPDATE SET reward_coins = EXCLUDED.reward_coins, max_uses = EXCLUDED.max_uses
        `, [code, rewardCoins, maxUses]);

        res.json({ ok: true });
    } catch (err) {
        console.error('Admin promo create error:', err);
        res.status(500).json({ error: 'Ошибка создания промокода' });
    }
});

app.post('/api/admin/promos/delete', authMiddleware, adminOnly, async (req, res) => {
    try {
        const code = String(req.body?.code || '').trim().toUpperCase();
        await pool.query('DELETE FROM promos WHERE code = $1', [code]);
        res.json({ ok: true });
    } catch (err) {
        console.error('Admin promo delete error:', err);
        res.status(500).json({ error: 'Ошибка удаления промокода' });
    }
});

app.get('/api/admin/deposits', authMiddleware, adminOnly, async (req, res) => {
    try {
        const dRes = await pool.query('SELECT * FROM deposits ORDER BY created_at DESC LIMIT 50');
        res.json({
            ok: true,
            deposits: dRes.rows.map(d => ({
                id: d.id,
                username: d.username,
                robloxNick: d.roblox_nick,
                items: d.items,
                totalCoins: Number(d.total_coins),
                status: d.status,
                operatorTargetNick: d.operator_target_nick || ''
            }))
        });
    } catch (err) {
        console.error('Admin deposits list error:', err);
        res.status(500).json({ error: 'Ошибка загрузки пополнений' });
    }
});

app.post('/api/admin/deposits/assign', authMiddleware, adminOnly, async (req, res) => {
    try {
        const depositId = String(req.body?.depositId || '');
        const targetNick = String(req.body?.targetNick || '').trim();
        if (!targetNick) return res.status(400).json({ error: 'Укажите ник оператора' });

        const expiresAt = Date.now() + 5 * 60 * 1000;
        const upd = await pool.query(`
            UPDATE deposits
            SET status = 'waiting_trade', operator_target_nick = $1, trade_expires_at = $2
            WHERE id = $3 AND status IN ('pending_operator', 'waiting_trade')
            RETURNING *
        `, [targetNick, expiresAt, depositId]);

        const row = upd.rows[0];
        if (!row) {
            return res.status(400).json({ error: 'Заявка недоступна для назначения трейда' });
        }

        notifyTelegramAsync('sendMessage', {
            chat_id: row.tg_id,
            text: `По заявке ${row.id} назначен трейд!\nУ вас есть 5 минут, чтобы передать предметы на аккаунт Roblox: ${targetNick}`
        });
        res.json({ ok: true });
    } catch (err) {
        console.error('Admin deposit assign error:', err);
        res.status(500).json({ error: 'Ошибка назначения трейда' });
    }
});

app.post('/api/admin/deposits/complete', authMiddleware, adminOnly, async (req, res) => {
    const depositId = String(req.body?.depositId || '');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const dRes = await client.query('SELECT * FROM deposits WHERE id = $1 FOR UPDATE', [depositId]);
        const dep = dRes.rows[0];
        if (!dep || dep.status === 'completed') {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Заявка уже выполнена или не найдена' });
        }

        const coins = Number(dep.total_coins) || 0;
        await client.query("UPDATE deposits SET status = 'completed' WHERE id = $1", [depositId]);
        await client.query(`
            UPDATE users
            SET balance = balance + $1,
                total_deposited = total_deposited + $1,
                has_qualifying_deposit = CASE WHEN (total_deposited + $1) >= $2 THEN TRUE ELSE has_qualifying_deposit END
            WHERE tg_id = $3
        `, [coins, MIN_DEPOSIT_FOR_WITHDRAW, dep.tg_id]);
        await client.query('COMMIT');

        notifyTelegramAsync('sendMessage', {
            chat_id: dep.tg_id,
            text: `Пополнение по заявке ${dep.id} выполнено! Начислено +${coins} монет.`
        });
        res.json({ ok: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Deposit complete error:', err);
        res.status(500).json({ error: 'Ошибка подтверждения пополнения' });
    } finally {
        client.release();
    }
});

app.get('/api/admin/withdrawals', authMiddleware, adminOnly, async (req, res) => {
    try {
        const [sRes, wRes] = await Promise.all([
            pool.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1'),
            pool.query(`
                SELECT *, ROW_NUMBER() OVER (ORDER BY created_at ASC) AS pos
                FROM withdrawals
                WHERE status IN ('queued', 'waiting_trade')
                ORDER BY created_at ASC
            `)
        ]);
        res.json({
            ok: true,
            withdrawalsEnabled: sRes.rows[0]?.withdrawals_enabled ?? true,
            queue: wRes.rows.map(w => ({
                id: w.id,
                position: Number(w.pos),
                username: w.username,
                robloxNick: w.roblox_nick,
                items: w.items,
                brainrotName: (w.items || []).map(i => i.name).join(', '),
                brainrotPrice: Number(w.total_price),
                status: w.status,
                operatorTargetNick: w.operator_target_nick || ''
            }))
        });
    } catch (err) {
        console.error('Admin withdrawals list error:', err);
        res.status(500).json({ error: 'Ошибка загрузки очереди вывода' });
    }
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, adminOnly, async (req, res) => {
    try {
        const enabled = Boolean(req.body?.enabled);
        await pool.query('UPDATE app_settings SET withdrawals_enabled = $1 WHERE id = 1', [enabled]);
        res.json({ ok: true, withdrawalsEnabled: enabled });
    } catch (err) {
        console.error('Admin withdrawals toggle error:', err);
        res.status(500).json({ error: 'Ошибка переключения выводов' });
    }
});

app.post('/api/admin/withdrawals/assign', authMiddleware, adminOnly, async (req, res) => {
    try {
        const withdrawId = String(req.body?.withdrawId || '');
        const targetNick = String(req.body?.targetNick || '').trim();
        if (!targetNick) return res.status(400).json({ error: 'Укажите ник оператора' });

        const expiresAt = Date.now() + 5 * 60 * 1000;
        const upd = await pool.query(`
            UPDATE withdrawals
            SET status = 'waiting_trade', operator_target_nick = $1, trade_expires_at = $2
            WHERE id = $3 AND status IN ('queued', 'waiting_trade')
            RETURNING *
        `, [targetNick, expiresAt, withdrawId]);

        const row = upd.rows[0];
        if (!row) {
            return res.status(400).json({ error: 'Заявка на вывод не активна' });
        }

        notifyTelegramAsync('sendMessage', {
            chat_id: row.tg_id,
            text: `По заявке на вывод ${row.id} назначен ник: ${targetNick}\nУ вас есть 5 минут, чтобы отправить заявку в друзья в Roblox!`
        });
        res.json({ ok: true });
    } catch (err) {
        console.error('Admin withdrawal assign error:', err);
        res.status(500).json({ error: 'Ошибка назначения ника на вывод' });
    }
});

app.post('/api/admin/withdrawals/complete', authMiddleware, adminOnly, async (req, res) => {
    const withdrawId = String(req.body?.withdrawId || '');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const wRes = await client.query('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [withdrawId]);
        const w = wRes.rows[0];
        if (!w || !['queued', 'waiting_trade'].includes(w.status)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Заявка не активна' });
        }

        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [w.tg_id]);
        const user = uRes.rows[0];
        if (user) {
            const removeUids = new Set((w.items || []).map(i => String(i.uid)));
            const nextInv = (Array.isArray(user.inventory) ? user.inventory : []).filter(i => !removeUids.has(String(i.uid)));
            await client.query('UPDATE users SET inventory = $1::jsonb WHERE tg_id = $2', [JSON.stringify(nextInv), user.tg_id]);
        }

        await client.query("UPDATE withdrawals SET status = 'completed' WHERE id = $1", [withdrawId]);
        await client.query('COMMIT');

        notifyTelegramAsync('sendMessage', {
            chat_id: w.tg_id,
            text: `Вывод по заявке ${w.id} успешно завершён!`
        });
        res.json({ ok: true });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error('Withdraw complete error:', err);
        res.status(500).json({ error: 'Ошибка завершения вывода' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/withdrawals/cancel', authMiddleware, adminOnly, async (req, res) => {
    try {
        const withdrawId = String(req.body?.withdrawId || '');
        const upd = await pool.query(`
            UPDATE withdrawals
            SET status = 'cancelled'
            WHERE id = $1 AND status IN ('queued', 'waiting_trade')
            RETURNING *
        `, [withdrawId]);

        if (!upd.rows[0]) {
            return res.status(400).json({ error: 'Заявка не активна или уже закрыта' });
        }

        notifyTelegramAsync('sendMessage', {
            chat_id: upd.rows[0].tg_id,
            text: `Заявка на вывод ${withdrawId} была отменена оператором. Предметы снова доступны в вашем инвентаре.`
        });
        res.json({ ok: true });
    } catch (err) {
        console.error('Admin withdrawal cancel error:', err);
        res.status(500).json({ error: 'Ошибка отмены вывода' });
    }
});

app.post('/telegram/webhook', async (req, res) => {
    try {
        if (WEBHOOK_SECRET && req.headers['x-telegram-bot-api-secret-token'] !== WEBHOOK_SECRET) {
            return res.status(403).end();
        }
        const msg = req.body?.message;
        if (msg?.text && msg.text.startsWith('/start') && msg.chat?.id) {
            const caption = 'Добро пожаловать в BRAINROT AERO!\nОткрывай кейсы, прокачивай брейнротов в апгрейдере и выводи лучшие дропы в Roblox.';
            const replyMarkup = {
                inline_keyboard: [[{ text: 'Открыть BrainAero', web_app: { url: WEBAPP_URL } }]]
            };
            if (BANNER_URL) {
                notifyTelegramAsync('sendPhoto', {
                    chat_id: msg.chat.id,
                    photo: BANNER_URL,
                    caption,
                    reply_markup: replyMarkup
                });
            } else {
                notifyTelegramAsync('sendMessage', {
                    chat_id: msg.chat.id,
                    text: caption,
                    reply_markup: replyMarkup
                });
            }
        }
        res.json({ ok: true });
    } catch (err) {
        console.error('Webhook error:', err);
        res.json({ ok: true });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

initDatabase()
    .then(async () => {
        app.listen(PORT, '0.0.0.0', () => {
            console.log(`BrainAero listening on port ${PORT}`);
        });
        if (BOT_TOKEN && WEBAPP_URL) {
            const hookUrl = `${WEBAPP_URL.replace(/\/+$/, '')}/telegram/webhook`;
            await tgApi('setWebhook', {
                url: hookUrl,
                ...(WEBHOOK_SECRET ? { secret_token: WEBHOOK_SECRET } : {})
            });
        }
    })
    .catch(err => {
        console.error('Failed to initialize database:', err);
        process.exit(1);
    });
