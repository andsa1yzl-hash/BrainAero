'use strict';

require('dotenv').config();
const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT) || 10000;
const BOT_TOKEN = String(process.env.BOT_TOKEN || '').trim();
const WEBHOOK_SECRET = String(process.env.WEBHOOK_SECRET || '').trim();
const ADMIN_TG_ID = Number(process.env.ADMIN_TG_ID || 0);
const ADMIN_CHAT_ID = String(process.env.ADMIN_CHAT_ID || ADMIN_TG_ID || '').trim();
const WEBAPP_URL = String(process.env.WEBAPP_URL || 'https://brainaero.onrender.com').replace(/\/+$/, '');
const DATABASE_URL = String(process.env.DATABASE_URL || '').trim();

const ASSETS_BASE = String(process.env.ASSETS_BASE_URL || 'https://raw.githubusercontent.com/andsa1yzl-hash/BrainAero/main').replace(/\/+$/, '');
const EXTRA_ASSETS_BASE = String(process.env.EXTRA_ASSETS_BASE_URL || 'https://raw.githubusercontent.com/forerer-afk/brainroterX/main').replace(/\/+$/, '');

const REQUIRED_CHANNEL_USERNAME = '@BrainrotAero';
const REQUIRED_NICK_TAG = '@BrainrotAero';
const MIN_DEPOSIT_FOR_WITHDRAW = 0;
const RTP_FACTOR = 0.94;
const MAX_UPGRADE_CHANCE = 75;
const CASE_MIN_DROP_RATIO = 0.48;
const CASE_PROFIT_CHANCE = 0.42;
const FREE_CASE_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const TRADE_WINDOW_MS = 5 * 60 * 1000;

if (!DATABASE_URL) {
    console.error('[FATAL] DATABASE_URL не задан в переменных окружения!');
    process.exit(1);
}

const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
});

/* ================= ИГРОВОЙ КАТАЛОГ ================= */
const BRAINROTS = [
    { id: 'noobini_pizzanini', name: 'Noobini Pizzanini', price: 2, img: `${ASSETS_BASE}/Brainrots/Noobini%20Pizzanini.webp` },
    { id: 'lirili_larila', name: 'Lirilì Larilà', price: 3, img: `${ASSETS_BASE}/Brainrots/Liril%C3%AC%20Laril%C3%A0.webp` },
    { id: 'tim_cheese', name: 'Tim Cheese', price: 4, img: `${ASSETS_BASE}/Brainrots/Tim%20Cheese.webp` },
    { id: 'fluriflura', name: 'Fluriflura', price: 5, img: `${ASSETS_BASE}/Brainrots/Fluriflura.webp` },
    { id: 'talpa_di_fero', name: 'Talpa Di Fero', price: 6, img: `${ASSETS_BASE}/Brainrots/Talpa%20Di%20Fero.webp` },
    { id: 'svinina_bombardino', name: 'Svinina Bombardino', price: 8, img: `${ASSETS_BASE}/Brainrots/Svinina%20Bombardino.webp` },
    { id: 'pipi_kiwi', name: 'Pipi Kiwi', price: 10, img: `${ASSETS_BASE}/Brainrots/Pipi%20Kiwi.webp` },
    { id: 'trippi_troppi', name: 'Trippi Troppi', price: 13, img: `${ASSETS_BASE}/Brainrots/Trippi%20Troppi.webp` },
    { id: 'tung_tung_sahur', name: 'Tung Tung Tung Sahur', price: 16, img: `${ASSETS_BASE}/Brainrots/Tung%20Tung%20Tung%20Sahur.webp` },
    { id: 'gangster_footera', name: 'Gangster Footera', price: 20, img: `${ASSETS_BASE}/Brainrots/Gangster%20Footera.webp` },
    { id: 'bandito_bobritto', name: 'Bandito Bobritto', price: 25, img: `${ASSETS_BASE}/Brainrots/Bandito%20Bobritto.webp` },
    { id: 'boneca_ambalabu', name: 'Boneca Ambalabu', price: 30, img: `${ASSETS_BASE}/Brainrots/Boneca%20Ambalabu.webp` },
    { id: 'cacto_hipopotamo', name: 'Cacto Hipopotamo', price: 36, img: `${ASSETS_BASE}/Brainrots/Cacto%20Hipopotamo.webp` },
    { id: 'ta_ta_ta_sahur', name: 'Ta Ta Ta Ta Sahur', price: 42, img: `${ASSETS_BASE}/Brainrots/Ta%20Ta%20Ta%20Ta%20Sahur.webp` },
    { id: 'tric_trac_baraboom', name: 'Tric Trac Baraboom', price: 50, img: `${ASSETS_BASE}/Brainrots/Tric%20Trac%20Baraboom.webp` },
    { id: 'cappuccino_assassino', name: 'Cappuccino Assassino', price: 60, img: `${ASSETS_BASE}/Brainrots/Cappuccino%20Assassino.webp` },
    { id: 'brr_brr_patapim', name: 'Brr Brr Patapim', price: 72, img: `${ASSETS_BASE}/Brainrots/Brr%20Brr%20Patapim.webp` },
    { id: 'trulimero_trulicina', name: 'Trulimero Trulicina', price: 85, img: `${ASSETS_BASE}/Brainrots/Trulimero%20Trulicina.webp` },
    { id: 'bambini_crostini', name: 'Bambini Crostini', price: 100, img: `${ASSETS_BASE}/Brainrots/Bambini%20Crostini.webp` },
    { id: 'bananita_dolphinita', name: 'Bananita Dolphinita', price: 120, img: `${ASSETS_BASE}/Brainrots/Bananita%20Dolphinita.webp` },
    { id: 'perochello_lemonchello', name: 'Perochello Lemonchello', price: 145, img: `${ASSETS_BASE}/Brainrots/Perochello%20Lemonchello.webp` },
    { id: 'brri_brri_bicus', name: 'Brri Brri Bicus Dicus Bombicus', price: 175, img: `${ASSETS_BASE}/Brainrots/Brri%20Brri%20Bicus%20Dicus%20Bombicus.webp` },
    { id: 'avocadini_guffo', name: 'Avocadini Guffo', price: 210, img: `${ASSETS_BASE}/Brainrots/Avocadini%20Guffo.webp` },
    { id: 'salamino_penguino', name: 'Salamino Penguino', price: 250, img: `${ASSETS_BASE}/Brainrots/Salamino%20Penguino.webp` },
    { id: 'burbaloni_loliloli', name: 'Burbaloni Loliloli', price: 300, img: `${ASSETS_BASE}/Brainrots/Burbaloni%20Loliloli.webp` },
    { id: 'chimpanzini_bananini', name: 'Chimpanzini Bananini', price: 360, img: `${ASSETS_BASE}/Brainrots/Chimpanzini%20Bananini.webp` },
    { id: 'ballerina_cappuccina', name: 'Ballerina Cappuccina', price: 430, img: `${ASSETS_BASE}/Brainrots/Ballerina%20Cappuccina.webp` },
    { id: 'chef_crabracadabra', name: 'Chef Crabracadabra', price: 510, img: `${ASSETS_BASE}/Brainrots/Chef%20Crabracadabra.webp` },
    { id: 'lionel_cactuseli', name: 'Lionel Cactuseli', price: 600, img: `${ASSETS_BASE}/Brainrots/Lionel%20Cactuseli.webp` },
    { id: 'glorbo_fruttodrillo', name: 'Glorbo Fruttodrillo', price: 710, img: `${ASSETS_BASE}/Brainrots/Glorbo%20Fruttodrillo.webp` },
    { id: 'blueberrinni_octopusini', name: 'Blueberrinni Octopusini', price: 840, img: `${ASSETS_BASE}/Brainrots/Blueberrinni%20Octopusini.webp` },
    { id: 'strawberelli_flamingelli', name: 'Strawberelli Flamingelli', price: 990, img: `${ASSETS_BASE}/Brainrots/Strawberelli%20Flamingelli.webp` },
    { id: 'pandaccini_bananini', name: 'Pandaccini Bananini', price: 1180, img: `${ASSETS_BASE}/Brainrots/Pandaccini%20Bananini.webp` },
    { id: 'cocosini_mama', name: 'Cocosini Mama', price: 1400, img: `${ASSETS_BASE}/Brainrots/Cocosini%20Mama.webp` },
    { id: 'sigma_boy', name: 'Sigma Boy', price: 1650, img: `${ASSETS_BASE}/Brainrots/Sigma%20Boy.webp` },
    { id: 'pi_pi_watermelon', name: 'Pi Pi Watermelon', price: 1950, img: `${ASSETS_BASE}/Brainrots/Pi%20Pi%20Watermelon.webp` },
    { id: 'frigo_camelo', name: 'Frigo Camelo', price: 2300, img: `${ASSETS_BASE}/Brainrots/Frigo%20Camelo.webp` },
    { id: 'orangutini_ananassini', name: 'Orangutini Ananassini', price: 2700, img: `${ASSETS_BASE}/Brainrots/Orangutini%20Ananassini.webp` },
    { id: 'rhino_toasterino', name: 'Rhino Toasterino', price: 3200, img: `${ASSETS_BASE}/Brainrots/Rhino%20Toasterino.webp` },
    { id: 'bombardiro_crocodilo', name: 'Bombardiro Crocodilo', price: 3800, img: `${ASSETS_BASE}/Brainrots/Bombardiro%20Crocodilo.webp` },
    { id: 'spioniro_golubiro', name: 'Spioniro Golubiro', price: 4500, img: `${ASSETS_BASE}/Brainrots/Spioniro%20Golubiro.webp` },
    { id: 'bombombini_gusini', name: 'Bombombini Gusini', price: 5300, img: `${ASSETS_BASE}/Brainrots/Bombombini%20Gusini.webp` },
    { id: 'zibra_zubra_zibralini', name: 'Zibra Zubra Zibralini', price: 6200, img: `${ASSETS_BASE}/Brainrots/Zibra%20Zubra%20Zibralini.webp` },
    { id: 'tigrilini_watermelini', name: 'Tigrilini Watermelini', price: 7300, img: `${ASSETS_BASE}/Brainrots/Tigrilini%20Watermelini.webp` },
    { id: 'cavallo_virtuoso', name: 'Cavallo Virtuoso', price: 8600, img: `${ASSETS_BASE}/Brainrots/Cavallo%20Virtuoso.webp` },
    { id: 'gorillo_watermelondrillo', name: 'Gorillo Watermelondrillo', price: 10100, img: `${ASSETS_BASE}/Brainrots/Gorillo%20Watermelondrillo.webp` },
    { id: 'avocadorilla', name: 'Avocadorilla', price: 11900, img: `${ASSETS_BASE}/Brainrots/Avocadorilla.webp` },
    { id: 'tob_tobi_tobi', name: 'Tob Tobi Tobi', price: 14000, img: `${ASSETS_BASE}/Brainrots/Tob%20Tobi%20Tobi.webp` },
    { id: 'ganganzelli_trulala', name: 'Ganganzelli Trulala', price: 16500, img: `${ASSETS_BASE}/Brainrots/Ganganzelli%20Trulala.webp` },
    { id: 'te_te_te_sahur', name: 'Te Te Te Sahur', price: 19400, img: `${ASSETS_BASE}/Brainrots/Te%20Te%20Te%20Sahur.webp` },
    { id: 'tracoducotulu_delapeladustuz', name: 'Tracoducotulu Delapeladustuz', price: 22800, img: `${ASSETS_BASE}/Brainrots/Tracoducotulu%20Delapeladustuz.webp` },
    { id: 'lerulerulerule', name: 'Lerulerulerule', price: 26800, img: `${ASSETS_BASE}/Brainrots/Lerulerulerule.webp` },
    { id: 'carloo', name: 'Carloo', price: 31500, img: `${ASSETS_BASE}/Brainrots/Carloo.webp` },
    { id: 'carrotini_brainini', name: 'Carrotini Brainini', price: 37000, img: `${ASSETS_BASE}/Brainrots/Carrotini%20Brainini.webp` },
    { id: 'coco_elefanto', name: 'Coco Elefanto', price: 43500, img: `${ASSETS_BASE}/Brainrots/Coco%20Elefanto.webp` },
    { id: 'girafa_celestre', name: 'Girafa Celestre', price: 51000, img: `${ASSETS_BASE}/Brainrots/Girafa%20Celestre.webp` },
    { id: 'gattatino_nyanino', name: 'Gattatino Nyanino', price: 60000, img: `${ASSETS_BASE}/Brainrots/Gattatino%20Nyanino.webp` },
    { id: 'chihuanini_taconini', name: 'Chihuanini Taconini', price: 70500, img: `${ASSETS_BASE}/Brainrots/Chihuanini%20Taconini.webp` },
    { id: 'matteo', name: 'Matteo', price: 83000, img: `${ASSETS_BASE}/Brainrots/Matteo.webp` },
    { id: 'tralalero_tralala', name: 'Tralalero Tralala', price: 98000, img: `${ASSETS_BASE}/Brainrots/Tralalero%20Tralala.webp` },
    { id: 'los_crocodillitos', name: 'Los Crocodillitos', price: 115000, img: `${ASSETS_BASE}/Brainrots/Los%20Crocodillitos.webp` },
    { id: 'espresso_signora', name: 'Espresso Signora', price: 135000, img: `${ASSETS_BASE}/Brainrots/Espresso%20Signora.webp` },
    { id: 'odin_din_din_dun', name: 'Odin Din Din Dun', price: 159000, img: `${ASSETS_BASE}/Brainrots/Odin%20Din%20Din%20Dun.webp` },
    { id: 'statutino_libertino', name: 'Statutino Libertino', price: 187000, img: `${ASSETS_BASE}/Brainrots/Statutino%20Libertino.webp` },
    { id: 'tukanno_bananno', name: 'Tukanno Bananno', price: 220000, img: `${ASSETS_BASE}/Brainrots/Tukanno%20Bananno.webp` },
    { id: 'trenostruzzo_turbo_3000', name: 'Trenostruzzo Turbo 3000', price: 259000, img: `${ASSETS_BASE}/Brainrots/Trenostruzzo%20Turbo%203000.webp` },
    { id: 'trippi_troppi_troppa_trippa', name: 'Trippi Troppi Troppa Trippa', price: 305000, img: `${ASSETS_BASE}/Brainrots/Trippi%20Troppi%20Troppa%20Trippa.webp` },
    { id: 'ballerina_lololo', name: 'Ballerina Lololo', price: 359000, img: `${ASSETS_BASE}/Brainrots/Ballerina%20Lololo.webp` },
    { id: 'los_tungtungtungcitos', name: 'Los Tungtungtungcitos', price: 422000, img: `${ASSETS_BASE}/Brainrots/Los%20Tungtungtungcitos.webp` },
    { id: 'piccione_macchina', name: 'Piccione Macchina', price: 496000, img: `${ASSETS_BASE}/Brainrots/Piccione%20Macchina.webp` },
    { id: 'tralalita_tralala', name: 'Tralalita Tralala', price: 583000, img: `${ASSETS_BASE}/Brainrots/Tralalita%20Tralala.webp` },
    { id: 'orcalero_orcala', name: 'Orcalero Orcala', price: 685000, img: `${ASSETS_BASE}/Brainrots/Orcalero%20Orcala.webp` },
    { id: 'la_vacca_saturno', name: 'La Vacca Saturno Saturnita', price: 805000, img: `${ASSETS_BASE}/Brainrots/La%20Vacca%20Saturno%20Saturnita.webp` },
    { id: 'chimpanzini_spiderini', name: 'Chimpanzini Spiderini', price: 945000, img: `${ASSETS_BASE}/Brainrots/Chimpanzini%20Spiderini.webp` },
    { id: 'los_tralaleritos', name: 'Los Tralaleritos', price: 1110000, img: `${ASSETS_BASE}/Brainrots/Los%20Tralaleritos.webp` },
    { id: 'las_tralaleritas', name: 'Las Tralaleritas', price: 1300000, img: `${ASSETS_BASE}/Brainrots/Las%20Tralaleritas.webp` },
    { id: 'graipuss_medussi', name: 'Graipuss Medussi', price: 1530000, img: `${ASSETS_BASE}/Brainrots/Graipuss%20Medussi.webp` },
    { id: 'la_grande_combinasion', name: 'La Grande Combinasion', price: 1800000, img: `${ASSETS_BASE}/Brainrots/La%20Grande%20Combinasion.webp` },
    { id: 'nuclearo_dinossauro', name: 'Nuclearo Dinossauro', price: 2120000, img: `${ASSETS_BASE}/Brainrots/Nuclearo%20Dinossauro.webp` },
    { id: 'garama_and_madundung', name: 'Garama and Madundung', price: 2500000, img: `${ASSETS_BASE}/Brainrots/Garama%20and%20Madundung.webp` },
    { id: 'torrtuginni_dragonfrutini', name: 'Torrtuginni Dragonfrutini', price: 2950000, img: `${ASSETS_BASE}/Brainrots/Torrtuginni%20Dragonfrutini.webp` },
    { id: 'pot_hotspot', name: 'Pot Hotspot', price: 3480000, img: `${ASSETS_BASE}/Brainrots/Pot%20Hotspot.webp` },
    { id: 'las_vaquitas_saturnitas', name: 'Las Vaquitas Saturnitas', price: 4100000, img: `${ASSETS_BASE}/Brainrots/Las%20Vaquitas%20Saturnitas.webp` },
    { id: 'chicleteira_bicicleteira', name: 'Chicleteira Bicicleteira', price: 4830000, img: `${ASSETS_BASE}/Brainrots/Chicleteira%20Bicicleteira.webp` },
    { id: 'agarrini_la_palini', name: 'Agarrini la Palini', price: 5690000, img: `${ASSETS_BASE}/Brainrots/Agarrini%20la%20Palini.webp` },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 6700000, img: `${ASSETS_BASE}/Brainrots/Dragon%20Cannelloni.webp` },
    { id: 'los_combinasionas', name: 'Los Combinasionas', price: 7900000, img: `${ASSETS_BASE}/Brainrots/Los%20Combinasionas.webp` },
    { id: 'karkerkar_kurkur', name: 'Karkerkar Kurkur', price: 9300000, img: `${ASSETS_BASE}/Brainrots/Karkerkar%20Kurkur.webp` },
    { id: 'los_hotspotsitos', name: 'Los Hotspotsitos', price: 11000000, img: `${ASSETS_BASE}/Brainrots/Los%20Hotspotsitos.webp` },
    { id: 'esok_sekolah', name: 'Esok Sekolah', price: 13000000, img: `${ASSETS_BASE}/Brainrots/Esok%20Sekolah.webp` },
    { id: 'ketupat_kepat', name: 'Ketupat Kepat', price: 15300000, img: `${ASSETS_BASE}/Brainrots/Ketupat%20Kepat.webp` },
    { id: 'la_supreme_combinasion', name: 'La Supreme Combinasion', price: 18000000, img: `${ASSETS_BASE}/Brainrots/La%20Supreme%20Combinasion.webp` },
    { id: 'nooo_my_hotspot', name: 'Nooo My Hotspot', price: 21200000, img: `${ASSETS_BASE}/Brainrots/Nooo%20My%20Hotspot.webp` },
    { id: 'spaghetti_tualetti', name: 'Spaghetti Tualetti', price: 25000000, img: `${ASSETS_BASE}/Brainrots/Spaghetti%20Tualetti.webp` },
    { id: 'strawberry_elephant', name: 'Strawberry Elephant', price: 30000000, img: `${ASSETS_BASE}/Brainrots/Strawberry%20Elephant.webp` },
    { id: 'burguro_and_fryuro', name: 'Burguro and Fryuro', price: 36000000, img: `${EXTRA_ASSETS_BASE}/burguroandfryuro.png` },
    { id: 'cerberus', name: 'Cerberus', price: 43000000, img: `${EXTRA_ASSETS_BASE}/cerberus.png` },
    { id: 'los_spaghettis', name: 'Los Spaghettis', price: 52000000, img: `${EXTRA_ASSETS_BASE}/losspaghettis.png` }
];

const CASES = [
    {
        id: 'case_tgk',
        name: 'За подписку ТГК',
        type: 'free_tg',
        price: 0,
        barColor: '#22c55e',
        img: `${ASSETS_BASE}/cases/tgk.png`,
        rewards: [2, 3, 4, 5, 6, 7, 8]
    },
    {
        id: 'case_nick',
        name: 'За тег в нике',
        type: 'free_nick',
        price: 0,
        barColor: '#f43f5e',
        img: `${ASSETS_BASE}/cases/username.png`,
        rewards: [2, 3, 4, 5, 6, 7, 8]
    },
    {
        id: 'case_basic',
        name: 'Базовый',
        type: 'paid',
        price: 15,
        barColor: '#22c55e',
        img: `${ASSETS_BASE}/cases/basic.png`,
        poolIds: ['pipi_kiwi', 'trippi_troppi', 'tung_tung_sahur', 'gangster_footera', 'bandito_bobritto', 'boneca_ambalabu', 'cacto_hipopotamo', 'ta_ta_ta_sahur']
    },
    {
        id: 'case_autumn',
        name: 'Осенний',
        type: 'paid',
        price: 75,
        barColor: '#f59e0b',
        img: `${ASSETS_BASE}/cases/autumn.png`,
        poolIds: ['ta_ta_ta_sahur', 'tric_trac_baraboom', 'cappuccino_assassino', 'brr_brr_patapim', 'trulimero_trulicina', 'bambini_crostini', 'bananita_dolphinita', 'perochello_lemonchello']
    },
    {
        id: 'case_winter',
        name: 'Зимний',
        type: 'paid',
        price: 280,
        barColor: '#38bdf8',
        img: `${ASSETS_BASE}/cases/winter.png`,
        poolIds: ['perochello_lemonchello', 'brri_brri_bicus', 'avocadini_guffo', 'salamino_penguino', 'burbaloni_loliloli', 'chimpanzini_bananini', 'ballerina_cappuccina', 'chef_crabracadabra']
    },
    {
        id: 'case_money',
        name: 'Денежный',
        type: 'paid',
        price: 1200,
        barColor: '#10b981',
        img: `${ASSETS_BASE}/cases/money.png`,
        poolIds: ['lionel_cactuseli', 'glorbo_fruttodrillo', 'blueberrinni_octopusini', 'strawberelli_flamingelli', 'pandaccini_bananini', 'cocosini_mama', 'sigma_boy', 'pi_pi_watermelon']
    },
    {
        id: 'case_royal',
        name: 'Королевский',
        type: 'paid',
        price: 550000,
        barColor: '#f43f5e',
        img: `${ASSETS_BASE}/cases/royal.png`,
        poolIds: ['ballerina_lololo', 'los_tungtungtungcitos', 'piccione_macchina', 'tralalita_tralala', 'orcalero_orcala', 'la_vacca_saturno', 'chimpanzini_spiderini', 'graipuss_medussi', 'la_grande_combinasion', 'nuclearo_dinossauro', 'garama_and_madundung', 'dragon_cannelloni', 'burguro_and_fryuro', 'cerberus']
    }
];

const DEPOSIT_CATALOG = [
    { id: 'garama_and_madundung', name: 'Garama and Madundung', price: 2500000, img: `${ASSETS_BASE}/Brainrots/Garama%20and%20Madundung.webp` },
    { id: 'dragon_cannelloni', name: 'Dragon Cannelloni', price: 6700000, img: `${ASSETS_BASE}/Brainrots/Dragon%20Cannelloni.webp` },
    { id: 'burguro_and_fryuro', name: 'Burguro and Fryuro', price: 36000000, img: `${EXTRA_ASSETS_BASE}/burguroandfryuro.png` },
    { id: 'cerberus', name: 'Cerberus', price: 43000000, img: `${EXTRA_ASSETS_BASE}/cerberus.png` },
    { id: 'la_grande_combinasion', name: 'La Grande Combinasion', price: 1800000, img: `${ASSETS_BASE}/Brainrots/La%20Grande%20Combinasion.webp` },
    { id: 'nuclearo_dinossauro', name: 'Nuclearo Dinossauro', price: 2120000, img: `${ASSETS_BASE}/Brainrots/Nuclearo%20Dinossauro.webp` }
];

const WITHDRAWABLE_IDS = [
    'garama_and_madundung',
    'burguro_and_fryuro',
    'cerberus',
    'dragon_cannelloni',
    'la_grande_combinasion',
    'nuclearo_dinossauro',
    'strawberry_elephant',
    'los_spaghettis'
];

const brainrotMap = new Map(BRAINROTS.map(b => [b.id, b]));
const caseMap = new Map(CASES.map(c => [c.id, c]));
const depositCatalogMap = new Map(DEPOSIT_CATALOG.map(d => [d.id, d]));

/* ================= ИНИЦИАЛИЗАЦИЯ И МИГРАЦИЯ БД ================= */
async function initDatabase() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            tg_id BIGINT PRIMARY KEY,
            username TEXT DEFAULT '',
            first_name TEXT DEFAULT '',
            photo_url TEXT DEFAULT '',
            coins BIGINT NOT NULL DEFAULT 0,
            total_deposited BIGINT NOT NULL DEFAULT 0,
            inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
            best_drop JSONB DEFAULT NULL,
            next_tg_case_at BIGINT NOT NULL DEFAULT 0,
            next_nick_case_at BIGINT NOT NULL DEFAULT 0,
            last_seen BIGINT NOT NULL DEFAULT 0,
            updated_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            id INT PRIMARY KEY DEFAULT 1,
            withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE,
            updated_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS promos (
            code TEXT PRIMARY KEY,
            reward_coins BIGINT NOT NULL DEFAULT 10,
            max_uses INT NOT NULL DEFAULT 50,
            used_by JSONB NOT NULL DEFAULT '[]'::jsonb,
            created_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS deposits (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT DEFAULT '',
            roblox_nick TEXT NOT NULL,
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            total_coins BIGINT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'pending_operator',
            operator_target_nick TEXT DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL DEFAULT 0
        );

        CREATE TABLE IF NOT EXISTS withdrawals (
            id TEXT PRIMARY KEY,
            tg_id BIGINT NOT NULL,
            username TEXT DEFAULT '',
            roblox_nick TEXT NOT NULL,
            uid TEXT DEFAULT '',
            items JSONB NOT NULL DEFAULT '[]'::jsonb,
            brainrot_name TEXT DEFAULT '',
            brainrot_price BIGINT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'queued',
            operator_target_nick TEXT DEFAULT '',
            trade_expires_at BIGINT NOT NULL DEFAULT 0,
            created_at BIGINT NOT NULL DEFAULT 0
        );
    `);

    // Безопасная миграция на случай старых таблиц
    await pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS first_name TEXT DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url TEXT DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS coins BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS total_deposited BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS inventory JSONB NOT NULL DEFAULT '[]'::jsonb;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS best_drop JSONB DEFAULT NULL;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_tg_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS next_nick_case_at BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen BIGINT NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at BIGINT NOT NULL DEFAULT 0;

        ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS id INT DEFAULT 1;
        ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE;
        ALTER TABLE app_settings ADD COLUMN IF NOT EXISTS updated_at BIGINT NOT NULL DEFAULT 0;
    `);

    await pool.query(`
        INSERT INTO app_settings (id, withdrawals_enabled, updated_at)
        VALUES (1, TRUE, $1)
        ON CONFLICT (id) DO NOTHING
    `, [Date.now()]);
}

/* ================= TELEGRAM AUTH & HELPERS ================= */
function verifyTelegramInitData(initData) {
    if (!initData || !BOT_TOKEN) return null;
    try {
        const params = new URLSearchParams(initData);
        const hash = params.get('hash');
        if (!hash) return null;
        params.delete('hash');

        const pairs = Array.from(params.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => `${k}=${v}`);
        const dataCheckString = pairs.join('\n');

        const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
        const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

        const a = Buffer.from(computedHash, 'hex');
        const b = Buffer.from(hash, 'hex');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

        const userRaw = params.get('user');
        if (!userRaw) return null;
        return JSON.parse(userRaw);
    } catch {
        return null;
    }
}

async function sendTelegramMessage(chatId, text, replyMarkup = null) {
    if (!BOT_TOKEN || !chatId) return;
    try {
        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: chatId,
                text,
                parse_mode: 'HTML',
                ...(replyMarkup ? { reply_markup: replyMarkup } : {})
            })
        });
    } catch {}
}

async function checkUserSubscribed(tgId) {
    if (!BOT_TOKEN) return false;
    try {
        const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChatMember?chat_id=${encodeURIComponent(REQUIRED_CHANNEL_USERNAME)}&user_id=${tgId}`);
        const data = await res.json();
        const status = data?.result?.status;
        return ['member', 'administrator', 'creator', 'restricted'].includes(status);
    } catch {
        return false;
    }
}

async function ensureUser(tgUser) {
    const tgId = Number(tgUser.id);
    const username = String(tgUser.username || '').replace(/^@/, '');
    const firstName = String(tgUser.first_name || '');
    const photoUrl = String(tgUser.photo_url || '');
    const now = Date.now();

    const res = await pool.query(`
        INSERT INTO users (tg_id, username, first_name, photo_url, coins, total_deposited, inventory, last_seen, updated_at)
        VALUES ($1, $2, $3, $4, 0, 0, '[]'::jsonb, $5, $5)
        ON CONFLICT (tg_id) DO UPDATE SET
            username = CASE WHEN EXCLUDED.username <> '' THEN EXCLUDED.username ELSE users.username END,
            first_name = CASE WHEN EXCLUDED.first_name <> '' THEN EXCLUDED.first_name ELSE users.first_name END,
            photo_url = CASE WHEN EXCLUDED.photo_url <> '' THEN EXCLUDED.photo_url ELSE users.photo_url END,
            last_seen = EXCLUDED.last_seen
        RETURNING *
    `, [tgId, username, firstName, photoUrl, now]);

    return res.rows[0];
}

async function buildUserPayload(userRow) {
    const tgId = Number(userRow.tg_id);
    const now = Date.now();

    const [settingsRes, myWRes, allWRes, onlineRes] = await Promise.all([
        pool.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1'),
        pool.query(`SELECT * FROM withdrawals WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`, [tgId]),
        pool.query(`SELECT id FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`),
        pool.query(`SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen > $1`, [now - 5 * 60 * 1000])
    ]);

    const posMap = new Map();
    allWRes.rows.forEach((r, idx) => posMap.set(r.id, idx + 1));

    const myRequests = myWRes.rows.map(w => ({
        id: w.id,
        uid: w.uid || '',
        items: Array.isArray(w.items) ? w.items : [],
        brainrotName: w.brainrot_name,
        brainrotPrice: Number(w.brainrot_price) || 0,
        robloxNick: w.roblox_nick,
        status: w.status,
        operatorTargetNick: w.operator_target_nick || '',
        tradeExpiresAt: Number(w.trade_expires_at) || 0,
        position: posMap.get(w.id) || 1
    }));

    const totalDeposited = Number(userRow.total_deposited) || 0;
    const isAdmin = (ADMIN_TG_ID > 0 && tgId === ADMIN_TG_ID) || String(userRow.username || '').toLowerCase() === 'saintezz7';

    return {
        tgId,
        username: userRow.username || userRow.first_name || `id${tgId}`,
        photoUrl: userRow.photo_url || '',
        balance: Number(userRow.coins) || 0,
        totalDeposited,
        canWithdrawByDeposit: totalDeposited >= MIN_DEPOSIT_FOR_WITHDRAW,
        inventory: Array.isArray(userRow.inventory) ? userRow.inventory : [],
        bestDrop: userRow.best_drop || null,
        nextTgCaseAt: Number(userRow.next_tg_case_at) || 0,
        nextNickCaseAt: Number(userRow.next_nick_case_at) || 0,
        isAdmin,
        onlineCount: Math.max(1, onlineRes.rows[0]?.cnt || 1),
        withdrawalsEnabled: settingsRes.rows[0]?.withdrawals_enabled !== false,
        myRequests,
        queueLength: allWRes.rows.length
    };
}

async function authMiddleware(req, res, next) {
    try {
        const initData = String(req.headers['x-telegram-init-data'] || '');
        const tgUser = verifyTelegramInitData(initData);
        if (!tgUser || !tgUser.id) {
            return res.status(401).json({ error: 'Ошибка авторизации Telegram WebApp' });
        }
        req.tgUser = tgUser;
        req.userRow = await ensureUser(tgUser);
        next();
    } catch (err) {
        console.error('[AUTH ERROR]', err);
        res.status(500).json({ error: 'Ошибка сервера авторизации' });
    }
}

function adminOnly(req, res, next) {
    const tgId = Number(req.userRow?.tg_id);
    const uname = String(req.userRow?.username || '').toLowerCase();
    if ((ADMIN_TG_ID > 0 && tgId === ADMIN_TG_ID) || uname === 'saintezz7') {
        return next();
    }
    return res.status(403).json({ error: 'Доступ запрещён' });
}

/* ================= ПРОКСИ ИЗОБРАЖЕНИЙ ================= */
const imageCache = new Map();
app.get('/api/image-proxy', async (req, res) => {
    const primary = String(req.query.url || '').trim();
    const fallbacks = String(req.query.fallbacks || '').split('|').map(s => s.trim()).filter(Boolean);
    const candidates = [...new Set([primary, ...fallbacks])].filter(u => /^https:\/\/(raw\.githubusercontent\.com|github\.com|t\.me|cdn\d*\.telesco\.pe)/i.test(u));

    if (!candidates.length) return res.status(400).end();

    for (const url of candidates) {
        const cached = imageCache.get(url);
        if (cached && Date.now() - cached.ts < 3600 * 1000) {
            res.setHeader('Content-Type', cached.type);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            return res.send(cached.buf);
        }
        try {
            const upstream = await fetch(url, { signal: AbortSignal.timeout(5000) });
            if (!upstream.ok) continue;
            const ctype = upstream.headers.get('content-type') || 'image/png';
            if (!ctype.startsWith('image/')) continue;
            const buf = Buffer.from(await upstream.arrayBuffer());
            if (buf.length < 32) continue;
            if (imageCache.size > 250) imageCache.clear();
            imageCache.set(url, { buf, type: ctype, ts: Date.now() });
            res.setHeader('Content-Type', ctype);
            res.setHeader('Cache-Control', 'public, max-age=86400');
            return res.send(buf);
        } catch {}
    }
    res.status(404).end();
});

/* ================= ПУБЛИЧНАЯ КОНФИГУРАЦИЯ ================= */
app.get('/api/public-config', (_req, res) => {
    res.json({
        assetsBase: ASSETS_BASE,
        extraAssetsBase: EXTRA_ASSETS_BASE,
        minDepositForWithdraw: MIN_DEPOSIT_FOR_WITHDRAW,
        rtpFactor: RTP_FACTOR,
        maxUpgradeChance: MAX_UPGRADE_CHANCE,
        caseMinDropRatio: CASE_MIN_DROP_RATIO,
        caseProfitChance: CASE_PROFIT_CHANCE,
        freeCaseCooldownMs: FREE_CASE_COOLDOWN_MS,
        requiredChannelUsername: REQUIRED_CHANNEL_USERNAME,
        requiredNickTag: REQUIRED_NICK_TAG,
        coinImg: `${ASSETS_BASE}/Coin.png`,
        logoImg: `${ASSETS_BASE}/Logo.png`,
        arrowImg: `${ASSETS_BASE}/Strelka.png`,
        bgImg: `${ASSETS_BASE}/Phon.png`,
        garamaBgImg: `${ASSETS_BASE}/GaramaBG.png`,
        dragonBgImg: `${ASSETS_BASE}/DragonBG.png`,
        brainrots: BRAINROTS,
        cases: CASES,
        depositCatalog: DEPOSIT_CATALOG,
        withdrawableIds: WITHDRAWABLE_IDS
    });
});

/* ================= ИГРОВЫЕ API ================= */
app.get('/api/state', authMiddleware, async (req, res) => {
    try {
        res.json(await buildUserPayload(req.userRow));
    } catch (err) {
        console.error('[STATE ERROR]', err);
        res.status(500).json({ error: 'Ошибка загрузки состояния' });
    }
});

app.post('/api/cases/open', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        const caseId = String(req.body?.caseId || '');
        const c = caseMap.get(caseId);
        if (!c) return res.status(400).json({ error: 'Кейс не найден' });

        const isFree = c.type === 'free_tg' || c.type === 'free_nick';
        const mult = isFree ? 1 : Math.max(1, Math.min(10, Math.floor(Number(req.body?.mult) || 1)));
        const now = Date.now();

        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.userRow.tg_id]);
        const user = uRes.rows[0];

        if (c.type === 'free_tg') {
            if (Number(user.next_tg_case_at) > now) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Кейс доступен раз в 24 часа' });
            }
            const sub = await checkUserSubscribed(user.tg_id);
            if (!sub) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: `Подпишитесь на канал ${REQUIRED_CHANNEL_USERNAME}` });
            }
            const rewards = c.rewards || [2, 3, 4, 5, 6, 7, 8];
            const rewardCoins = rewards[Math.floor(Math.random() * rewards.length)];
            const newCoins = Number(user.coins) + rewardCoins;
            const nextCd = now + FREE_CASE_COOLDOWN_MS;

            const upd = await client.query(
                'UPDATE users SET coins = $1, next_tg_case_at = $2, updated_at = $3 WHERE tg_id = $4 RETURNING *',
                [newCoins, nextCd, now, user.tg_id]
            );
            await client.query('COMMIT');
            const payload = await buildUserPayload(upd.rows[0]);
            return res.json({
                ...payload,
                isFreeCoinDrop: true,
                rewardCoins,
                drops: [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }]
            });
        }

        if (c.type === 'free_nick') {
            if (Number(user.next_nick_case_at) > now) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: 'Кейс доступен раз в 24 часа' });
            }
            const fullName = `${req.tgUser.first_name || ''} ${req.tgUser.last_name || ''}`.toLowerCase();
            if (!fullName.includes(REQUIRED_NICK_TAG.toLowerCase())) {
                await client.query('ROLLBACK');
                return res.status(400).json({ error: `Добавьте ${REQUIRED_NICK_TAG} в имя профиля Telegram` });
            }
            const rewards = c.rewards || [2, 3, 4, 5, 6, 7, 8];
            const rewardCoins = rewards[Math.floor(Math.random() * rewards.length)];
            const newCoins = Number(user.coins) + rewardCoins;
            const nextCd = now + FREE_CASE_COOLDOWN_MS;

            const upd = await client.query(
                'UPDATE users SET coins = $1, next_nick_case_at = $2, updated_at = $3 WHERE tg_id = $4 RETURNING *',
                [newCoins, nextCd, now, user.tg_id]
            );
            await client.query('COMMIT');
            const payload = await buildUserPayload(upd.rows[0]);
            return res.json({
                ...payload,
                isFreeCoinDrop: true,
                rewardCoins,
                drops: [{ brainrotId: `coin_${rewardCoins}`, price: rewardCoins, isCoin: true }]
            });
        }

        const totalCost = c.price * mult;
        const curCoins = Number(user.coins);
        const curInv = Array.isArray(user.inventory) ? [...user.inventory] : [];

        if (curCoins < totalCost) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Недостаточно монет на балансе' });
        }
        if (curInv.length + mult > 100) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'В инвентаре недостаточно места (макс. 100)' });
        }

        const minDrop = Math.floor(c.price * CASE_MIN_DROP_RATIO);
        const poolItems = (c.poolIds || []).map(id => brainrotMap.get(id)).filter(b => b && b.price >= minDrop);
        const lowItems = poolItems.filter(b => b.price <= c.price);
        const highItems = poolItems.filter(b => b.price > c.price);

        let bestDrop = user.best_drop || null;
        const drops = [];
        const canW = Number(user.total_deposited) >= MIN_DEPOSIT_FOR_WITHDRAW;

        for (let i = 0; i < mult; i++) {
            const isProfit = highItems.length > 0 && Math.random() < CASE_PROFIT_CHANCE;
            const bucket = isProfit ? highItems : (lowItems.length ? lowItems : poolItems);
            const picked = bucket[Math.floor(Math.random() * bucket.length)] || BRAINROTS[0];

            const uid = `${now}_${crypto.randomBytes(4).toString('hex')}`;
            curInv.push({
                uid,
                brainrotId: picked.id,
                withdrawableEligible: canW
            });
            drops.push({ uid, brainrotId: picked.id, price: picked.price, isCoin: false });

            if (!bestDrop || picked.price > Number(bestDrop.price || 0)) {
                bestDrop = { id: picked.id, name: picked.name, price: picked.price, img: picked.img };
            }
        }

        const balanceAfterDebit = curCoins - totalCost;
        const upd = await client.query(
            'UPDATE users SET coins = $1, inventory = $2::jsonb, best_drop = $3::jsonb, updated_at = $4 WHERE tg_id = $5 RETURNING *',
            [balanceAfterDebit, JSON.stringify(curInv), bestDrop ? JSON.stringify(bestDrop) : null, now, user.tg_id]
        );
        await client.query('COMMIT');

        const payload = await buildUserPayload(upd.rows[0]);
        res.json({ ...payload, balanceAfterDebit, drops });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[CASES OPEN ERROR]', err);
        res.status(500).json({ error: 'Внутренняя ошибка при открытии кейса' });
    } finally {
        client.release();
    }
});

app.post('/api/upgrade', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        const sourceUid = String(req.body?.sourceUid || '');
        const targetBrainrotId = String(req.body?.targetBrainrotId || '');
        const tgt = brainrotMap.get(targetBrainrotId);
        if (!sourceUid || !tgt) return res.status(400).json({ error: 'Некорректные параметры апгрейда' });

        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.userRow.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? [...user.inventory] : [];

        const idx = inv.findIndex(x => x.uid === sourceUid);
        if (idx === -1) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Предмет не найден в инвентаре' });
        }

        const qCheck = await client.query(
            `SELECT 1 FROM withdrawals WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade') AND (uid = $2 OR items::text LIKE $3)`,
            [user.tg_id, sourceUid, `%${sourceUid}%`]
        );
        if (qCheck.rowCount > 0) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Предмет находится в очереди на вывод' });
        }

        const srcEntry = inv[idx];
        const src = brainrotMap.get(srcEntry.brainrotId);
        if (!src || tgt.price <= src.price) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Целевой предмет должен быть дороже исходного' });
        }

        const chance = Math.max(1, Math.min(MAX_UPGRADE_CHANCE, Number(((src.price / tgt.price) * RTP_FACTOR * 100).toFixed(2))));
        const roll = Math.random() * 100;
        const win = roll < chance;
        const now = Date.now();

        const winArcDeg = (chance / 100) * 360;
        const stopDeg = win
            ? Number((Math.random() * Math.max(1, winArcDeg - 2) + 1).toFixed(2))
            : Number((winArcDeg + 2 + Math.random() * Math.max(1, 356 - winArcDeg)).toFixed(2));

        let bestDrop = user.best_drop || null;
        if (win) {
            inv[idx] = {
                uid: `${now}_${crypto.randomBytes(4).toString('hex')}`,
                brainrotId: tgt.id,
                withdrawableEligible: Boolean(srcEntry.withdrawableEligible) || Number(user.total_deposited) >= MIN_DEPOSIT_FOR_WITHDRAW
            };
            if (!bestDrop || tgt.price > Number(bestDrop.price || 0)) {
                bestDrop = { id: tgt.id, name: tgt.name, price: tgt.price, img: tgt.img };
            }
        } else {
            inv.splice(idx, 1);
        }

        const upd = await client.query(
            'UPDATE users SET inventory = $1::jsonb, best_drop = $2::jsonb, updated_at = $3 WHERE tg_id = $4 RETURNING *',
            [JSON.stringify(inv), bestDrop ? JSON.stringify(bestDrop) : null, now, user.tg_id]
        );
        await client.query('COMMIT');

        const payload = await buildUserPayload(upd.rows[0]);
        res.json({ ...payload, win, chance, stopDeg });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('[UPGRADE ERROR]', err);
        res.status(500).json({ error: 'Ошибка выполнения апгрейда' });
    } finally {
        client.release();
    }
});

app.post('/api/inventory/sell', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        const uid = String(req.body?.uid || '');
        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.userRow.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? [...user.inventory] : [];
        const idx = inv.findIndex(x => x.uid === uid);

        if (idx === -1) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Предмет не найден' });
        }

        const b = brainrotMap.get(inv[idx].brainrotId);
        const gained = b ? b.price : 0;
        inv.splice(idx, 1);
        const newCoins = Number(user.coins) + gained;

        const upd = await client.query(
            'UPDATE users SET coins = $1, inventory = $2::jsonb, updated_at = $3 WHERE tg_id = $4 RETURNING *',
            [newCoins, JSON.stringify(inv), Date.now(), user.tg_id]
        );
        await client.query('COMMIT');
        res.json({ ...(await buildUserPayload(upd.rows[0])), gained });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: 'Ошибка продажи предмета' });
    } finally {
        client.release();
    }
});

app.post('/api/inventory/sell-all', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const uRes = await client.query('SELECT * FROM users WHERE tg_id = $1 FOR UPDATE', [req.userRow.tg_id]);
        const user = uRes.rows[0];
        const inv = Array.isArray(user.inventory) ? user.inventory : [];

        const wRes = await client.query(
            `SELECT uid, items FROM withdrawals WHERE tg_id = $1 AND status IN ('queued', 'waiting_trade')`,
            [user.tg_id]
        );
        const lockedUids = new Set();
        wRes.rows.forEach(w => {
            if (w.uid) lockedUids.add(w.uid);
            if (Array.isArray(w.items)) w.items.forEach(s => s.uid && lockedUids.add(s.uid));
        });

        let gained = 0;
        const remaining = [];
        for (const item of inv) {
            if (lockedUids.has(item.uid)) {
                remaining.push(item);
            } else {
                const b = brainrotMap.get(item.brainrotId);
                gained += b ? b.price : 0;
            }
        }

        const newCoins = Number(user.coins) + gained;
        const upd = await client.query(
            'UPDATE users SET coins = $1, inventory = $2::jsonb, updated_at = $3 WHERE tg_id = $4 RETURNING *',
            [newCoins, JSON.stringify(remaining), Date.now(), user.tg_id]
        );
        await client.query('COMMIT');
        res.json({ ...(await buildUserPayload(upd.rows[0])), gained });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: 'Ошибка массовой продажи' });
    } finally {
        client.release();
    }
});

/* ================= ПРОМОКОДЫ ================= */
app.post('/api/promos/redeem', authMiddleware, async (req, res) => {
    const client = await pool.connect();
    try {
        const code = String(req.body?.code || '').trim().toUpperCase();
        if (!code) return res.status(400).json({ error: 'Введите промокод' });

        await client.query('BEGIN');
        const pRes = await client.query('SELECT * FROM promos WHERE code = $1 FOR UPDATE', [code]);
        if (pRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Промокод не найден' });
        }

        const promo = pRes.rows[0];
        const usedBy = Array.isArray(promo.used_by) ? promo.used_by : [];
        const tgId = Number(req.userRow.tg_id);

        if (usedBy.includes(tgId)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Вы уже активировали этот промокод' });
        }
        if (usedBy.length >= Number(promo.max_uses)) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: 'Лимит активаций промокода исчерпан' });
        }

        usedBy.push(tgId);
        const rewardCoins = Number(promo.reward_coins) || 0;
        await client.query('UPDATE promos SET used_by = $1::jsonb WHERE code = $2', [JSON.stringify(usedBy), code]);

        const uRes = await client.query(
            'UPDATE users SET coins = coins + $1, updated_at = $2 WHERE tg_id = $3 RETURNING *',
            [rewardCoins, Date.now(), tgId]
        );
        await client.query('COMMIT');

        res.json({ ...(await buildUserPayload(uRes.rows[0])), code, rewardCoins });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: 'Ошибка активации промокода' });
    } finally {
        client.release();
    }
});

/* ================= ДЕПОЗИТЫ И ВЫВОДЫ ================= */
app.post('/api/deposits', authMiddleware, async (req, res) => {
    try {
        const robloxNick = String(req.body?.robloxNick || '').trim();
        if (!/^[A-Za-z0-9_]{3,20}$/.test(robloxNick)) {
            return res.status(400).json({ error: 'Некорректный ник Roblox' });
        }
        const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
        const cleanItems = [];
        let totalQty = 0;
        let totalCoins = 0;

        for (const it of rawItems) {
            const cat = depositCatalogMap.get(String(it.id || ''));
            const qty = Math.max(0, Math.min(10, Math.floor(Number(it.qty) || 0)));
            if (!cat || qty <= 0) continue;
            totalQty += qty;
            totalCoins += cat.price * qty;
            cleanItems.push({ id: cat.id, name: cat.name, price: cat.price, qty });
        }

        if (totalQty < 1 || totalQty > 10) {
            return res.status(400).json({ error: 'Выберите от 1 до 10 предметов' });
        }

        const depId = `DEP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const now = Date.now();
        const uname = req.userRow.username || req.userRow.first_name || `id${req.userRow.tg_id}`;

        const ins = await pool.query(`
            INSERT INTO deposits (id, tg_id, username, roblox_nick, items, total_coins, status, created_at)
            VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'pending_operator', $7)
            RETURNING *
        `, [depId, req.userRow.tg_id, uname, robloxNick, JSON.stringify(cleanItems), totalCoins, now]);

        if (ADMIN_CHAT_ID) {
            const listStr = cleanItems.map(i => `• ${i.name} x${i.qty}`).join('\n');
            await sendTelegramMessage(
                ADMIN_CHAT_ID,
                `💰 <b>Новая заявка на пополнение ${depId}</b>\nИгрок: @${uname} (<code>${req.userRow.tg_id}</code>)\nRoblox: <code>${robloxNick}</code>\nСумма: <b>${totalCoins}</b> монет\n${listStr}`
            );
        }

        const d = ins.rows[0];
        res.json({
            deposit: {
                id: d.id,
                robloxNick: d.roblox_nick,
                totalCoins: Number(d.total_coins),
                status: d.status,
                operatorTargetNick: d.operator_target_nick || '',
                tradeExpiresAt: Number(d.trade_expires_at) || 0
            }
        });
    } catch (err) {
        console.error('[DEPOSIT CREATE ERROR]', err);
        res.status(500).json({ error: 'Ошибка создания заявки на пополнение' });
    }
});

app.get('/api/deposits/my', authMiddleware, async (req, res) => {
    const id = String(req.query.id || '');
    const r = await pool.query('SELECT * FROM deposits WHERE id = $1 AND tg_id = $2', [id, req.userRow.tg_id]);
    if (r.rowCount === 0) return res.status(404).json({ error: 'Заявка не найдена' });
    const d = r.rows[0];
    res.json({
        deposit: {
            id: d.id,
            robloxNick: d.roblox_nick,
            totalCoins: Number(d.total_coins),
            status: d.status,
            operatorTargetNick: d.operator_target_nick || '',
            tradeExpiresAt: Number(d.trade_expires_at) || 0
        }
    });
});

app.post('/api/withdrawals', authMiddleware, async (req, res) => {
    try {
        const sRes = await pool.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1');
        if (sRes.rows[0]?.withdrawals_enabled === false) {
            return res.status(400).json({ error: 'Вывод временно отключён администратором' });
        }

        const robloxNick = String(req.body?.robloxNick || '').trim();
        if (!/^[A-Za-z0-9_]{3,20}$/.test(robloxNick)) {
            return res.status(400).json({ error: 'Некорректный ник Roblox' });
        }

        const uids = Array.isArray(req.body?.itemUids) ? req.body.itemUids.map(String) : [];
        const inv = Array.isArray(req.userRow.inventory) ? req.userRow.inventory : [];
        const picked = [];

        for (const u of uids) {
            const entry = inv.find(x => x.uid === u);
            const b = entry ? brainrotMap.get(entry.brainrotId) : null;
            if (entry && b && WITHDRAWABLE_IDS.includes(b.id)) {
                picked.push({ uid: entry.uid, brainrotId: b.id, name: b.name, price: b.price });
            }
        }

        if (!picked.length) {
            return res.status(400).json({ error: 'Нет доступных предметов для вывода' });
        }

        const wId = `WDR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const totalPrice = picked.reduce((s, x) => s + x.price, 0);
        const namesStr = picked.map(x => x.name).join(', ');
        const uname = req.userRow.username || req.userRow.first_name || `id${req.userRow.tg_id}`;

        await pool.query(`
            INSERT INTO withdrawals (id, tg_id, username, roblox_nick, uid, items, brainrot_name, brainrot_price, status, created_at)
            VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, 'queued', $9)
        `, [wId, req.userRow.tg_id, uname, robloxNick, picked[0].uid, JSON.stringify(picked), namesStr, totalPrice, Date.now()]);

        const qCount = await pool.query(`SELECT COUNT(*)::int AS cnt FROM withdrawals WHERE status IN ('queued', 'waiting_trade')`);

        if (ADMIN_CHAT_ID) {
            await sendTelegramMessage(
                ADMIN_CHAT_ID,
                `📤 <b>Новая заявка на вывод ${wId}</b>\nИгрок: @${uname} (<code>${req.userRow.tg_id}</code>)\nRoblox: <code>${robloxNick}</code>\nПредметы: <b>${namesStr}</b> (${totalPrice} монет)`
            );
        }

        res.json({ request: { id: wId, position: qCount.rows[0]?.cnt || 1 } });
    } catch (err) {
        console.error('[WITHDRAW CREATE ERROR]', err);
        res.status(500).json({ error: 'Ошибка создания заявки на вывод' });
    }
});

/* ================= АДМИН-API ================= */
app.get('/api/admin/stats', authMiddleware, adminOnly, async (_req, res) => {
    const now = Date.now();
    const [onl, tot] = await Promise.all([
        pool.query('SELECT COUNT(*)::int AS cnt FROM users WHERE last_seen > $1', [now - 5 * 60 * 1000]),
        pool.query('SELECT COUNT(*)::int AS cnt FROM users')
    ]);
    res.json({ onlineCount: Math.max(1, onl.rows[0]?.cnt || 1), totalUsers: tot.rows[0]?.cnt || 1 });
});

app.post('/api/admin/grant-coins', authMiddleware, adminOnly, async (req, res) => {
    const coins = Math.max(1, Math.floor(Number(req.body?.coins) || 0));
    const depAdd = req.body?.countAsDeposit ? coins : 0;
    const upd = await pool.query(
        'UPDATE users SET coins = coins + $1, total_deposited = total_deposited + $2, updated_at = $3 WHERE tg_id = $4 RETURNING *',
        [coins, depAdd, Date.now(), req.userRow.tg_id]
    );
    res.json(await buildUserPayload(upd.rows[0]));
});

app.post('/api/admin/grant-item', authMiddleware, adminOnly, async (req, res) => {
    const b = brainrotMap.get(String(req.body?.brainrotId || ''));
    if (!b) return res.status(400).json({ error: 'Предмет не найден' });
    const inv = Array.isArray(req.userRow.inventory) ? [...req.userRow.inventory] : [];
    inv.push({ uid: `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`, brainrotId: b.id, withdrawableEligible: true });
    const upd = await pool.query(
        'UPDATE users SET inventory = $1::jsonb, updated_at = $2 WHERE tg_id = $3 RETURNING *',
        [JSON.stringify(inv), Date.now(), req.userRow.tg_id]
    );
    res.json(await buildUserPayload(upd.rows[0]));
});

app.post('/api/admin/global-grant', authMiddleware, adminOnly, async (req, res) => {
    const coins = Math.max(1, Math.floor(Number(req.body?.coins) || 0));
    await pool.query('UPDATE users SET coins = coins + $1, updated_at = $2', [coins, Date.now()]);
    const u = await pool.query('SELECT * FROM users WHERE tg_id = $1', [req.userRow.tg_id]);
    res.json(await buildUserPayload(u.rows[0]));
});

app.post('/api/admin/global-reset', authMiddleware, adminOnly, async (req, res) => {
    await pool.query('UPDATE users SET coins = 0, updated_at = $1', [Date.now()]);
    const u = await pool.query('SELECT * FROM users WHERE tg_id = $1', [req.userRow.tg_id]);
    res.json(await buildUserPayload(u.rows[0]));
});

app.get('/api/admin/promos', authMiddleware, adminOnly, async (_req, res) => {
    const r = await pool.query('SELECT * FROM promos ORDER BY created_at DESC');
    res.json({
        promos: r.rows.map(p => ({
            code: p.code,
            rewardCoins: Number(p.reward_coins),
            maxUses: Number(p.max_uses),
            usedCount: Array.isArray(p.used_by) ? p.used_by.length : 0
        }))
    });
});

app.post('/api/admin/promos', authMiddleware, adminOnly, async (req, res) => {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const rewardCoins = Math.max(1, Math.floor(Number(req.body?.rewardCoins) || 10));
    const maxUses = Math.max(1, Math.floor(Number(req.body?.maxUses) || 50));
    if (!code) return res.status(400).json({ error: 'Укажите код' });
    await pool.query(`
        INSERT INTO promos (code, reward_coins, max_uses, used_by, created_at)
        VALUES ($1, $2, $3, '[]'::jsonb, $4)
        ON CONFLICT (code) DO UPDATE SET reward_coins = EXCLUDED.reward_coins, max_uses = EXCLUDED.max_uses
    `, [code, rewardCoins, maxUses, Date.now()]);
    res.json({ ok: true });
});

app.delete('/api/admin/promos/:code', authMiddleware, adminOnly, async (req, res) => {
    await pool.query('DELETE FROM promos WHERE code = $1', [String(req.params.code || '').toUpperCase()]);
    res.json({ ok: true });
});

app.get('/api/admin/deposits', authMiddleware, adminOnly, async (_req, res) => {
    const r = await pool.query('SELECT * FROM deposits ORDER BY created_at DESC LIMIT 40');
    res.json({
        deposits: r.rows.map(d => ({
            id: d.id,
            tgId: Number(d.tg_id),
            username: d.username,
            robloxNick: d.roblox_nick,
            items: Array.isArray(d.items) ? d.items : [],
            totalCoins: Number(d.total_coins),
            status: d.status,
            operatorTargetNick: d.operator_target_nick || ''
        }))
    });
});

app.post('/api/admin/deposits/:id/assign', authMiddleware, adminOnly, async (req, res) => {
    const nick = String(req.body?.operatorTargetNick || '').trim();
    const exp = Date.now() + TRADE_WINDOW_MS;
    const r = await pool.query(
        `UPDATE deposits SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3 RETURNING *`,
        [nick, exp, req.params.id]
    );
    if (r.rowCount > 0) {
        const d = r.rows[0];
        await sendTelegramMessage(d.tg_id, `✅ По вашей заявке <b>${d.id}</b> назначен аккаунт Roblox: <code>${nick}</code>.\nПередайте предметы в течение 5 минут!`);
    }
    res.json({ ok: true });
});

app.post('/api/admin/deposits/:id/complete', authMiddleware, adminOnly, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const dRes = await client.query('SELECT * FROM deposits WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (dRes.rowCount === 0 || dRes.rows[0].status === 'completed') {
            await client.query('ROLLBACK');
            return res.json({ ok: true });
        }
        const d = dRes.rows[0];
        await client.query(`UPDATE deposits SET status = 'completed' WHERE id = $1`, [d.id]);
        await client.query(
            `UPDATE users SET coins = coins + $1, total_deposited = total_deposited + $1, updated_at = $2 WHERE tg_id = $3`,
            [Number(d.total_coins), Date.now(), d.tg_id]
        );
        await client.query('COMMIT');
        await sendTelegramMessage(d.tg_id, `💎 Пополнение <b>${d.id}</b> подтверждено! Начислено <b>${d.total_coins}</b> монет.`);
        res.json({ ok: true });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: 'Ошибка подтверждения депозита' });
    } finally {
        client.release();
    }
});

app.get('/api/admin/withdrawals', authMiddleware, adminOnly, async (_req, res) => {
    const [sRes, wRes] = await Promise.all([
        pool.query('SELECT withdrawals_enabled FROM app_settings WHERE id = 1'),
        pool.query(`SELECT * FROM withdrawals WHERE status IN ('queued', 'waiting_trade') ORDER BY created_at ASC`)
    ]);
    res.json({
        withdrawalsEnabled: sRes.rows[0]?.withdrawals_enabled !== false,
        queue: wRes.rows.map((w, idx) => ({
            position: idx + 1,
            id: w.id,
            tgId: Number(w.tg_id),
            username: w.username,
            robloxNick: w.roblox_nick,
            brainrotName: w.brainrot_name,
            brainrotPrice: Number(w.brainrot_price),
            status: w.status,
            operatorTargetNick: w.operator_target_nick || ''
        }))
    });
});

app.post('/api/admin/withdrawals/toggle', authMiddleware, adminOnly, async (req, res) => {
    const enabled = Boolean(req.body?.enabled);
    await pool.query('UPDATE app_settings SET withdrawals_enabled = $1, updated_at = $2 WHERE id = 1', [enabled, Date.now()]);
    res.json({ ok: true, withdrawalsEnabled: enabled });
});

app.post('/api/admin/withdrawals/:id/assign', authMiddleware, adminOnly, async (req, res) => {
    const nick = String(req.body?.operatorTargetNick || '').trim();
    const exp = Date.now() + TRADE_WINDOW_MS;
    const r = await pool.query(
        `UPDATE withdrawals SET operator_target_nick = $1, status = 'waiting_trade', trade_expires_at = $2 WHERE id = $3 RETURNING *`,
        [nick, exp, req.params.id]
    );
    if (r.rowCount > 0) {
        const w = r.rows[0];
        await sendTelegramMessage(w.tg_id, `🎁 По вашей заявке на вывод <b>${w.id}</b> назначен ник Roblox: <code>${nick}</code>.\nКиньте заявку в друзья и примите трейд в течение 5 минут!`);
    }
    res.json({ ok: true });
});

app.post('/api/admin/withdrawals/:id/complete', authMiddleware, adminOnly, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const wRes = await client.query('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (wRes.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.json({ ok: true });
        }
        const w = wRes.rows[0];
        await client.query(`UPDATE withdrawals SET status = 'completed' WHERE id = $1`, [w.id]);

        const uRes = await client.query('SELECT inventory FROM users WHERE tg_id = $1 FOR UPDATE', [w.tg_id]);
        if (uRes.rowCount > 0) {
            const inv = Array.isArray(uRes.rows[0].inventory) ? uRes.rows[0].inventory : [];
            const removeSet = new Set();
            if (w.uid) removeSet.add(w.uid);
            if (Array.isArray(w.items)) w.items.forEach(s => s.uid && removeSet.add(s.uid));
            const nextInv = inv.filter(it => !removeSet.has(it.uid));
            await client.query('UPDATE users SET inventory = $1::jsonb, updated_at = $2 WHERE tg_id = $3', [JSON.stringify(nextInv), Date.now(), w.tg_id]);
        }
        await client.query('COMMIT');
        await sendTelegramMessage(w.tg_id, `✅ Вывод <b>${w.id}</b> (${w.brainrot_name}) успешно завершён!`);
        res.json({ ok: true });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        res.status(500).json({ error: 'Ошибка завершения вывода' });
    } finally {
        client.release();
    }
});

app.post('/api/admin/withdrawals/:id/cancel', authMiddleware, adminOnly, async (req, res) => {
    const r = await pool.query(`UPDATE withdrawals SET status = 'cancelled' WHERE id = $1 RETURNING *`, [req.params.id]);
    if (r.rowCount > 0) {
        await sendTelegramMessage(r.rows[0].tg_id, `❌ Заявка на вывод <b>${r.rows[0].id}</b> отменена оператором. Предметы возвращены в ваш инвентарь.`);
    }
    res.json({ ok: true });
});

/* ================= TELEGRAM BOT WEBHOOK ================= */
app.post('/telegram/webhook', async (req, res) => {
    if (WEBHOOK_SECRET) {
        const hdr = String(req.headers['x-telegram-bot-api-secret-token'] || '');
        if (hdr !== WEBHOOK_SECRET) return res.status(403).end();
    }
    res.sendStatus(200);

    const msg = req.body?.message;
    if (!msg || !msg.chat?.id) return;
    const text = String(msg.text || '').trim();

    if (text.startsWith('/start')) {
        await ensureUser(msg.from);
        await sendTelegramMessage(
            msg.chat.id,
            `❄️ <b>Добро пожаловать в BrainAero!</b>\n\nОткрывай кейсы, прокачивай брейнротов до <b>75%</b> шанса и выводи редких персонажей прямо в Roblox.`,
            {
                inline_keyboard: [[{ text: '🚀 Играть в BrainAero', web_app: { url: WEBAPP_URL } }]]
            }
        );
    }
});

/* ================= РАЗДАЧА ФРОНТЕНДА ================= */
app.get('/health', (_req, res) => res.status(200).json({ ok: true }));

app.get('/', (_req, res) => {
    const indexPath = path.join(__dirname, 'index.html');
    if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-store');
        return res.sendFile(indexPath);
    }
    res.status(404).send('index.html не найден');
});

/* ================= ЗАПУСК СЕРВЕРА ================= */
initDatabase()
    .then(() => {
        app.listen(PORT, '0.0.0.0', async () => {
            console.log(`[BrainAero] Server listening on port ${PORT}`);
            if (BOT_TOKEN && WEBAPP_URL.startsWith('https://')) {
                try {
                    const whRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            url: `${WEBAPP_URL}/telegram/webhook`,
                            ...(WEBHOOK_SECRET ? { secret_token: WEBHOOK_SECRET } : {})
                        })
                    });
                    const whJson = await whRes.json();
                    console.log('[BrainAero] Telegram webhook:', whJson.ok ? 'OK' : whJson.description);
                } catch (e) {
                    console.error('[BrainAero] Webhook setup error:', e.message);
                }
            }
        });
    })
    .catch(err => {
        console.error('[FATAL DB INIT]', err);
        process.exit(1);
    });
