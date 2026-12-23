import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { neon } from '@neondatabase/serverless';

const ADMIN_USERNAMES = new Set(['saintezz7', 'brainaerosupport', 'vortyn1']);
const BONUS_CHANNEL = '@BrainrotAero';
const BONUS_COOLDOWN_MS = 20 * 60 * 60 * 1000;
const MIN_DEPOSIT_FOR_WITHDRAW = 41;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const ONLINE_WINDOW_MS = 60 * 1000;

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

function sanitizeDbUrl(rawUrl) {
  let dbUrl = String(rawUrl || '').trim();
  if (dbUrl.includes('channel_binding=')) {
    try {
      const u = new URL(dbUrl);
      u.searchParams.delete('channel_binding');
      dbUrl = u.toString();
    } catch {
      dbUrl = dbUrl.replace(/[&?]channel_binding=[^&]*/g, '');
    }
  }
  return dbUrl;
}

function getConfig(env) {
  const botToken = String(env.BOT_TOKEN || '').trim();
  const webappUrl = String(env.WEBAPP_URL || '').trim();
  const adminTgIds = new Set(
    [
      Number(env.ADMIN_TG_ID || 7765188916),
      ...String(env.ADMIN_TG_IDS || '')
        .split(',')
        .map(s => Number(s.trim()))
        .filter(Boolean)
    ].filter(Boolean)
  );
  const webhookSecret = String(
    env.WEBHOOK_SECRET ||
      (botToken ? crypto.createHash('sha256').update(botToken).digest('hex').slice(0, 32) : '')
  ).trim();
  return { botToken, webappUrl, adminTgIds, webhookSecret };
}

function defaultStore() {
  return {
    users: {},
    deposits: [],
    withdrawals: [],
    promocodes: {},
    withdrawalsEnabled: true,
    consoleLogs: [],
    botVisits: 0,
    announcement: '',
    onlineUsers: {}
  };
}

function hydrateStore(v) {
  if (!v || typeof v !== 'object') return defaultStore();
  return {
    users: v.users || {},
    deposits: Array.isArray(v.deposits) ? v.deposits : [],
    withdrawals: Array.isArray(v.withdrawals) ? v.withdrawals : [],
    promocodes: v.promocodes || {},
    withdrawalsEnabled: v.withdrawalsEnabled !== false,
    consoleLogs: Array.isArray(v.consoleLogs) ? v.consoleLogs : [],
    botVisits: Number(v.botVisits) || 0,
    announcement: typeof v.announcement === 'string' ? v.announcement : '',
    onlineUsers: v.onlineUsers && typeof v.onlineUsers === 'object' ? v.onlineUsers : {}
  };
}

async function loadStore(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS app_kv_store (
      k TEXT PRIMARY KEY,
      v JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  const rows = await sql`SELECT v FROM app_kv_store WHERE k = 'main'`;
  if (rows[0] && rows[0].v) return hydrateStore(rows[0].v);
  return defaultStore();
}

async function saveStore(sql, store) {
  const payload = JSON.stringify(store);
  await sql`
    INSERT INTO app_kv_store (k, v, updated_at) VALUES ('main', ${payload}::jsonb, NOW())
    ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v, updated_at = NOW()
  `;
}

function touchOnline(store, userId) {
  const now = Date.now();
  if (!store.onlineUsers || typeof store.onlineUsers !== 'object') store.onlineUsers = {};
  for (const [k, ts] of Object.entries(store.onlineUsers)) {
    if (now - Number(ts) > ONLINE_WINDOW_MS) delete store.onlineUsers[k];
  }
  store.onlineUsers[String(userId)] = now;
}

function getOnlineCount(store) {
  const now = Date.now();
  if (!store.onlineUsers || typeof store.onlineUsers !== 'object') return 0;
  for (const [k, ts] of Object.entries(store.onlineUsers)) {
    if (now - Number(ts) > ONLINE_WINDOW_MS) delete store.onlineUsers[k];
  }
  return Object.keys(store.onlineUsers).length;
}

function addLog(store, text) {
  const stamp = new Date().toISOString().slice(11, 19);
  store.consoleLogs.push(`[${stamp}] ${text}`);
  if (store.consoleLogs.length > 150) store.consoleLogs = store.consoleLogs.slice(-150);
}

function buildCorsHeaders(request, webappUrl) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Access-Control-Allow-Headers': 'Content-Type, x-telegram-init-data',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  };
  const origin = request.headers.get('origin');
  if (
    origin &&
    ((webappUrl && origin === webappUrl) ||
      origin.endsWith('.workers.dev') ||
      origin.includes('telegram.org'))
  ) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders
    }
  });
}

async function readJsonBody(request) {
  try {
    const text = await request.text();
    if (!text) return {};
    if (text.length > 262144) return null;
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function verifyTelegramInitData(initDataRaw, botToken) {
  if (!botToken) return { error: 'NO_BOT_TOKEN' };
  if (!initDataRaw || typeof initDataRaw !== 'string') return { error: 'EMPTY_INIT_DATA' };
  try {
    const params = new URLSearchParams(initDataRaw);
    const hash = params.get('hash');
    if (!hash) return { error: 'NO_HASH' };
    const authDate = Number(params.get('auth_date') || 0);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!authDate || Math.abs(nowSec - authDate) > 86400) return { error: 'BAD_AUTH_DATE' };
    const pairs = [];
    for (const [k, v] of params.entries()) {
      if (k !== 'hash') pairs.push(`${k}=${v}`);
    }
    pairs.sort();
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const computedHash = crypto.createHmac('sha256', secretKey).update(pairs.join('\n')).digest('hex');
    const a = Buffer.from(computedHash, 'hex');
    const b = Buffer.from(hash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return { error: 'BAD_HASH' };
    const userStr = params.get('user');
    return userStr ? { user: JSON.parse(userStr) } : { error: 'NO_USER' };
  } catch (e) {
    return { error: `EXCEPTION: ${e.message}` };
  }
}

function getOrCreateUser(store, tgUser) {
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

function isAdminUser(u, adminTgIds) {
  if (!u) return false;
  if (adminTgIds.has(Number(u.id))) return true;
  const uname = String(u.username || '').trim().replace(/^@+/, '').toLowerCase();
  return ADMIN_USERNAMES.has(uname);
}

function buildAdminPlayerPayload(u) {
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок';
  const inv = (u.inventory || [])
    .map(entry => {
      const b = BRAINROT_MAP.get(entry.brainrotId);
      return {
        uid: entry.uid,
        brainrotId: entry.brainrotId,
        name: b ? b.name : entry.brainrotId,
        price: b ? b.price : 0,
        obtainedAt: entry.obtainedAt || 0
      };
    })
    .sort((a, b) => b.price - a.price);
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

function buildPublicState(store, u, adminTgIds) {
  const isAdmin = isAdminUser(u, adminTgIds);
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'Игрок';
  return {
    user: { id: u.id, username: u.username || '', fullName, photoUrl: u.photoUrl || '' },
    balance: Math.round(Number(u.balance) || 0),
    totalDeposited: Math.round(Number(u.totalDeposited) || 0),
    canWithdrawByDeposit: Number(u.totalDeposited || 0) >= MIN_DEPOSIT_FOR_WITHDRAW,
    inventory: u.inventory || [],
    bestDrop: u.bestDrop || null,
    tgBonusLastAt: Number(u.tgBonusLastAt) || 0,
    nickBonusLastAt: Number(u.nickBonusLastAt) || 0,
    tgShareCount: Number(u.tgShareCount) || 0,
    bonusCooldownMs: BONUS_COOLDOWN_MS,
    isAdmin,
    withdrawalsEnabled: store.withdrawalsEnabled !== false,
    consoleLogs: isAdmin ? store.consoleLogs.slice(-40) : []
  };
}

async function callTelegramApi(botToken, method, payload) {
  if (!botToken) return { ok: false, description: 'EMPTY_BOT_TOKEN' };
  try {
    const resp = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await resp.json();
  } catch (err) {
    return { ok: false, description: err && err.message ? err.message : String(err) };
  }
}

async function notifyAdmins(botToken, adminTgIds, text) {
  if (!adminTgIds.size || !text) return;
  await Promise.all(
    Array.from(adminTgIds).map(chatId =>
      callTelegramApi(botToken, 'sendMessage', { chat_id: chatId, text })
    )
  );
}

async function broadcastAnnouncement(botToken, userIds, text) {
  if (!userIds.length || !text) return;
  for (let i = 0; i < userIds.length; i += 20) {
    const chunk = userIds.slice(i, i + 20);
    await Promise.all(
      chunk.map(id => callTelegramApi(botToken, 'sendMessage', { chat_id: Number(id), text }))
    );
    await new Promise(r => setTimeout(r, 120));
  }
}

async function checkChannelSubscription(botToken, userId) {
  const data = await callTelegramApi(botToken, 'getChatMember', {
    chat_id: BONUS_CHANNEL,
    user_id: Number(userId)
  });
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

function recomputeWithdrawPositions(store) {
  let pos = 1;
  for (const w of store.withdrawals) {
    w.position = w.status === 'queued' || w.status === 'waiting_trade' ? pos++ : null;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method;
    let cors = {
      'Access-Control-Allow-Headers': 'Content-Type, x-telegram-init-data',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    };

    try {
      const cfg = getConfig(env);
      cors = buildCorsHeaders(request, cfg.webappUrl);

      if (method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: cors });
      }

      const lowerPath = pathname.toLowerCase();
      if (
        lowerPath.startsWith('/data/') ||
        lowerPath === '/server.js' ||
        lowerPath === '/.env' ||
        lowerPath === '/package.json'
      ) {
        return new Response(null, { status: 403, headers: cors });
      }

      if (!pathname.startsWith('/api/') && pathname !== '/telegram/webhook') {
        return env.ASSETS.fetch(request);
      }

      const cleanDbUrl = sanitizeDbUrl(env.DATABASE_URL);
      if (!cleanDbUrl) {
        return jsonResponse(
          {
            error: 'DATABASE_URL не настроен',
            hasDbUrl: false,
            hasBotToken: Boolean(env.BOT_TOKEN),
            hasWebhookSecret: Boolean(env.WEBHOOK_SECRET)
          },
          500,
          cors
        );
      }

      const sql = neon(cleanDbUrl);

      // Telegram webhook
      if (pathname === '/telegram/webhook' && method === 'POST') {
        if (cfg.webhookSecret) {
          const headerToken = request.headers.get('x-telegram-bot-api-secret-token');
          if (headerToken !== cfg.webhookSecret) {
            console.error('WEBHOOK_SECRET_MISMATCH');
            return new Response(null, { status: 403 });
          }
        }
        const body = await readJsonBody(request);
        const msg = body && body.message;
        if (msg && msg.chat && msg.text && msg.text.startsWith('/start')) {
          let announcement = '';
          try {
            const store = await loadStore(sql);
            store.botVisits = (Number(store.botVisits) || 0) + 1;
            if (msg.from && msg.from.id) getOrCreateUser(store, msg.from);
            announcement = store.announcement || '';
            await saveStore(sql, store);
          } catch (dbErr) {
            console.error('WEBHOOK_DB_ERROR:', dbErr && dbErr.message ? dbErr.message : String(dbErr));
          }

          const welcome = announcement
            ? `${announcement}\n\nДобро пожаловать в BrainAero! Открывайте кейсы и прокачивайте брейнротов.`
            : 'Добро пожаловать в BrainAero! Открывайте кейсы и прокачивайте брейнротов.';

          const tgResp = await callTelegramApi(cfg.botToken, 'sendMessage', {
            chat_id: msg.chat.id,
            text: welcome,
            reply_markup: {
              inline_keyboard: [[{ text: 'Открыть BrainAero', web_app: { url: cfg.webappUrl || url.origin } }]]
            }
          });
          if (!tgResp || !tgResp.ok) {
            console.error('WEBHOOK_TG_ERROR:', JSON.stringify(tgResp));
          }
        }
        return new Response(null, { status: 200 });
      }

      // Auth middleware for all /api/* routes
      const initData = request.headers.get('x-telegram-init-data');
      const auth = verifyTelegramInitData(initData, cfg.botToken);
      if (!auth.user || !auth.user.id) {
        return jsonResponse({ error: `Ошибка входа: ${auth.error}` }, 401, cors);
      }
      const tgUser = auth.user;

      const body = method === 'POST' ? await readJsonBody(request) : {};
      if (body === null) {
        return jsonResponse({ error: 'Слишком большой запрос' }, 413, cors);
      }

      const store = await loadStore(sql);
      const u = getOrCreateUser(store, tgUser);
      touchOnline(store, u.id);

      // Public user routes
      if (pathname === '/api/state' && method === 'GET') {
        await saveStore(sql, store);
        return jsonResponse(buildPublicState(store, u, cfg.adminTgIds), 200, cors);
      }

      if (pathname === '/api/cases/open' && method === 'POST') {
        const caseId = String(body.caseId || '');
        const count = Number(body.count);
        const caseObj = CASES[caseId];
        if (!caseObj || !new Set([1, 2, 3, 5, 10]).has(count)) {
          return jsonResponse({ error: 'Некорректные параметры кейса' }, 400, cors);
        }
        if (u.inventory.length + count > 100) {
          return jsonResponse({ error: 'Недостаточно места в инвентаре (макс. 100)' }, 400, cors);
        }
        const totalCost = caseObj.price * count;
        if (u.balance < totalCost) {
          return jsonResponse({ error: `Недостаточно монет (нужно ${totalCost} м.)` }, 400, cors);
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
        addLog(store, `@${u.username || u.id} открыл ${caseObj.name} x${count}`);
        await saveStore(sql, store);
        return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), wonItems }, 200, cors);
      }

      if (pathname === '/api/cases/tg-share' && method === 'POST') {
        if (Date.now() - (u.tgBonusLastAt || 0) < BONUS_COOLDOWN_MS) {
          return jsonResponse({ error: 'Кейс доступен раз в 20 часов' }, 400, cors);
        }
        u.tgShareCount = Math.min(3, (Number(u.tgShareCount) || 0) + 1);
        await saveStore(sql, store);
        return jsonResponse(buildPublicState(store, u, cfg.adminTgIds), 200, cors);
      }

      if (pathname === '/api/cases/bonus' && method === 'POST') {
        const type = String(body.type || '');
        const now = Date.now();
        if (type === 'tg_channel') {
          if (now - (u.tgBonusLastAt || 0) < BONUS_COOLDOWN_MS) {
            return jsonResponse({ error: 'Кейс доступен раз в 20 часов' }, 400, cors);
          }
          const shareCount = Number(u.tgShareCount) || 0;
          if (shareCount < 3) {
            return jsonResponse({ error: `Перешлите сообщение 3 друзьям (${shareCount}/3)` }, 400, cors);
          }
          if (!(await checkChannelSubscription(cfg.botToken, u.id))) {
            return jsonResponse({ error: `Подпишитесь на канал ${BONUS_CHANNEL} для получения` }, 400, cors);
          }
          const reward = 2 + crypto.randomInt(0, 4);
          u.balance += reward;
          u.tgBonusLastAt = now;
          u.tgShareCount = 0;
          addLog(store, `@${u.username || u.id} забрал ТГК кейс (+${reward} м.)`);
          await saveStore(sql, store);
          return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), reward }, 200, cors);
        }
        if (type === 'tg_nickname') {
          if (now - (u.nickBonusLastAt || 0) < BONUS_COOLDOWN_MS) {
            return jsonResponse({ error: 'Кейс доступен раз в 20 часов' }, 400, cors);
          }
          const displayStr = `${tgUser.first_name || ''} ${tgUser.last_name || ''}`.toLowerCase();
          if (!displayStr.includes('@brainrotaero')) {
            return jsonResponse({ error: 'Добавьте @BrainrotAero в имя профиля Telegram' }, 400, cors);
          }
          const reward = 2 + crypto.randomInt(0, 4);
          u.balance += reward;
          u.nickBonusLastAt = now;
          addLog(store, `@${u.username || u.id} забрал Юзернейм кейс (+${reward} м.)`);
          await saveStore(sql, store);
          return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), reward }, 200, cors);
        }
        return jsonResponse({ error: 'Неизвестный тип бонуса' }, 400, cors);
      }

      if (pathname === '/api/upgrade/spin' && method === 'POST') {
        const rawUids = Array.isArray(body.sourceUids)
          ? body.sourceUids
          : (body.sourceUid ? [body.sourceUid] : []);
        const uniqueUids = Array.from(new Set(rawUids.map(x => String(x || '').trim()).filter(Boolean)));
        if (uniqueUids.length === 0 || uniqueUids.length > 3) {
          return jsonResponse({ error: 'Выберите от 1 до 3 предметов для прокачки' }, 400, cors);
        }
        const tgt = BRAINROT_MAP.get(String(body.targetBrainrotId || ''));
        if (!tgt) {
          return jsonResponse({ error: 'Некорректная цель прокачки' }, 400, cors);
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
            return jsonResponse({ error: 'Один из предметов находится в очереди на вывод' }, 400, cors);
          }
          const entry = u.inventory.find(i => i.uid === uid);
          if (!entry) {
            return jsonResponse({ error: 'Предмет не найден в инвентаре' }, 400, cors);
          }
          const b = BRAINROT_MAP.get(entry.brainrotId);
          if (!b) {
            return jsonResponse({ error: 'Неизвестный предмет в инвентаре' }, 400, cors);
          }
          totalSrcPrice += b.price;
        }
        if (tgt.price <= totalSrcPrice) {
          return jsonResponse({ error: 'Цель должна быть дороже суммы выбранных предметов' }, 400, cors);
        }
        const chance = Math.max(
          1,
          Math.min(MAX_UPGRADE_CHANCE, Number(((totalSrcPrice / tgt.price) * RTP_FACTOR * 100).toFixed(2)))
        );
        const isWin = (crypto.randomInt(0, 1000000) / 10000) < chance;
        const removeSet = new Set(uniqueUids);
        u.inventory = u.inventory.filter(i => !removeSet.has(i.uid));
        let newEntry = null;
        if (isWin) {
          newEntry = { uid: crypto.randomBytes(6).toString('hex'), brainrotId: tgt.id, obtainedAt: Date.now() };
          u.inventory.push(newEntry);
          if (!u.bestDrop || tgt.price > u.bestDrop.price) {
            u.bestDrop = { id: tgt.id, name: tgt.name, price: tgt.price };
          }
          addLog(store, `@${u.username || u.id} апгрейд УСПЕХ (${uniqueUids.length} шт. -> ${tgt.name}, ${chance}%)`);
        } else {
          addLog(store, `@${u.username || u.id} апгрейд НЕУДАЧА (${uniqueUids.length} шт. -> ${tgt.name}, ${chance}%)`);
        }
        await saveStore(sql, store);
        return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), isWin, chance, newEntry }, 200, cors);
      }

      if (pathname === '/api/inventory/sell' && method === 'POST') {
        const uids = Array.isArray(body.uids)
          ? body.uids.map(x => String(x || ''))
          : (body.uid ? [String(body.uid)] : []);
        const uniqueSet = new Set(uids.filter(Boolean));
        if (uniqueSet.size === 0) {
          return jsonResponse({ error: 'Предмет не выбран' }, 400, cors);
        }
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
        if (soldCount === 0) {
          return jsonResponse({ error: 'Предмет не найден' }, 400, cors);
        }
        u.inventory = kept;
        u.balance += gain;
        await saveStore(sql, store);
        return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), soldGain: gain }, 200, cors);
      }

      if (pathname === '/api/inventory/sell-all' && method === 'POST') {
        const activeWithdrawUids = new Set();
        store.withdrawals.forEach(w => {
          if (w.status === 'queued' || w.status === 'waiting_trade') {
            (w.items || []).forEach(it => activeWithdrawUids.add(it.uid));
          }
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
        await saveStore(sql, store);
        return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), soldGain: gain }, 200, cors);
      }

      if (pathname === '/api/promocodes/redeem' && method === 'POST') {
        const rawCode = String(body.code || '').trim().toUpperCase();
        if (!rawCode || rawCode.length > 32) {
          return jsonResponse({ error: 'Введите корректный промокод' }, 400, cors);
        }
        const promo = store.promocodes[rawCode];
        if (!promo) return jsonResponse({ error: 'Промокод не найден' }, 404, cors);
        if ((promo.usedCount || 0) >= promo.maxActivations) {
          return jsonResponse({ error: 'У промокода закончились активации' }, 400, cors);
        }
        if (u.usedPromos.includes(rawCode)) {
          return jsonResponse({ error: 'Вы уже активировали этот промокод' }, 400, cors);
        }
        promo.usedCount = (promo.usedCount || 0) + 1;
        u.usedPromos.push(rawCode);
        u.balance += Number(promo.reward) || 0;
        addLog(store, `@${u.username || u.id} активировал промокод ${rawCode} (+${promo.reward} м.)`);
        await saveStore(sql, store);
        return jsonResponse({ ...buildPublicState(store, u, cfg.adminTgIds), reward: promo.reward, code: rawCode }, 200, cors);
      }

      if (pathname === '/api/deposits' && method === 'POST') {
        const robloxNick = String(body.robloxNick || '').trim().slice(0, 40);
        const rawItems = Array.isArray(body.items) ? body.items : [];
        if (robloxNick.length < 3) {
          return jsonResponse({ error: 'Ник в Roblox должен быть от 3 символов' }, 400, cors);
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
          return jsonResponse({ error: 'Выберите от 1 до 10 предметов' }, 400, cors);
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
          createdAt: Date.now()
        };
        store.deposits.unshift(dep);
        if (store.deposits.length > 200) store.deposits = store.deposits.slice(0, 200);
        addLog(store, `Новая заявка на пополнение #${dep.id} от @${dep.username} (${totalCoins} м.)`);
        await saveStore(sql, store);
        ctx.waitUntil(
          notifyAdmins(
            cfg.botToken,
            cfg.adminTgIds,
            `Новая заявка на пополнение #${dep.id}\nОт: @${dep.username}\nRoblox: ${robloxNick}\nСумма: ${totalCoins} монет`
          )
        );
        return jsonResponse({ deposit: dep }, 200, cors);
      }

      if (pathname === '/api/deposits/my' && method === 'GET') {
        const id = String(url.searchParams.get('id') || '');
        const dep = store.deposits.find(d => d.id === id && Number(d.userId) === Number(u.id));
        return jsonResponse({ deposit: dep || null }, 200, cors);
      }

      if (pathname === '/api/withdrawals/status' && method === 'GET') {
        recomputeWithdrawPositions(store);
        const myRequests = store.withdrawals.filter(w => Number(w.userId) === Number(u.id));
        const queueLength = store.withdrawals.filter(w => w.status === 'queued' || w.status === 'waiting_trade').length;
        return jsonResponse(
          {
            withdrawalsEnabled: store.withdrawalsEnabled !== false,
            totalDeposited: Number(u.totalDeposited) || 0,
            canWithdrawByDeposit: Number(u.totalDeposited || 0) >= MIN_DEPOSIT_FOR_WITHDRAW,
            myRequests,
            queueLength
          },
          200,
          cors
        );
      }

      if (pathname === '/api/withdrawals' && method === 'POST') {
        if (store.withdrawalsEnabled === false) {
          return jsonResponse({ error: 'Выводы временно закрыты' }, 400, cors);
        }
        if (Number(u.totalDeposited || 0) < MIN_DEPOSIT_FOR_WITHDRAW) {
          return jsonResponse({ error: `Требуется пополнение от ${MIN_DEPOSIT_FOR_WITHDRAW} монет` }, 400, cors);
        }
        const robloxNick = String(body.robloxNick || '').trim().slice(0, 40);
        if (robloxNick.length < 3) {
          return jsonResponse({ error: 'Ник в Roblox должен быть от 3 символов' }, 400, cors);
        }
        const activeUids = new Set();
        store.withdrawals.forEach(w => {
          if (w.status === 'queued' || w.status === 'waiting_trade') {
            (w.items || []).forEach(it => activeUids.add(it.uid));
          }
        });
        const verifiedItems = [];
        for (const it of (Array.isArray(body.items) ? body.items : [])) {
          const uid = String(it.uid || '');
          if (!uid || activeUids.has(uid)) continue;
          const entry = u.inventory.find(x => x.uid === uid);
          if (!entry) continue;
          const b = BRAINROT_MAP.get(entry.brainrotId);
          if (!b || !WITHDRAWABLE_IDS.has(b.id)) continue;
          verifiedItems.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
        }
        if (verifiedItems.length === 0) {
          return jsonResponse({ error: 'Нет доступных для вывода предметов' }, 400, cors);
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
        recomputeWithdrawPositions(store);
        addLog(store, `Заявка на вывод #${wReq.id} от @${wReq.username} (${wReq.brainrotName})`);
        await saveStore(sql, store);
        ctx.waitUntil(
          notifyAdmins(
            cfg.botToken,
            cfg.adminTgIds,
            `Новая заявка на вывод #${wReq.id}\nОт: @${wReq.username}\nRoblox: ${robloxNick}\nПредметы: ${wReq.brainrotName}`
          )
        );
        return jsonResponse({ request: wReq }, 200, cors);
      }

      // Admin routes
      if (pathname.startsWith('/api/admin/')) {
        if (!isAdminUser(u, cfg.adminTgIds)) {
          return jsonResponse({ error: 'Доступ запрещён' }, 403, cors);
        }

        if (pathname === '/api/admin/stats' && method === 'GET') {
          return jsonResponse(
            {
              onlineCount: getOnlineCount(store),
              botVisits: Number(store.botVisits) || 0,
              totalUsers: Object.keys(store.users).length,
              announcement: store.announcement || '',
              consoleLogs: store.consoleLogs.slice(-40)
            },
            200,
            cors
          );
        }

        if (pathname === '/api/admin/announcement' && method === 'POST') {
          const text = String(body.text || '').trim().slice(0, 1500);
          const shouldBroadcast = Boolean(body.broadcast);
          store.announcement = text;
          const userIds = Object.keys(store.users);
          addLog(store, text ? `Админ обновил анонс в боте (${text.slice(0, 40)})` : 'Админ очистил анонс в боте');
          await saveStore(sql, store);
          if (shouldBroadcast && text) {
            ctx.waitUntil(broadcastAnnouncement(cfg.botToken, userIds, text));
          }
          return jsonResponse(
            { ok: true, announcement: store.announcement, recipients: shouldBroadcast && text ? userIds.length : 0 },
            200,
            cors
          );
        }

        if (pathname === '/api/admin/player' && method === 'GET') {
          const raw = String(url.searchParams.get('query') || '').trim().replace(/^@+/, '').toLowerCase();
          if (!raw) return jsonResponse({ error: 'Введите юзернейм или ID игрока' }, 400, cors);
          const found = Object.values(store.users).find(
            x => String(x.username || '').toLowerCase() === raw || String(x.id) === raw
          );
          if (!found) return jsonResponse({ error: 'Игрок не найден' }, 404, cors);
          return jsonResponse({ player: buildAdminPlayerPayload(found) }, 200, cors);
        }

        if (pathname === '/api/admin/player/add-item' && method === 'POST') {
          const userId = String(body.userId || '').trim();
          const brainrotId = String(body.brainrotId || '').trim();
          const target = store.users[userId];
          const b = BRAINROT_MAP.get(brainrotId);
          if (!target) return jsonResponse({ error: 'Игрок не найден' }, 404, cors);
          if (!b) return jsonResponse({ error: 'Предмет не найден' }, 400, cors);
          target.inventory = Array.isArray(target.inventory) ? target.inventory : [];
          target.inventory.push({ uid: crypto.randomBytes(6).toString('hex'), brainrotId: b.id, obtainedAt: Date.now() });
          if (!target.bestDrop || b.price > target.bestDrop.price) {
            target.bestDrop = { id: b.id, name: b.name, price: b.price };
          }
          addLog(store, `Админ выдал ${b.name} игроку @${target.username || target.id}`);
          await saveStore(sql, store);
          return jsonResponse({ player: buildAdminPlayerPayload(target) }, 200, cors);
        }

        if (pathname === '/api/admin/player/remove-item' && method === 'POST') {
          const userId = String(body.userId || '').trim();
          const uid = String(body.uid || '').trim();
          const target = store.users[userId];
          if (!target) return jsonResponse({ error: 'Игрок не найден' }, 404, cors);
          const entry = (target.inventory || []).find(i => i.uid === uid);
          if (!entry) return jsonResponse({ error: 'Предмет не найден в инвентаре' }, 404, cors);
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
          recomputeWithdrawPositions(store);
          addLog(store, `Админ удалил ${b ? b.name : entry.brainrotId} у @${target.username || target.id}`);
          await saveStore(sql, store);
          return jsonResponse({ player: buildAdminPlayerPayload(target) }, 200, cors);
        }

        if (pathname === '/api/admin/give-coins' && method === 'POST') {
          const amount = Math.floor(Number(body.amount) || 0);
          const asDepositQuota = Boolean(body.asDepositQuota);
          if (amount <= 0 || amount > 100000) return jsonResponse({ error: 'Неверная сумма' }, 400, cors);
          u.balance += amount;
          if (asDepositQuota) u.totalDeposited = (Number(u.totalDeposited) || 0) + amount;
          addLog(store, `Админ начислил себе +${amount} м.`);
          await saveStore(sql, store);
          return jsonResponse(buildPublicState(store, u, cfg.adminTgIds), 200, cors);
        }

        if (pathname === '/api/admin/give-item' && method === 'POST') {
          const b = BRAINROT_MAP.get(String(body.brainrotId || ''));
          if (!b) return jsonResponse({ error: 'Предмет не найден' }, 400, cors);
          u.inventory.push({ uid: crypto.randomBytes(6).toString('hex'), brainrotId: b.id, obtainedAt: Date.now() });
          addLog(store, `Админ выдал себе ${b.name}`);
          await saveStore(sql, store);
          return jsonResponse(buildPublicState(store, u, cfg.adminTgIds), 200, cors);
        }

        if (pathname === '/api/admin/promocodes' && method === 'GET') {
          return jsonResponse({ promocodes: Object.values(store.promocodes) }, 200, cors);
        }

        if (pathname === '/api/admin/promocodes' && method === 'POST') {
          const code = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
          const maxActivations = Math.floor(Number(body.maxActivations) || 0);
          const reward = Math.floor(Number(body.reward) || 0);
          if (code.length < 2 || code.length > 24) {
            return jsonResponse({ error: 'Название промокода: от 2 до 24 латинских символов/цифр' }, 400, cors);
          }
          if (maxActivations < 1 || maxActivations > 100000) {
            return jsonResponse({ error: 'Количество активаций: от 1 до 100 000' }, 400, cors);
          }
          if (reward < 1 || reward > 100000) {
            return jsonResponse({ error: 'Награда: от 1 до 100 000 монет' }, 400, cors);
          }
          store.promocodes[code] = { code, maxActivations, usedCount: 0, reward, createdAt: Date.now() };
          addLog(store, `Админ создал промокод ${code} (${reward} м., ${maxActivations} акт.)`);
          await saveStore(sql, store);
          return jsonResponse({ promocodes: Object.values(store.promocodes) }, 200, cors);
        }

        if (pathname === '/api/admin/promocodes/delete' && method === 'POST') {
          delete store.promocodes[String(body.code || '').trim().toUpperCase()];
          await saveStore(sql, store);
          return jsonResponse({ promocodes: Object.values(store.promocodes) }, 200, cors);
        }

        if (pathname === '/api/admin/deposits' && method === 'GET') {
          return jsonResponse({ deposits: store.deposits }, 200, cors);
        }

        if (pathname === '/api/admin/deposits/assign' && method === 'POST') {
          const dep = store.deposits.find(d => d.id === String(body.depositId || ''));
          const targetNick = String(body.targetNick || '').trim().slice(0, 40);
          if (!dep || !targetNick) return jsonResponse({ error: 'Ошибка данных' }, 400, cors);
          dep.operatorTargetNick = targetNick;
          addLog(store, `Назначен ник ${targetNick} для пополнения #${dep.id}`);
          await saveStore(sql, store);
          return jsonResponse({ ok: true }, 200, cors);
        }

        if (pathname === '/api/admin/deposits/complete' && method === 'POST') {
          const dep = store.deposits.find(d => d.id === String(body.depositId || ''));
          if (!dep || dep.status === 'completed') return jsonResponse({ error: 'Заявка недоступна' }, 400, cors);
          dep.status = 'completed';
          const user = store.users[String(dep.userId)];
          if (user) {
            user.balance += dep.totalCoins;
            user.totalDeposited = (Number(user.totalDeposited) || 0) + dep.totalCoins;
          }
          addLog(store, `Подтверждено пополнение #${dep.id} (+${dep.totalCoins} м.)`);
          await saveStore(sql, store);
          return jsonResponse({ ok: true }, 200, cors);
        }

        if (pathname === '/api/admin/withdrawals' && method === 'GET') {
          recomputeWithdrawPositions(store);
          const queue = store.withdrawals.filter(w => w.status === 'queued' || w.status === 'waiting_trade');
          return jsonResponse({ withdrawalsEnabled: store.withdrawalsEnabled !== false, queue }, 200, cors);
        }

        if (pathname === '/api/admin/withdrawals/toggle' && method === 'POST') {
          store.withdrawalsEnabled = Boolean(body.enabled);
          addLog(store, `Выводы ${store.withdrawalsEnabled ? 'ОТКРЫТЫ' : 'ЗАКРЫТЫ'}`);
          await saveStore(sql, store);
          return jsonResponse({ ok: true }, 200, cors);
        }

        if (pathname === '/api/admin/withdrawals/assign' && method === 'POST') {
          const w = store.withdrawals.find(x => x.id === String(body.withdrawId || ''));
          const targetNick = String(body.targetNick || '').trim().slice(0, 40);
          if (!w || !targetNick) return jsonResponse({ error: 'Ошибка данных' }, 400, cors);
          w.operatorTargetNick = targetNick;
          w.status = 'waiting_trade';
          w.tradeExpiresAt = Date.now() + 5 * 60 * 1000;
          addLog(store, `Назначен ник ${targetNick} для вывода #${w.id}`);
          await saveStore(sql, store);
          return jsonResponse({ ok: true }, 200, cors);
        }

        if (pathname === '/api/admin/withdrawals/complete' && method === 'POST') {
          const w = store.withdrawals.find(x => x.id === String(body.withdrawId || ''));
          if (!w) return jsonResponse({ error: 'Заявка не найдена' }, 400, cors);
          w.status = 'completed';
          const user = store.users[String(w.userId)];
          if (user && Array.isArray(w.items)) {
            const removeSet = new Set(w.items.map(it => it.uid));
            user.inventory = user.inventory.filter(entry => !removeSet.has(entry.uid));
          }
          recomputeWithdrawPositions(store);
          addLog(store, `Выдача по заявке #${w.id} завершена`);
          await saveStore(sql, store);
          return jsonResponse({ ok: true }, 200, cors);
        }

        if (pathname === '/api/admin/withdrawals/cancel' && method === 'POST') {
          const w = store.withdrawals.find(x => x.id === String(body.withdrawId || ''));
          if (!w) return jsonResponse({ error: 'Заявка не найдена' }, 400, cors);
          w.status = 'cancelled';
          recomputeWithdrawPositions(store);
          addLog(store, `Заявка на вывод #${w.id} отменена`);
          await saveStore(sql, store);
          return jsonResponse({ ok: true }, 200, cors);
        }
      }

      return jsonResponse({ error: 'Not found' }, 404, cors);
    } catch (err) {
      return jsonResponse(
        {
          error: `WORKER_CRASH: ${err && err.message ? err.message : String(err)}`,
          hasDbUrl: Boolean(env && env.DATABASE_URL),
          hasBotToken: Boolean(env && env.BOT_TOKEN),
          hasWebhookSecret: Boolean(env && env.WEBHOOK_SECRET)
        },
        500,
        cors
      );
    }
  }
};
