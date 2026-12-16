const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = Number(process.env.PORT) || 10000;

const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const ADMIN_USERNAME = String(process.env.ADMIN_USERNAME || 'Saintezz7').replace(/^@/, '').toLowerCase();

const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const MAX_INVENTORY_SIZE = 100;

const BRAINROTS = [
  { id: 'rose_base', name: 'Rose Base', price: 2, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/RoseBase.webp?raw=true' },
  { id: 'la_grande', name: 'La Grande Combination', price: 4, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lagrande.webp?raw=true' },
  { id: 'summer_base', name: 'Summer Base', price: 4, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/SummerBase.webp?raw=true' },
  { id: 'taco_base', name: 'Taco Base', price: 6, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/TacoBase.webp?raw=true' },
  { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 8, img: 'https://github.com/forerer-afk/brainroterX/blob/main/nuclearo.png?raw=true' },
  { id: 'pot_of_gold_base', name: 'Pot Of Gold Base', price: 9, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/PotOfGoldBase.webp?raw=true' },
  { id: 'tang_tang', name: 'Tang Tang Keletang', price: 12, img: 'https://github.com/forerer-afk/brainroterX/blob/main/tangtang.png?raw=true' },
  { id: 'bunny_base', name: 'Bunny Base', price: 13, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/BunnyBase.webp?raw=true' },
  { id: 'tictac_sahur', name: 'TicTac Sahur', price: 15, img: 'https://github.com/forerer-afk/brainroterX/blob/main/tictacsahur.png?raw=true' },
  { id: 'ventoliero', name: 'Ventoliero Pavonero', price: 21, img: 'https://github.com/forerer-afk/brainroterX/blob/main/ventolieropavlino.png?raw=true' },
  { id: 'orcaledon', name: 'Orcaledon', price: 25, img: 'https://github.com/forerer-afk/brainroterX/blob/main/orcaledon.png?raw=true' },
  { id: 'yes_my_examen', name: 'Yes my Examen', price: 28, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/YesExamine.webp?raw=true' },
  { id: 'money_puggy', name: 'Money Money Puggy', price: 29, img: 'https://github.com/forerer-afk/brainroterX/blob/main/moneymoneypuggy.png?raw=true' },
  { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lavadorito.png?raw=true' },
  { id: 'la_jolly_grande', name: 'La Jolly Grande', price: 41, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lajollygrande.png?raw=true' },
  { id: 'garama', name: 'Garama and Madundung', price: 46, img: 'https://github.com/forerer-afk/brainroterX/blob/main/garama.png?raw=true' },
  { id: 'gold_gold_gold', name: 'Gold Gold Gold', price: 51, img: 'https://github.com/forerer-afk/brainroterX/blob/main/goldgoldgold.png?raw=true' },
  { id: 'boppin_bunny', name: 'Boppin Bunny', price: 58, img: 'https://github.com/forerer-afk/brainroterX/blob/main/bupinbani.png?raw=true' },
  { id: 'burguro', name: 'Burguro and Fryuro', price: 69, img: 'https://github.com/forerer-afk/brainroterX/blob/main/burguru.png?raw=true' },
  { id: 'celestial_pegasus', name: 'Celestial Pegasus', price: 81, img: 'https://github.com/forerer-afk/brainroterX/blob/main/celestialpegasus.png?raw=true' },
  { id: 'capitano_moby', name: 'Capitano Moby', price: 102, img: 'https://github.com/forerer-afk/brainroterX/blob/main/capitano.png?raw=true' },
  { id: 'los_amigos_new', name: 'Los Amigos', price: 121, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/LosAmigos.webp?raw=true' },
  { id: 'noo_my_examen', name: 'Noo my Examen', price: 123, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/NooExamen.webp?raw=true' },
  { id: 'cerberus', name: 'Cerberus', price: 131, img: 'https://github.com/forerer-afk/brainroterX/blob/main/cerberus.png?raw=true' },
  { id: 'cooki_and_milki', name: 'Cooki and Milki', price: 159, img: 'https://github.com/forerer-afk/brainroterX/blob/main/cookiandmilki.png?raw=true' },
  { id: 'jolly_jolly_sahur', name: 'Jolly Jolly Sahur', price: 201, img: 'https://github.com/forerer-afk/brainroterX/blob/main/jollyjollysahur.png?raw=true' },
  { id: 'los_amigos_orig', name: 'Los Amigos', price: 241, img: 'https://github.com/forerer-afk/brainroterX/blob/main/losamigos.png?raw=true' },
  { id: 'rico_dinero', name: 'Rico Dinero', price: 290, img: 'https://github.com/forerer-afk/brainroterX/blob/main/ricodinero2.png?raw=true' },
  { id: 'quackini_snakini', name: 'Quackini Snakini', price: 291, img: 'https://github.com/andsa1yzl-hash/BrainAero/blob/main/Brainrots/QuackiniSnakini.webp?raw=true' },
  { id: 'steakini_fattini', name: 'Steakini Fattini', price: 340, img: 'https://github.com/forerer-afk/brainroterX/blob/main/stekinifatini.png?raw=true' },
  { id: 'la_casa_boo', name: 'La Casa Boo', price: 410, img: 'https://github.com/forerer-afk/brainroterX/blob/main/lacasaboo2.png?raw=true' },
  { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 640, img: 'https://github.com/forerer-afk/brainroterX/blob/main/dragoncannelloni.png?raw=true' },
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

const DEPOSIT_PRICES = new Map([
  ['dep_garama', { name: 'Garama and Madundung', price: 51 }],
  ['dep_cerberus', { name: 'Cerberus', price: 121 }],
  ['dep_capitano', { name: 'Capitano Moby', price: 110 }],
  ['dep_dragon', { name: 'Dragon Cannelloni', price: 950 }]
]);

const WITHDRAWABLE_IDS = new Set(['garama', 'burguro', 'cerberus', 'dragon_cannelloni']);
const WITHDRAWABLE_NAMES = new Set([
  'Garama and Madundung',
  'Burguro and Fryuro',
  'Cerberus',
  'Dragon Cannelloni'
]);

const pool = DATABASE_URL
  ? new Pool({
      connectionString: DATABASE_URL,
      ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false }
    })
  : null;

const memoryStore = {
  users: new Map(),
  deposits: [],
  withdrawals: [],
  withdrawalsEnabled: true,
  logs: []
};

function addServerLog(msg) {
  const stamp = new Date().toISOString().slice(11, 19);
  memoryStore.logs.push(`[${stamp}] ${String(msg || '').slice(0, 220)}`);
  if (memoryStore.logs.length > 200) memoryStore.logs.shift();
}

function makeUid(prefix = 'it') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function calcUpgradeChance(sourcePrice, targetPrice) {
  if (!sourcePrice || !targetPrice || targetPrice <= sourcePrice) return 0;
  const raw = (sourcePrice / targetPrice) * RTP_FACTOR * 100;
  return Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(raw.toFixed(2))));
}

function getCasePool(c) {
  const minAllowed = Math.floor(c.price * 0.35);
  const items = c.poolIds
    .map(id => BRAINROT_MAP.get(id))
    .filter(b => b && b.price >= minAllowed);
  return items.length > 0 ? items : BRAINROTS.slice(0, 5);
}

function rollCaseItem(c) {
  const poolItems = getCasePool(c);
  const cheapItems = poolItems.filter(b => b.price < c.price);
  const profitItems = poolItems.filter(b => b.price >= c.price);

  const isProfit = profitItems.length > 0 && (cheapItems.length === 0 || Math.random() < 0.31);
  const bucket = isProfit ? profitItems : cheapItems;

  const weights = bucket.map(b => 1 / Math.pow(Math.max(1, b.price), 0.85));
  const totalW = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * totalW;
  for (let i = 0; i < bucket.length; i++) {
    r -= weights[i];
    if (r <= 0) return bucket[i];
  }
  return bucket[bucket.length - 1];
}

function verifyTelegramInitData(initData) {
  if (!initData || !BOT_TOKEN) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;
    params.delete('hash');

    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    const a = Buffer.from(computedHash, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const userRaw = params.get('user');
    if (!userRaw) return null;
    return JSON.parse(userRaw);
  } catch (e) {
    return null;
  }
}

function resolveUserContext(req) {
  const initData = String(req.headers['x-telegram-init-data'] || '').trim();
  const verifiedUser = verifyTelegramInitData(initData);

  if (verifiedUser && verifiedUser.id) {
    const username = String(verifiedUser.username || `id${verifiedUser.id}`).replace(/^@/, '');
    const userId = String(verifiedUser.id);
    const isAdmin = username.toLowerCase() === ADMIN_USERNAME;
    return { userId, username, isAdmin, verified: true };
  }

  if (!BOT_TOKEN) {
    const rawUser = String(req.headers['x-telegram-username'] || 'guest').replace(/^@/, '').trim() || 'guest';
    const userId = `dev_${rawUser.toLowerCase()}`;
    const isAdmin = rawUser.toLowerCase() === ADMIN_USERNAME;
    return { userId, username: rawUser, isAdmin, verified: true };
  }

  return null;
}

async function initDatabase() {
  if (!pool) {
    addServerLog('DATABASE_URL не задан, используется in-memory хранилище');
    return;
  }
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ba_users (
        user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL DEFAULT '',
        balance INTEGER NOT NULL DEFAULT 0,
        total_deposited INTEGER NOT NULL DEFAULT 0,
        has_qualifying_deposit BOOLEAN NOT NULL DEFAULT FALSE,
        inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
        best_drop JSONB,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS ba_deposits (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        roblox_nick TEXT NOT NULL,
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        total_coins INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'pending',
        operator_target_nick TEXT NOT NULL DEFAULT '',
        created_at BIGINT NOT NULL
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS ba_withdrawals (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        roblox_nick TEXT NOT NULL,
        items JSONB NOT NULL DEFAULT '[]'::jsonb,
        brainrot_name TEXT NOT NULL,
        brainrot_price INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'queued',
        operator_target_nick TEXT NOT NULL DEFAULT '',
        trade_expires_at BIGINT NOT NULL DEFAULT 0,
        created_at BIGINT NOT NULL
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS ba_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    const stRes = await pool.query(`SELECT value FROM ba_settings WHERE key = 'withdrawals_enabled'`);
    if (stRes.rows.length > 0) {
      memoryStore.withdrawalsEnabled = stRes.rows[0].value !== 'false';
    }
    addServerLog('PostgreSQL таблицы синхронизированы');
  } catch (err) {
    addServerLog(`Ошибка инициализации БД: ${err.message}`);
  }
}

async function getOrCreateUser(ctx) {
  if (!pool) {
    let u = memoryStore.users.get(ctx.userId);
    if (!u) {
      u = {
        userId: ctx.userId,
        username: ctx.username,
        balance: 0,
        totalDeposited: 0,
        hasQualifyingDeposit: false,
        inventory: [],
        bestDrop: null
      };
      memoryStore.users.set(ctx.userId, u);
    } else if (ctx.username && u.username !== ctx.username) {
      u.username = ctx.username;
    }
    return u;
  }

  const res = await pool.query(`SELECT * FROM ba_users WHERE user_id = $1`, [ctx.userId]);
  if (res.rows.length === 0) {
    await pool.query(
      `INSERT INTO ba_users (user_id, username, balance, total_deposited, has_qualifying_deposit, inventory, best_drop)
       VALUES ($1, $2, 0, 0, FALSE, '[]'::jsonb, NULL)
       ON CONFLICT (user_id) DO NOTHING`,
      [ctx.userId, ctx.username]
    );
    return {
      userId: ctx.userId,
      username: ctx.username,
      balance: 0,
      totalDeposited: 0,
      hasQualifyingDeposit: false,
      inventory: [],
      bestDrop: null
    };
  }

  const row = res.rows[0];
  if (ctx.username && row.username !== ctx.username) {
    await pool.query(`UPDATE ba_users SET username = $1, updated_at = NOW() WHERE user_id = $2`, [ctx.username, ctx.userId]);
  }
  return {
    userId: row.user_id,
    username: ctx.username || row.username,
    balance: Number(row.balance) || 0,
    totalDeposited: Number(row.total_deposited) || 0,
    hasQualifyingDeposit: Boolean(row.has_qualifying_deposit),
    inventory: Array.isArray(row.inventory) ? row.inventory : [],
    bestDrop: row.best_drop || null
  };
}

async function saveUser(u) {
  if (!pool) {
    memoryStore.users.set(u.userId, u);
    return;
  }
  await pool.query(
    `UPDATE ba_users
     SET username = $1,
         balance = $2,
         total_deposited = $3,
         has_qualifying_deposit = $4,
         inventory = $5::jsonb,
         best_drop = $6::jsonb,
         updated_at = NOW()
     WHERE user_id = $7`,
    [
      u.username,
      Math.max(0, Math.round(Number(u.balance) || 0)),
      Math.max(0, Math.round(Number(u.totalDeposited) || 0)),
      Boolean(u.hasQualifyingDeposit),
      JSON.stringify(u.inventory || []),
      u.bestDrop ? JSON.stringify(u.bestDrop) : null,
      u.userId
    ]
  );
}

function buildStatePayload(u, ctx, extra = {}) {
  const canWithdrawByDeposit = Boolean(u.hasQualifyingDeposit || u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW);
  const payload = {
    balance: u.balance,
    totalDeposited: u.totalDeposited,
    canWithdrawByDeposit,
    inventory: u.inventory,
    bestDrop: u.bestDrop,
    isAdmin: Boolean(ctx.isAdmin),
    withdrawalsEnabled: memoryStore.withdrawalsEnabled,
    ...extra
  };
  if (ctx.isAdmin) {
    payload.consoleLogs = memoryStore.logs.slice(-40);
  }
  return payload;
}

async function getActiveWithdrawals() {
  if (!pool) {
    return memoryStore.withdrawals
      .filter(w => w.status === 'queued' || w.status === 'waiting_trade')
      .sort((a, b) => a.createdAt - b.createdAt);
  }
  const res = await pool.query(
    `SELECT * FROM ba_withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`
  );
  return res.rows.map(r => ({
    id: r.id,
    userId: r.user_id,
    username: r.username,
    robloxNick: r.roblox_nick,
    items: Array.isArray(r.items) ? r.items : [],
    uid: Array.isArray(r.items) && r.items[0] ? r.items[0].uid : '',
    brainrotName: r.brainrot_name,
    brainrotPrice: Number(r.brainrot_price) || 0,
    status: r.status,
    operatorTargetNick: r.operator_target_nick || '',
    tradeExpiresAt: Number(r.trade_expires_at) || 0,
    createdAt: Number(r.created_at) || 0
  }));
}

app.use(express.json({ limit: '256kb' }));
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-telegram-username, x-telegram-init-data');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: Date.now() });
});

app.get('/api/state', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });
  try {
    const u = await getOrCreateUser(ctx);
    res.json(buildStatePayload(u, ctx));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка чтения профиля' });
  }
});

app.post('/api/cases/open', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });

  const caseId = String(req.body?.caseId || '');
  const count = Number(req.body?.count) || 1;
  const c = CASE_MAP.get(caseId);

  if (!c || c.locked) return res.status(400).json({ error: 'Кейс недоступен' });
  if (![1, 2, 3, 5, 10].includes(count)) return res.status(400).json({ error: 'Некорректное количество' });

  try {
    const u = await getOrCreateUser(ctx);
    const totalCost = c.price * count;
    if (u.balance < totalCost) return res.status(400).json({ error: 'Недостаточно монет' });
    if (u.inventory.length + count > MAX_INVENTORY_SIZE) {
      return res.status(400).json({ error: `Максимум ${MAX_INVENTORY_SIZE} предметов в инвентаре` });
    }

    u.balance -= totalCost;
    const wonItems = [];

    for (let i = 0; i < count; i++) {
      const dropped = rollCaseItem(c);
      const entry = {
        uid: makeUid('br'),
        brainrotId: dropped.id,
        obtainedAt: Date.now()
      };
      u.inventory.push(entry);
      wonItems.push({ ...dropped, uid: entry.uid });

      if (!u.bestDrop || dropped.price > u.bestDrop.price) {
        u.bestDrop = { id: dropped.id, name: dropped.name, price: dropped.price, img: dropped.img };
      }
    }

    await saveUser(u);
    addServerLog(`@${u.username} открыл ${c.name} x${count} (-${totalCost} м.)`);
    res.json(buildStatePayload(u, ctx, { wonItems }));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка открытия кейса' });
  }
});

app.post('/api/upgrade/spin', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });

  const sourceUid = String(req.body?.sourceUid || '');
  const targetBrainrotId = String(req.body?.targetBrainrotId || '');

  try {
    const u = await getOrCreateUser(ctx);
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => w.items.forEach(it => { if (it.uid) lockedUids.add(it.uid); }));

    if (lockedUids.has(sourceUid)) {
      return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });
    }

    const idx = u.inventory.findIndex(it => it.uid === sourceUid);
    if (idx === -1) return res.status(404).json({ error: 'Предмет не найден в инвентаре' });

    const src = BRAINROT_MAP.get(u.inventory[idx].brainrotId);
    const tgt = BRAINROT_MAP.get(targetBrainrotId);
    if (!src || !tgt || tgt.price <= src.price) {
      return res.status(400).json({ error: 'Некорректная цель апгрейда' });
    }

    const chance = calcUpgradeChance(src.price, tgt.price);
    const roll = Math.random() * 100;
    const isWin = roll < chance;

    u.inventory.splice(idx, 1);
    let newEntry = null;

    if (isWin) {
      newEntry = {
        uid: makeUid('up'),
        brainrotId: tgt.id,
        obtainedAt: Date.now()
      };
      u.inventory.push(newEntry);
      if (!u.bestDrop || tgt.price > u.bestDrop.price) {
        u.bestDrop = { id: tgt.id, name: tgt.name, price: tgt.price, img: tgt.img };
      }
    }

    await saveUser(u);
    addServerLog(`@${u.username} апгрейд ${src.name} -> ${tgt.name} (${chance}%): ${isWin ? 'WIN' : 'LOSE'}`);
    res.json(buildStatePayload(u, ctx, { isWin, chance, newEntry }));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка апгрейда' });
  }
});

app.post('/api/inventory/sell', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });

  const uid = String(req.body?.uid || '');
  try {
    const u = await getOrCreateUser(ctx);
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => w.items.forEach(it => { if (it.uid) lockedUids.add(it.uid); }));

    if (lockedUids.has(uid)) {
      return res.status(400).json({ error: 'Предмет в очереди на вывод нельзя продать' });
    }

    const idx = u.inventory.findIndex(it => it.uid === uid);
    if (idx === -1) return res.status(404).json({ error: 'Предмет не найден' });

    const b = BRAINROT_MAP.get(u.inventory[idx].brainrotId);
    const gain = b ? b.price : 0;

    u.inventory.splice(idx, 1);
    u.balance += gain;

    await saveUser(u);
    res.json(buildStatePayload(u, ctx, { soldGain: gain }));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка продажи' });
  }
});

app.post('/api/inventory/sell-all', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });

  try {
    const u = await getOrCreateUser(ctx);
    const activeW = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeW.forEach(w => w.items.forEach(it => { if (it.uid) lockedUids.add(it.uid); }));

    let gain = 0;
    const kept = [];
    for (const entry of u.inventory) {
      if (lockedUids.has(entry.uid)) {
        kept.push(entry);
        continue;
      }
      const b = BRAINROT_MAP.get(entry.brainrotId);
      if (b) gain += b.price;
    }

    u.inventory = kept;
    u.balance += gain;

    await saveUser(u);
    res.json(buildStatePayload(u, ctx, { soldGain: gain }));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка массовой продажи' });
  }
});

app.post('/api/deposits', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });

  const robloxNick = String(req.body?.robloxNick || '').trim();
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (robloxNick.length < 3 || robloxNick.length > 32) {
    return res.status(400).json({ error: 'Некорректный ник в Roblox' });
  }

  let totalQty = 0;
  let totalCoins = 0;
  const cleanItems = [];

  for (const it of rawItems) {
    const def = DEPOSIT_PRICES.get(String(it.id || ''));
    const qty = Math.floor(Number(it.qty) || 0);
    if (!def || qty <= 0) continue;
    totalQty += qty;
    totalCoins += def.price * qty;
    cleanItems.push({ id: String(it.id), name: def.name, price: def.price, qty });
  }

  if (totalQty === 0 || totalQty > 10) {
    return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
  }

  try {
    const u = await getOrCreateUser(ctx);
    const dep = {
      id: crypto.randomBytes(3).toString('hex').toUpperCase(),
      userId: u.userId,
      username: u.username,
      robloxNick,
      items: cleanItems,
      totalCoins,
      status: 'pending',
      operatorTargetNick: '',
      createdAt: Date.now()
    };

    if (!pool) {
      memoryStore.deposits.unshift(dep);
    } else {
      await pool.query(
        `INSERT INTO ba_deposits (id, user_id, username, roblox_nick, items, total_coins, status, operator_target_nick, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending', '', $7)`,
        [dep.id, dep.userId, dep.username, dep.robloxNick, JSON.stringify(dep.items), dep.totalCoins, dep.createdAt]
      );
    }

    addServerLog(`Новая заявка на пополнение #${dep.id} от @${u.username} (${totalCoins} м.)`);
    res.json({ deposit: dep });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка создания заявки' });
  }
});

app.get('/api/deposits/my', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация' });

  const id = String(req.query?.id || '').trim().toUpperCase();
  if (!id) return res.status(400).json({ error: 'Не указан ID заявки' });

  try {
    if (!pool) {
      const found = memoryStore.deposits.find(d => d.id === id && d.userId === ctx.userId) || null;
      return res.json({ deposit: found });
    }
    const r = await pool.query(`SELECT * FROM ba_deposits WHERE id = $1 AND user_id = $2`, [id, ctx.userId]);
    if (r.rows.length === 0) return res.json({ deposit: null });
    const row = r.rows[0];
    res.json({
      deposit: {
        id: row.id,
        userId: row.user_id,
        username: row.username,
        robloxNick: row.roblox_nick,
        items: row.items,
        totalCoins: Number(row.total_coins) || 0,
        status: row.status,
        operatorTargetNick: row.operator_target_nick || '',
        createdAt: Number(row.created_at) || 0
      }
    });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка проверки заявки' });
  }
});

app.get('/api/withdrawals/status', async (req, res) => {
  const ctx = resolveUserContext(req);
  try {
    const queue = await getActiveWithdrawals();
    const withPos = queue.map((w, idx) => ({ ...w, position: idx + 1 }));
    const myRequests = ctx
      ? withPos.filter(w => w.userId === ctx.userId)
      : [];

    let totalDeposited = 0;
    let canWithdrawByDeposit = false;
    if (ctx) {
      const u = await getOrCreateUser(ctx);
      totalDeposited = u.totalDeposited;
      canWithdrawByDeposit = Boolean(u.hasQualifyingDeposit || u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW);
    }

    res.json({
      withdrawalsEnabled: memoryStore.withdrawalsEnabled,
      queueLength: withPos.length,
      myRequests,
      totalDeposited,
      canWithdrawByDeposit
    });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка статуса вывода' });
  }
});

app.post('/api/withdrawals', async (req, res) => {
  const ctx = resolveUserContext(req);
  if (!ctx) return res.status(401).json({ error: 'Требуется авторизация Telegram WebApp' });

  if (!memoryStore.withdrawalsEnabled) {
    return res.status(403).json({ error: 'Выводы временно закрыты оператором' });
  }

  const robloxNick = String(req.body?.robloxNick || '').trim();
  const reqItems = Array.isArray(req.body?.items) ? req.body.items : [];

  if (robloxNick.length < 3 || robloxNick.length > 32) {
    return res.status(400).json({ error: 'Ник в Roblox должен быть от 3 символов' });
  }
  if (reqItems.length === 0) {
    return res.status(400).json({ error: 'Не выбраны предметы для вывода' });
  }

  try {
    const u = await getOrCreateUser(ctx);
    const eligible = Boolean(u.hasQualifyingDeposit || u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW);
    if (!eligible) {
      return res.status(403).json({ error: `Для вывода нужно пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
    }

    const activeQueue = await getActiveWithdrawals();
    const lockedUids = new Set();
    activeQueue.forEach(w => w.items.forEach(it => { if (it.uid) lockedUids.add(it.uid); }));

    const verifiedItems = [];
    for (const raw of reqItems) {
      const uid = String(raw.uid || '');
      if (!uid || lockedUids.has(uid)) continue;
      const entry = u.inventory.find(i => i.uid === uid);
      if (!entry) continue;
      const b = BRAINROT_MAP.get(entry.brainrotId);
      if (!b || (!WITHDRAWABLE_IDS.has(b.id) && !WITHDRAWABLE_NAMES.has(b.name))) {
        return res.status(400).json({ error: `Предмет ${b ? b.name : uid} недоступен для вывода` });
      }
      verifiedItems.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
    }

    if (verifiedItems.length === 0) {
      return res.status(400).json({ error: 'Выбранные предметы недоступны или уже в очереди' });
    }

    const combinedName = verifiedItems.map(i => i.name).join(', ');
    const combinedPrice = verifiedItems.reduce((s, i) => s + i.price, 0);

    const wReq = {
      id: crypto.randomBytes(3).toString('hex').toUpperCase(),
      userId: u.userId,
      username: u.username,
      robloxNick,
      items: verifiedItems,
      uid: verifiedItems[0].uid,
      brainrotName: combinedName,
      brainrotPrice: combinedPrice,
      status: 'queued',
      operatorTargetNick: '',
      tradeExpiresAt: 0,
      createdAt: Date.now()
    };

    if (!pool) {
      memoryStore.withdrawals.push(wReq);
    } else {
      await pool.query(
        `INSERT INTO ba_withdrawals (id, user_id, username, roblox_nick, items, brainrot_name, brainrot_price, status, operator_target_nick, trade_expires_at, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, 'queued', '', 0, $8)`,
        [wReq.id, wReq.userId, wReq.username, wReq.robloxNick, JSON.stringify(wReq.items), wReq.brainrotName, wReq.brainrotPrice, wReq.createdAt]
      );
    }

    const updatedQueue = await getActiveWithdrawals();
    const pos = updatedQueue.findIndex(x => x.id === wReq.id) + 1;
    addServerLog(`Заявка на вывод #${wReq.id} от @${u.username}: ${combinedName}`);
    res.json({ request: { ...wReq, position: pos } });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка создания заявки на вывод' });
  }
});

function requireAdmin(req, res) {
  const ctx = resolveUserContext(req);
  if (!ctx || !ctx.isAdmin) {
    res.status(403).json({ error: 'Доступ запрещён' });
    return null;
  }
  return ctx;
}

app.post('/api/admin/give-coins', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const amount = Math.max(0, Math.min(100000, Math.round(Number(req.body?.amount) || 0)));
  const asDepositQuota = Boolean(req.body?.asDepositQuota);

  try {
    const u = await getOrCreateUser(ctx);
    u.balance += amount;
    if (asDepositQuota) {
      u.totalDeposited += amount;
      if (u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW) u.hasQualifyingDeposit = true;
    }
    await saveUser(u);
    addServerLog(`Админ выдал себе +${amount} м. (депозит=${asDepositQuota})`);
    res.json(buildStatePayload(u, ctx));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка выдачи монет' });
  }
});

app.post('/api/admin/give-item', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const brainrotId = String(req.body?.brainrotId || '');
  const b = BRAINROT_MAP.get(brainrotId);
  if (!b) return res.status(400).json({ error: 'Неизвестный предмет' });

  try {
    const u = await getOrCreateUser(ctx);
    u.inventory.push({
      uid: makeUid('adm'),
      brainrotId: b.id,
      obtainedAt: Date.now()
    });
    if (!u.bestDrop || b.price > u.bestDrop.price) {
      u.bestDrop = { id: b.id, name: b.name, price: b.price, img: b.img };
    }
    await saveUser(u);
    addServerLog(`Админ выдал себе ${b.name}`);
    res.json(buildStatePayload(u, ctx));
  } catch (e) {
    res.status(500).json({ error: 'Ошибка выдачи предмета' });
  }
});

app.get('/api/admin/deposits', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  try {
    if (!pool) {
      return res.json({ deposits: memoryStore.deposits.slice(0, 50) });
    }
    const r = await pool.query(`SELECT * FROM ba_deposits ORDER BY created_at DESC LIMIT 50`);
    const deposits = r.rows.map(row => ({
      id: row.id,
      userId: row.user_id,
      username: row.username,
      robloxNick: row.roblox_nick,
      items: row.items,
      totalCoins: Number(row.total_coins) || 0,
      status: row.status,
      operatorTargetNick: row.operator_target_nick || '',
      createdAt: Number(row.created_at) || 0
    }));
    res.json({ deposits });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка загрузки пополнений' });
  }
});

app.post('/api/admin/deposits/assign', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const depositId = String(req.body?.depositId || '').trim();
  const targetNick = String(req.body?.targetNick || '').trim();
  if (!depositId || !targetNick) return res.status(400).json({ error: 'Заполните данные' });

  try {
    if (!pool) {
      const d = memoryStore.deposits.find(x => x.id === depositId);
      if (d) {
        d.operatorTargetNick = targetNick;
        d.status = 'assigned';
      }
      return res.json({ ok: true });
    }
    await pool.query(
      `UPDATE ba_deposits SET operator_target_nick = $1, status = 'assigned' WHERE id = $2`,
      [targetNick, depositId]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка назначения ника' });
  }
});

app.post('/api/admin/deposits/complete', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const depositId = String(req.body?.depositId || '').trim();
  if (!depositId) return res.status(400).json({ error: 'Не указан ID' });

  try {
    if (!pool) {
      const d = memoryStore.deposits.find(x => x.id === depositId);
      if (!d || d.status === 'completed') return res.json({ ok: true });
      d.status = 'completed';
      const u = await getOrCreateUser({ userId: d.userId, username: d.username });
      u.balance += d.totalCoins;
      u.totalDeposited += d.totalCoins;
      if (d.totalCoins >= MIN_DEPOSIT_FOR_WITHDRAW || u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW) {
        u.hasQualifyingDeposit = true;
      }
      await saveUser(u);
      addServerLog(`Пополнение #${depositId} подтверждено (+${d.totalCoins} м. для @${d.username})`);
      return res.json({ ok: true });
    }

    const r = await pool.query(`SELECT * FROM ba_deposits WHERE id = $1`, [depositId]);
    if (r.rows.length === 0) return res.status(404).json({ error: 'Заявка не найдена' });
    const row = r.rows[0];
    if (row.status === 'completed') return res.json({ ok: true });

    const coins = Number(row.total_coins) || 0;
    await pool.query(`UPDATE ba_deposits SET status = 'completed' WHERE id = $1`, [depositId]);

    const u = await getOrCreateUser({ userId: row.user_id, username: row.username });
    u.balance += coins;
    u.totalDeposited += coins;
    if (coins >= MIN_DEPOSIT_FOR_WITHDRAW || u.totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW) {
      u.hasQualifyingDeposit = true;
    }
    await saveUser(u);
    addServerLog(`Пополнение #${depositId} подтверждено (+${coins} м. для @${row.username})`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка подтверждения пополнения' });
  }
});

app.get('/api/admin/withdrawals', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  try {
    const active = await getActiveWithdrawals();
    const queue = active.map((w, idx) => ({ ...w, position: idx + 1 }));
    res.json({ withdrawalsEnabled: memoryStore.withdrawalsEnabled, queue });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка загрузки очереди' });
  }
});

app.post('/api/admin/withdrawals/toggle', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const enabled = Boolean(req.body?.enabled);
  memoryStore.withdrawalsEnabled = enabled;

  try {
    if (pool) {
      await pool.query(
        `INSERT INTO ba_settings (key, value) VALUES ('withdrawals_enabled', $1)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [String(enabled)]
      );
    }
    addServerLog(`Статус выводов изменён: ${enabled ? 'ОТКРЫТЫ' : 'ЗАКРЫТЫ'}`);
    res.json({ ok: true, withdrawalsEnabled: enabled });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка обновления статуса' });
  }
});

app.post('/api/admin/withdrawals/assign', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const withdrawId = String(req.body?.withdrawId || '').trim();
  const targetNick = String(req.body?.targetNick || '').trim();
  if (!withdrawId || !targetNick) return res.status(400).json({ error: 'Заполните данные' });

  const expiresAt = Date.now() + 5 * 60 * 1000;
  try {
    if (!pool) {
      const w = memoryStore.withdrawals.find(x => x.id === withdrawId);
      if (w) {
        w.operatorTargetNick = targetNick;
        w.status = 'waiting_trade';
        w.tradeExpiresAt = expiresAt;
      }
      return res.json({ ok: true });
    }
    await pool.query(
      `UPDATE ba_withdrawals SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3`,
      [targetNick, expiresAt, withdrawId]
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка назначения ника' });
  }
});

app.post('/api/admin/withdrawals/complete', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const withdrawId = String(req.body?.withdrawId || '').trim();
  if (!withdrawId) return res.status(400).json({ error: 'Не указан ID' });

  try {
    let wObj = null;
    if (!pool) {
      wObj = memoryStore.withdrawals.find(x => x.id === withdrawId);
      if (!wObj || wObj.status === 'completed') return res.json({ ok: true });
      wObj.status = 'completed';
    } else {
      const r = await pool.query(`SELECT * FROM ba_withdrawals WHERE id = $1`, [withdrawId]);
      if (r.rows.length === 0) return res.status(404).json({ error: 'Заявка не найдена' });
      const row = r.rows[0];
      if (row.status === 'completed') return res.json({ ok: true });
      wObj = {
        userId: row.user_id,
        username: row.username,
        items: Array.isArray(row.items) ? row.items : []
      };
      await pool.query(`UPDATE ba_withdrawals SET status = 'completed' WHERE id = $1`, [withdrawId]);
    }

    const u = await getOrCreateUser({ userId: wObj.userId, username: wObj.username });
    const removeUids = new Set(wObj.items.map(it => it.uid));
    u.inventory = u.inventory.filter(entry => !removeUids.has(entry.uid));
    await saveUser(u);

    addServerLog(`Вывод #${withdrawId} завершён для @${wObj.username}`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка завершения вывода' });
  }
});

app.post('/api/admin/withdrawals/cancel', async (req, res) => {
  const ctx = requireAdmin(req, res);
  if (!ctx) return;

  const withdrawId = String(req.body?.withdrawId || '').trim();
  if (!withdrawId) return res.status(400).json({ error: 'Не указан ID' });

  try {
    if (!pool) {
      const w = memoryStore.withdrawals.find(x => x.id === withdrawId);
      if (w) w.status = 'cancelled';
      return res.json({ ok: true });
    }
    await pool.query(`UPDATE ba_withdrawals SET status = 'cancelled' WHERE id = $1`, [withdrawId]);
    addServerLog(`Вывод #${withdrawId} отменён`);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка отмены вывода' });
  }
});

app.use(express.static(__dirname));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

initDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BrainAero server listening on port ${PORT}`);
  });
});
