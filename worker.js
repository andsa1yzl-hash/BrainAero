import { neon } from '@neondatabase/serverless';

const ADMIN_USERNAMES = ['saintezz7', 'vortyn1', 'brainaerosupport'];
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data, X-Telegram-Bot-Api-Secret-Token'
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

function getConfig(env) {
  let dbUrl = (env.DATABASE_URL || '').trim();
  // Убираем channel_binding, который часто ломает HTTP-драйвер Neon в Workers
  if (dbUrl.includes('channel_binding=')) {
    try {
      const u = new URL(dbUrl);
      u.searchParams.delete('channel_binding');
      dbUrl = u.toString();
    } catch (_) {
      dbUrl = dbUrl.replace(/[&?]channel_binding=[^&]*/g, '');
    }
  }

  return {
    dbUrl,
    botToken: (env.BOT_TOKEN || '').trim(),
    webhookSecret: (env.WEBHOOK_SECRET || '').trim(),
    webappUrl: (env.WEBAPP_URL || '').trim(),
    adminTgId: (env.ADMIN_TG_ID || env.ADMIN_CHAT_ID || '7765188916').toString().trim(),
    assetsBaseUrl: (env.ASSETS_BASE_URL || '').trim(),
    extraAssetsBaseUrl: (env.EXTRA_ASSETS_BASE_URL || '').trim(),
    bannerUrl: (env.BANNER_URL || '').trim(),
    bgImgUrl: (env.BG_IMG_URL || '').trim(),
    arrowImgUrl: (env.ARROW_IMG_URL || '').trim()
  };
}

async function readJsonBody(request) {
  try {
    return await request.json();
  } catch (_) {
    return null;
  }
}

async function callTelegramApi(botToken, method, payload) {
  if (!botToken) return { ok: false, description: 'EMPTY_BOT_TOKEN' };
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  } catch (err) {
    return { ok: false, description: err && err.message ? err.message : String(err) };
  }
}

// Хранилище состояния в одной таблице app_state (JSONB)
async function ensureSchema(sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS app_state (
      id TEXT PRIMARY KEY,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
}

function defaultStore() {
  return {
    users: {},
    withdrawals: [],
    deposits: [],
    promos: {},
    botVisits: 0,
    announcement: ''
  };
}

async function loadStore(sql) {
  await ensureSchema(sql);
  const rows = await sql`SELECT data FROM app_state WHERE id = 'main' LIMIT 1`;
  if (!rows || rows.length === 0 || !rows[0].data) {
    return defaultStore();
  }
  const d = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
  return { ...defaultStore(), ...d };
}

async function saveStore(sql, store) {
  await ensureSchema(sql);
  const payload = JSON.stringify(store);
  await sql`
    INSERT INTO app_state (id, data, updated_at)
    VALUES ('main', ${payload}::jsonb, NOW())
    ON CONFLICT (id)
    DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()
  `;
}

function isAdminUser(tgUser, cfg) {
  if (!tgUser) return false;
  if (cfg.adminTgId && String(tgUser.id) === String(cfg.adminTgId)) return true;
  const uname = (tgUser.username || '').toLowerCase().replace(/^@/, '');
  return ADMIN_USERNAMES.includes(uname);
}

function getOrCreateUser(store, tgUser) {
  const id = String(tgUser.id);
  if (!store.users[id]) {
    store.users[id] = {
      id: Number(tgUser.id) || tgUser.id,
      username: tgUser.username || '',
      first_name: tgUser.first_name || '',
      last_name: tgUser.last_name || '',
      balance: 0,
      inventory: [],
      usedPromos: [],
      createdAt: new Date().toISOString()
    };
  } else {
    store.users[id].username = tgUser.username || store.users[id].username || '';
    store.users[id].first_name = tgUser.first_name || store.users[id].first_name || '';
  }
  return store.users[id];
}

// Проверка подписи Telegram WebApp initData через Web Crypto API
async function verifyTelegramInitData(initDataRaw, botToken) {
  if (!initDataRaw) return { ok: false, error: 'EMPTY_INIT_DATA' };
  if (!botToken) return { ok: false, error: 'BOT_TOKEN_NOT_SET' };

  try {
    const params = new URLSearchParams(initDataRaw);
    const hash = params.get('hash');
    if (!hash) return { ok: false, error: 'MISSING_HASH' };

    params.delete('hash');
    const dataCheckArr = [];
    for (const [k, v] of Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b))) {
      dataCheckArr.push(`${k}=${v}`);
    }
    const dataCheckString = dataCheckArr.join('\n');

    const enc = new TextEncoder();
    const secretKeyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode('WebAppData'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const secretKeyBytes = await crypto.subtle.sign('HMAC', secretKeyMaterial, enc.encode(botToken));
    const hmacKey = await crypto.subtle.importKey(
      'raw',
      secretKeyBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBytes = await crypto.subtle.sign('HMAC', hmacKey, enc.encode(dataCheckString));
    const computedHash = Array.from(new Uint8Array(sigBytes))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (computedHash !== hash) {
      return { ok: false, error: 'INVALID_HASH' };
    }

    const userRaw = params.get('user');
    if (!userRaw) return { ok: false, error: 'MISSING_USER' };
    const user = JSON.parse(userRaw);
    return { ok: true, user };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : 'INIT_DATA_PARSE_ERROR' };
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const cfg = getConfig(env);

    // Health check
    if (pathname === '/api/health') {
      return json({
        ok: true,
        hasDbUrl: Boolean(cfg.dbUrl),
        hasBotToken: Boolean(cfg.botToken),
        hasWebhookSecret: Boolean(cfg.webhookSecret)
      });
    }

    // Публичный конфиг для фронтенда
    if (pathname === '/api/public-config' && method === 'GET') {
      return json({
        ok: true,
        webappUrl: cfg.webappUrl || url.origin,
        assetsBaseUrl: cfg.assetsBaseUrl,
        extraAssetsBaseUrl: cfg.extraAssetsBaseUrl,
        bannerUrl: cfg.bannerUrl,
        bgImgUrl: cfg.bgImgUrl,
        arrowImgUrl: cfg.arrowImgUrl
      });
    }

    // Проверка наличия обязательных секретов для всех остальных API/Webhook
    if (pathname.startsWith('/api/') || pathname === '/telegram/webhook') {
      if (!cfg.dbUrl) {
        return json(
          {
            error: 'DATABASE_URL не настроен',
            hasDbUrl: false,
            hasBotToken: Boolean(cfg.botToken),
            hasWebhookSecret: Boolean(cfg.webhookSecret)
          },
          500
        );
      }

      const sql = neon(cfg.dbUrl);

      try {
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
              if (msg.from && msg.from.id) {
                getOrCreateUser(store, msg.from);
              }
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

        // Статус выводов (без обязательного initData, чтобы не сыпало 500 в логах)
        if (pathname === '/api/withdrawals/status' && method === 'GET') {
          const store = await loadStore(sql);
          const initData = request.headers.get('x-telegram-init-data') || url.searchParams.get('initData') || '';
          if (!initData) {
            return json({ ok: true, withdrawals: [] });
          }
          const auth = await verifyTelegramInitData(initData, cfg.botToken);
          if (!auth.ok) {
            return json({ ok: true, withdrawals: [] });
          }
          const list = (store.withdrawals || []).filter((w) => String(w.userId) === String(auth.user.id));
          return json({ ok: true, withdrawals: list });
        }

        // Авторизация по initData для защищённых API
        const initData = request.headers.get('x-telegram-init-data') || url.searchParams.get('initData') || '';
        const auth = await verifyTelegramInitData(initData, cfg.botToken);
        if (!auth.ok) {
          return json({ error: `Ошибка входа: ${auth.error}` }, 401);
        }

        // Получение состояния игрока
        if (pathname === '/api/state' && method === 'GET') {
          const store = await loadStore(sql);
          const user = getOrCreateUser(store, auth.user);
          await saveStore(sql, store);

          return json({
            ok: true,
            user,
            isAdmin: isAdminUser(auth.user, cfg),
            announcement: store.announcement || '',
            botVisits: Number(store.botVisits) || 0
          });
        }

        return json({ error: 'NOT_FOUND' }, 404);
      } catch (err) {
        console.error('WORKER_CRASH:', pathname, err && err.stack ? err.stack : String(err));
        return json(
          { error: `WORKER_CRASH: ${err && err.message ? err.message : String(err)}` },
          500
        );
      }
    }

    // Статические файлы (index.html, картинки, стили, скрипты)
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  }
};
