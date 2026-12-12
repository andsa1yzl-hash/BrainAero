require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 10000;

const BOT_TOKEN = process.env.BOT_TOKEN;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'brainaero_webhook_secret_2026';
const ADMIN_ID = Number(process.env.ADMIN_ID || 0);
const DATABASE_URL = process.env.DATABASE_URL;

const BONUS_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const BONUS_CHANNEL = '@BrainrotAero';
const BONUS_NAME_TAG = '@BrainAeroBot';
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const WITHDRAW_WINDOW_MS = 5 * 60 * 1000;
const ALLOWED_WITHDRAW_ITEMS = new Set([
  'Garama and Madundung',
  'Burguro and Fryuro',
  'Cerberus',
  'Dragon Cannelloni'
]);

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL && !DATABASE_URL.includes('localhost') ? { rejectUnauthorized: false } : false
});

const ITEMS = [
  { id: 'la_grande', name: 'La Grande Combination', price: 4, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/La_Grande_Combination.png' },
  { id: 'nuclearo', name: 'Nuclearo Dinasauro', price: 8, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Nuclearo_Dinasauro.png' },
  { id: 'tang_tang', name: 'Tang Tang Keletang', price: 12, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Tang_Tang_Keletang.png' },
  { id: 'tictac', name: 'TicTac Sahur', price: 15, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/TicTac_Sahur.png' },
  { id: 'ventoliero', name: 'Ventoliero Pavonero', price: 21, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Ventoliero_Pavonero.png' },
  { id: 'orcaledon', name: 'Orcaledon', price: 25, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Orcaledon.png' },
  { id: 'money_puggy', name: 'Money Money Puggy', price: 29, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Money_Money_Puggy.png' },
  { id: 'lavadarito', name: 'Lavadarito Spinito', price: 34, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Lavadarito_Spinito.png' },
  { id: 'la_jolly', name: 'La Jolly Grande', price: 41, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/La_Jolly_Grande.png' },
  { id: 'garama', name: 'Garama and Madundung', price: 46, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Garama_and_Madundung.png' },
  { id: 'gold_gold', name: 'Gold Gold Gold', price: 51, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Gold_Gold_Gold.png' },
  { id: 'boppin', name: 'Boppin Bunny', price: 58, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Boppin_Bunny.png' },
  { id: 'burguro', name: 'Burguro and Fryuro', price: 69, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Burguro_and_Fryuro.png' },
  { id: 'pegasus', name: 'Celestial Pegasus', price: 81, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Celestial_Pegasus.png' },
  { id: 'capitano', name: 'Capitano Moby', price: 102, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Capitano_Moby.png' },
  { id: 'cerberus', name: 'Cerberus', price: 131, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Cerberus.png' },
  { id: 'cooki', name: 'Cooki and Milki', price: 159, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Cooki_and_Milki.png' },
  { id: 'jolly_sahur', name: 'Jolly Jolly Sahur', price: 201, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Jolly_Jolly_Sahur.png' },
  { id: 'los_amigos', name: 'Los Amigos', price: 241, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Los_Amigos.png' },
  { id: 'rico', name: 'Rico Dinero', price: 290, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Rico_Dinero.png' },
  { id: 'steakini', name: 'Steakini Fattini', price: 340, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Steakini_Fattini.png' },
  { id: 'la_casa', name: 'La Casa Boo', price: 410, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/La_Casa_Boo.png' },
  { id: 'duggy', name: 'Duggy Bros', price: 610, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Duggy_Bros.png' },
  { id: 'grabatron', name: 'Grabatron', price: 721, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Grabatron.png' },
  { id: 'dragon', name: 'Dragon Cannelloni', price: 1055, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Dragon_Cannelloni.png' },
  { id: 'ginger', name: 'Ginger Gerat', price: 1001, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Ginger_Gerat.png' },
  { id: 'jelly_moby', name: 'Jelly Moby', price: 1201, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Jelly_Moby.png' },
  { id: 'kraken', name: 'Kraken', price: 1541, image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/Kraken.png' }
];

const CASES = [
  {
    id: 'basic',
    name: 'Базовый кейс',
    price: 9,
    image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/cases/basic.png',
    drops: [
      { itemId: 'la_grande', weight: 45 },
      { itemId: 'nuclearo', weight: 28 },
      { itemId: 'tang_tang', weight: 15 },
      { itemId: 'tictac', weight: 8 },
      { itemId: 'ventoliero', weight: 4 }
    ]
  },
  {
    id: 'autumn',
    name: 'Осенний кейс',
    price: 49,
    image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/cases/autumn.png',
    drops: [
      { itemId: 'orcaledon', weight: 35 },
      { itemId: 'money_puggy', weight: 25 },
      { itemId: 'lavadarito', weight: 18 },
      { itemId: 'la_jolly', weight: 12 },
      { itemId: 'garama', weight: 6 },
      { itemId: 'burguro', weight: 4 }
    ]
  },
  {
    id: 'money',
    name: 'Денежный кейс',
    price: 99,
    image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/cases/money.png',
    drops: [
      { itemId: 'garama', weight: 32 },
      { itemId: 'gold_gold', weight: 25 },
      { itemId: 'boppin', weight: 18 },
      { itemId: 'burguro', weight: 12 },
      { itemId: 'pegasus', weight: 8 },
      { itemId: 'capitano', weight: 5 }
    ]
  },
  {
    id: 'royal',
    name: 'Королевский кейс',
    price: 199,
    image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/cases/royal.png',
    drops: [
      { itemId: 'pegasus', weight: 30 },
      { itemId: 'capitano', weight: 24 },
      { itemId: 'cerberus', weight: 20 },
      { itemId: 'cooki', weight: 14 },
      { itemId: 'jolly_sahur', weight: 8 },
      { itemId: 'los_amigos', weight: 4 }
    ]
  },
  {
    id: 'newyear',
    name: 'Новогодний кейс',
    price: 499,
    image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/cases/newyear.png',
    drops: [
      { itemId: 'los_amigos', weight: 30 },
      { itemId: 'rico', weight: 25 },
      { itemId: 'steakini', weight: 20 },
      { itemId: 'la_casa', weight: 13 },
      { itemId: 'duggy', weight: 7 },
      { itemId: 'dragon', weight: 5 }
    ]
  },
  {
    id: 'winter',
    name: 'Зимний кейс',
    price: 1999,
    image: 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main/cases/winter.png',
    drops: [
      { itemId: 'duggy', weight: 28 },
      { itemId: 'grabatron', weight: 24 },
      { itemId: 'ginger', weight: 18 },
      { itemId: 'dragon', weight: 14 },
      { itemId: 'jelly_moby', weight: 10 },
      { itemId: 'kraken', weight: 6 }
    ]
  }
];

const BONUS_REWARDS = [
  { coins: 3, weight: 32 },
  { coins: 4, weight: 23 },
  { coins: 5, weight: 16 },
  { coins: 6, weight: 11 },
  { coins: 7, weight: 8 },
  { coins: 8, weight: 5 },
  { coins: 9, weight: 3 },
  { coins: 10, weight: 2 }
];

app.use(express.json({ limit: '256kb' }));

// Отдаем строго index.html (никакие .json / .js серверные файлы наружу не отдаются)
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      user_id BIGINT PRIMARY KEY,
      username TEXT,
      first_name TEXT,
      balance INTEGER NOT NULL DEFAULT 0,
      total_deposited INTEGER NOT NULL DEFAULT 0,
      inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
      last_bonus_tgk BIGINT NOT NULL DEFAULT 0,
      last_bonus_nick BIGINT NOT NULL DEFAULT 0
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS withdrawals (
      id SERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL,
      username TEXT,
      roblox_nick TEXT NOT NULL,
      items JSONB NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  await pool.query(`
    INSERT INTO settings (key, value)
    VALUES ('withdraw_open', 'true')
    ON CONFLICT (key) DO NOTHING;
  `);
}

function validateTelegramInitData(initData) {
  if (!initData || typeof initData !== 'string' || !BOT_TOKEN) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');

  const dataCheckArr = [];
  for (const [key, val] of Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    dataCheckArr.push(`${key}=${val}`);
  }
  const dataCheckString = dataCheckArr.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (calculatedHash !== hash) return null;

  const authDate = Number(params.get('auth_date') || 0);
  if (Math.floor(Date.now() / 1000) - authDate > 86400) return null;

  try {
    return JSON.parse(params.get('user'));
  } catch {
    return null;
  }
}

async function authMiddleware(req, res, next) {
  const initData = req.headers['x-telegram-init-data'] || req.body?.initData;
  const tgUser = validateTelegramInitData(initData);
  if (!tgUser || !tgUser.id) {
    return res.status(401).json({ error: 'Доступ разрешен только внутри Telegram Mini App' });
  }
  req.tgUser = tgUser;
  next();
}

async function getOrCreateUser(tgUser) {
  const res = await pool.query('SELECT * FROM users WHERE user_id = $1', [tgUser.id]);
  if (res.rows.length > 0) {
    return res.rows[0];
  }
  const insert = await pool.query(
    `INSERT INTO users (user_id, username, first_name, balance, total_deposited, inventory, last_bonus_tgk, last_bonus_nick)
     VALUES ($1, $2, $3, 0, 0, '[]'::jsonb, 0, 0)
     RETURNING *`,
    [tgUser.id, tgUser.username || '', tgUser.first_name || '']
  );
  return insert.rows[0];
}

async function sendTelegramMessage(chatId, text) {
  if (!BOT_TOKEN) return;
  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text })
    });
  } catch (e) {
    console.error('Telegram sendMessage error:', e.message);
  }
}

function weightedRandom(list) {
  const total = list.reduce((acc, el) => acc + el.weight, 0);
  let r = (crypto.randomBytes(4).readUInt32BE(0) / 0x100000000) * total;
  for (const el of list) {
    if (r < el.weight) return el;
    r -= el.weight;
  }
  return list[0];
}

async function checkChannelSubscription(userId) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/getChatMember?chat_id=${encodeURIComponent(BONUS_CHANNEL)}&user_id=${userId}`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data.ok || !data.result) return false;
  return ['creator', 'administrator', 'member', 'restricted'].includes(data.result.status);
}

async function checkProfileNameTag(userId) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/getChat?chat_id=${userId}`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data.ok || !data.result) return false;
  const fullName = `${data.result.first_name || ''} ${data.result.last_name || ''}`.toLowerCase();
  return fullName.includes(BONUS_NAME_TAG.toLowerCase());
}

// Загрузка начального состояния игрока
app.post('/api/state', authMiddleware, async (req, res) => {
  const user = await getOrCreateUser(req.tgUser);
  const settingRes = await pool.query("SELECT value FROM settings WHERE key = 'withdraw_open'");
  const withdrawOpen = settingRes.rows[0]?.value === 'true';
  const now = Date.now();

  const userWithdrawals = await pool.query(
    'SELECT * FROM withdrawals WHERE user_id = $1 ORDER BY id DESC LIMIT 10',
    [req.tgUser.id]
  );

  res.json({
    user: {
      id: Number(user.user_id),
      username: user.username,
      balance: user.balance,
      totalDeposited: user.total_deposited,
      inventory: user.inventory,
      isAdmin: Number(user.user_id) === ADMIN_ID
    },
    items: ITEMS,
    cases: CASES,
    withdrawOpen,
    minDepositForWithdraw: MIN_DEPOSIT_FOR_WITHDRAW,
    allowedWithdrawItems: Array.from(ALLOWED_WITHDRAW_ITEMS),
    withdrawals: userWithdrawals.rows,
    bonuses: {
      tgkRemainingMs: Math.max(0, BONUS_COOLDOWN_MS - (now - Number(user.last_bonus_tgk))),
      nickRemainingMs: Math.max(0, BONUS_COOLDOWN_MS - (now - Number(user.last_bonus_nick)))
    }
  });
});

// Открытие кейса
app.post('/api/cases/open', authMiddleware, async (req, res) => {
  const { caseId } = req.body;
  const selectedCase = CASES.find(c => c.id === caseId);
  if (!selectedCase) return res.status(400).json({ error: 'Кейс не найден' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query('SELECT * FROM users WHERE user_id = $1 FOR UPDATE', [req.tgUser.id]);
    const user = userRes.rows[0];
    if (!user || user.balance < selectedCase.price) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Недостаточно монет' });
    }

    const dropEntry = weightedRandom(selectedCase.drops);
    const wonItem = ITEMS.find(i => i.id === dropEntry.itemId);
    const invItem = {
      uid: crypto.randomUUID(),
      itemId: wonItem.id,
      name: wonItem.name,
      price: wonItem.price,
      image: wonItem.image
    };

    const newBalance = user.balance - selectedCase.price;
    const newInventory = [...user.inventory, invItem];

    await client.query(
      'UPDATE users SET balance = $1, inventory = $2::jsonb WHERE user_id = $3',
      [newBalance, JSON.stringify(newInventory), req.tgUser.id]
    );
    await client.query('COMMIT');

    res.json({ ok: true, wonItem: invItem, balance: newBalance, inventory: newInventory });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

// Продажа предмета из инвентаря
app.post('/api/inventory/sell', authMiddleware, async (req, res) => {
  const { uid } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query('SELECT * FROM users WHERE user_id = $1 FOR UPDATE', [req.tgUser.id]);
    const user = userRes.rows[0];
    const idx = user.inventory.findIndex(i => i.uid === uid);
    if (idx === -1) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Предмет не найден' });
    }

    const item = user.inventory[idx];
    const catalogItem = ITEMS.find(i => i.id === item.itemId);
    const sellPrice = catalogItem ? catalogItem.price : item.price;

    const newInventory = user.inventory.filter((_, i) => i !== idx);
    const newBalance = user.balance + sellPrice;

    await client.query(
      'UPDATE users SET balance = $1, inventory = $2::jsonb WHERE user_id = $3',
      [newBalance, JSON.stringify(newInventory), req.tgUser.id]
    );
    await client.query('COMMIT');

    res.json({ ok: true, balance: newBalance, inventory: newInventory });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

// Апгрейдер (кап 75%, RTP 94%, только из инвентаря)
app.post('/api/upgrade', authMiddleware, async (req, res) => {
  const { sourceUid, targetItemId } = req.body;
  const targetItem = ITEMS.find(i => i.id === targetItemId);
  if (!targetItem) return res.status(400).json({ error: 'Целевой предмет не найден' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query('SELECT * FROM users WHERE user_id = $1 FOR UPDATE', [req.tgUser.id]);
    const user = userRes.rows[0];
    const idx = user.inventory.findIndex(i => i.uid === sourceUid);
    if (idx === -1) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Исходный предмет не найден' });
    }

    const sourceInv = user.inventory[idx];
    const sourceCatalog = ITEMS.find(i => i.id === sourceInv.itemId);
    const sourcePrice = sourceCatalog ? sourceCatalog.price : sourceInv.price;

    if (targetItem.price <= sourcePrice) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Целевой предмет должен быть дороже исходного' });
    }

    // RTP 94%, максимальный шанс 75%
    const rawChance = (sourcePrice / targetItem.price) * 94;
    const chance = Math.min(75, Math.max(1, Number(rawChance.toFixed(2))));

    const roll = (crypto.randomBytes(4).readUInt32BE(0) / 0x100000000) * 100;
    const isWin = roll < chance;

    const newInventory = user.inventory.filter((_, i) => i !== idx);
    let wonItem = null;

    if (isWin) {
      wonItem = {
        uid: crypto.randomUUID(),
        itemId: targetItem.id,
        name: targetItem.name,
        price: targetItem.price,
        image: targetItem.image
      };
      newInventory.push(wonItem);
    }

    await client.query(
      'UPDATE users SET inventory = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(newInventory), req.tgUser.id]
    );
    await client.query('COMMIT');

    res.json({
      ok: true,
      isWin,
      chance,
      roll: Number(roll.toFixed(2)),
      wonItem,
      inventory: newInventory
    });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

// Статус бонусов
app.post('/api/bonuses/status', authMiddleware, async (req, res) => {
  const user = await getOrCreateUser(req.tgUser);
  const now = Date.now();
  res.json({
    tgkRemainingMs: Math.max(0, BONUS_COOLDOWN_MS - (now - Number(user.last_bonus_tgk))),
    nickRemainingMs: Math.max(0, BONUS_COOLDOWN_MS - (now - Number(user.last_bonus_nick)))
  });
});

// Открытие бонусных кейсов ('tgk' или 'nick')
app.post('/api/bonuses/open', authMiddleware, async (req, res) => {
  const { type } = req.body;
  if (type !== 'tgk' && type !== 'nick') {
    return res.status(400).json({ error: 'Неверный тип бонуса' });
  }

  const user = await getOrCreateUser(req.tgUser);
  const now = Date.now();
  const lastClaim = type === 'tgk' ? Number(user.last_bonus_tgk) : Number(user.last_bonus_nick);

  if (now - lastClaim < BONUS_COOLDOWN_MS) {
    return res.status(429).json({
      error: 'Бонус доступен раз в 24 часа',
      remainingMs: BONUS_COOLDOWN_MS - (now - lastClaim)
    });
  }

  if (type === 'tgk') {
    const subOk = await checkChannelSubscription(req.tgUser.id);
    if (!subOk) {
      return res.status(403).json({ error: 'Подпишитесь на канал @BrainrotAero' });
    }
  } else {
    const nickOk = await checkProfileNameTag(req.tgUser.id);
    if (!nickOk) {
      return res.status(403).json({ error: 'Добавьте @BrainAeroBot в имя профиля Telegram (не в @username)' });
    }
  }

  const reward = weightedRandom(BONUS_REWARDS).coins;
  const col = type === 'tgk' ? 'last_bonus_tgk' : 'last_bonus_nick';

  const upd = await pool.query(
    `UPDATE users SET balance = balance + $1, ${col} = $2 WHERE user_id = $3 RETURNING balance`,
    [reward, now, req.tgUser.id]
  );

  res.json({
    ok: true,
    wonCoins: reward,
    balance: upd.rows[0].balance,
    nextAvailableMs: BONUS_COOLDOWN_MS
  });
});

// Создание заявки на вывод (мультивыбор, пополнение >= 41, ограниченный список)
app.post('/api/withdraw/create', authMiddleware, async (req, res) => {
  const { uids, robloxNick } = req.body;
  if (!Array.isArray(uids) || uids.length === 0) {
    return res.status(400).json({ error: 'Выберите предметы для вывода' });
  }
  if (!robloxNick || typeof robloxNick !== 'string' || robloxNick.trim().length < 3) {
    return res.status(400).json({ error: 'Укажите корректный ник Roblox' });
  }

  const settingRes = await pool.query("SELECT value FROM settings WHERE key = 'withdraw_open'");
  if (settingRes.rows[0]?.value !== 'true') {
    return res.status(403).json({ error: 'Вывод временно закрыт администратором' });
  }

  const user = await getOrCreateUser(req.tgUser);
  if (user.total_deposited < MIN_DEPOSIT_FOR_WITHDRAW) {
    return res.status(403).json({ error: `Вывод доступен после пополнения от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` });
  }

  const uniqueUids = Array.from(new Set(uids));
  const selectedItems = [];
  for (const uid of uniqueUids) {
    const found = user.inventory.find(i => i.uid === uid);
    if (!found) return res.status(400).json({ error: 'Один из предметов не найден в инвентаре' });
    if (!ALLOWED_WITHDRAW_ITEMS.has(found.name)) {
      return res.status(400).json({ error: `Предмет ${found.name} недоступен для вывода` });
    }
    selectedItems.push(found);
  }

  const now = Date.now();
  const expiresAt = now + WITHDRAW_WINDOW_MS;

  const ins = await pool.query(
    `INSERT INTO withdrawals (user_id, username, roblox_nick, items, status, created_at, expires_at)
     VALUES ($1, $2, $3, $4::jsonb, 'pending', $5, $6)
     RETURNING *`,
    [req.tgUser.id, req.tgUser.username || '', robloxNick.trim(), JSON.stringify(selectedItems), now, expiresAt]
  );

  if (ADMIN_ID) {
    const names = selectedItems.map(i => i.name).join(', ');
    await sendTelegramMessage(
      ADMIN_ID,
      `Новая заявка на вывод #${ins.rows[0].id}\nИгрок: @${req.tgUser.username || req.tgUser.id}\nRoblox: ${robloxNick.trim()}\nПредметы: ${names}\nОкно трейда: 5 минут`
    );
  }

  res.json({ ok: true, withdrawal: ins.rows[0] });
});

// Админ-панель: список заявок и переключатель вывода
app.post('/api/admin/withdrawals', authMiddleware, async (req, res) => {
  if (Number(req.tgUser.id) !== ADMIN_ID) return res.status(403).json({ error: 'Нет доступа' });
  const list = await pool.query('SELECT * FROM withdrawals ORDER BY id DESC LIMIT 50');
  const settingRes = await pool.query("SELECT value FROM settings WHERE key = 'withdraw_open'");
  res.json({
    withdrawals: list.rows,
    withdrawOpen: settingRes.rows[0]?.value === 'true'
  });
});

app.post('/api/admin/toggle-withdraw', authMiddleware, async (req, res) => {
  if (Number(req.tgUser.id) !== ADMIN_ID) return res.status(403).json({ error: 'Нет доступа' });
  const { open } = req.body;
  await pool.query(
    "UPDATE settings SET value = $1 WHERE key = 'withdraw_open'",
    [open ? 'true' : 'false']
  );
  res.json({ ok: true, withdrawOpen: Boolean(open) });
});

// Подтверждение готовности вывода админом (списание предметов + уведомление игроку)
app.post('/api/admin/withdraw/complete', authMiddleware, async (req, res) => {
  if (Number(req.tgUser.id) !== ADMIN_ID) return res.status(403).json({ error: 'Нет доступа' });
  const { withdrawalId, adminRobloxNick } = req.body;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const wRes = await client.query('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [withdrawalId]);
    const w = wRes.rows[0];
    if (!w || w.status !== 'pending') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Заявка уже обработана' });
    }

    const uRes = await client.query('SELECT * FROM users WHERE user_id = $1 FOR UPDATE', [w.user_id]);
    const user = uRes.rows[0];
    const removeUids = new Set(w.items.map(i => i.uid));
    const updatedInv = user.inventory.filter(i => !removeUids.has(i.uid));

    await client.query(
      'UPDATE users SET inventory = $1::jsonb WHERE user_id = $2',
      [JSON.stringify(updatedInv), w.user_id]
    );
    await client.query(
      "UPDATE withdrawals SET status = 'completed' WHERE id = $1",
      [withdrawalId]
    );
    await client.query('COMMIT');

    const nickInfo = adminRobloxNick ? `\nНик отправителя в Roblox: ${adminRobloxNick}` : '';
    await sendTelegramMessage(
      w.user_id,
      `Ваш вывод #${w.id} готов! Зайдите в игру для получения трейда на ник ${w.roblox_nick}.${nickInfo}`
    );

    res.json({ ok: true });
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

app.post('/api/admin/withdraw/reject', authMiddleware, async (req, res) => {
  if (Number(req.tgUser.id) !== ADMIN_ID) return res.status(403).json({ error: 'Нет доступа' });
  const { withdrawalId } = req.body;
  const wRes = await pool.query("UPDATE withdrawals SET status = 'rejected' WHERE id = $1 RETURNING *", [withdrawalId]);
  if (wRes.rows[0]) {
    await sendTelegramMessage(wRes.rows[0].user_id, `Заявка на вывод #${withdrawalId} отклонена. Предметы остались в инвентаре.`);
  }
  res.json({ ok: true });
});

// Telegram Webhook (защищенный секретным токеном)
app.post('/telegram/webhook', async (req, res) => {
  const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
  if (secretHeader !== WEBHOOK_SECRET) {
    return res.sendStatus(403);
  }

  const update = req.body;
  if (update.pre_checkout_query) {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerPreCheckoutQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pre_checkout_query_id: update.pre_checkout_query.id, ok: true })
    });
  } else if (update.message?.successful_payment) {
    const payment = update.message.successful_payment;
    const userId = update.message.from.id;
    const coins = Number(payment.total_amount);
    if (coins > 0) {
      await pool.query(
        'UPDATE users SET balance = balance + $1, total_deposited = total_deposited + $1 WHERE user_id = $2',
        [coins, userId]
      );
      await sendTelegramMessage(userId, `Баланс пополнен на ${coins} монет.`);
    }
  } else if (update.message?.text === '/start') {
    await sendTelegramMessage(update.message.chat.id, 'Добро пожаловать в BrainAero. Откройте приложение через кнопку меню.');
  }

  res.sendStatus(200);
});

// Создание инвойса Telegram Stars для пополнения
app.post('/api/deposit/invoice', authMiddleware, async (req, res) => {
  const amount = Math.floor(Number(req.body.amount));
  if (!amount || amount < 1 || amount > 10000) {
    return res.status(400).json({ error: 'Укажите сумму от 1 до 10000 монет' });
  }

  const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/createInvoiceLink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: `Пополнение ${amount} монет`,
      description: 'Игровая валюта BrainAero',
      payload: `deposit_${req.tgUser.id}_${amount}_${Date.now()}`,
      currency: 'XTR',
      prices: [{ label: `${amount} монет`, amount }]
    })
  });
  const data = await tgRes.json();
  if (!data.ok) return res.status(500).json({ error: 'Не удалось создать счет' });
  res.json({ ok: true, invoiceLink: data.result });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`BrainAero server running on port ${PORT}`);
    });
  })
  .catch(err => {
    console.error('Database init failed:', err);
    process.exit(1);
  });
