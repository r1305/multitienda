const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const state = { queries: [], stats: { average: null, reviews_count: 0, orders_delivered: 0 }, reviews: [], runningStatus: 4 };

const sequelize = {
  QueryTypes: { SELECT: 'SELECT' },
  async query(sql, opts = {}) {
    state.queries.push({ sql, replacements: opts.replacements });
    if (/\(SELECT AVG\(rating_delivery\)/.test(sql)) return [state.stats];
    return state.reviews;
  },
};

const gpsUser = { id: 14, phone: '999', latitude: '-12.1', longitude: '-77.0', cash_limit: '300' };
const models = {
  sequelize,
  User: { async findByPk() { return gpsUser; } },
  Order: { async findOne() { return { orderstatus_id: state.runningStatus, id: 1, toJSON() { return { id: 1, orderstatus_id: state.runningStatus }; } }; } },
  AcceptDelivery: { async findOne() { return { user_id: 14 }; } },
  Address: {},
  Wallet: { async findOne() { return null; } },
};
stub('src/models', new Proxy(models, { get: (t, k) => (k in t ? t[k] : {}) }));
stub('src/helpers/orderEta', { async attachEta() {} });

const { getDeliveryStats, listDeliveryReviews } = require('../src/helpers/deliveryReviews');
const userController = require('../src/controllers/userController');
const misc = require('../src/controllers/miscControllers');

function fakeRes() {
  return { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
}

test('promedio: NULL no cuenta, sin valoraciones es 0.0 y 1 decimal', async () => {
  state.stats = { average: null, reviews_count: '0', orders_delivered: '0' };
  assert.deepStrictEqual(await getDeliveryStats(14), { average: '0.0', reviews_count: 0, orders_delivered: 0 });
  assert.match(state.queries.at(-1).sql, /AVG\(rating_delivery\) FROM ratings WHERE delivery_id = \? AND rating_delivery IS NOT NULL/);
  state.stats = { average: '4.5000', reviews_count: '2', orders_delivered: '3' };
  assert.deepStrictEqual(await getDeliveryStats(14), { average: '4.5', reviews_count: 2, orders_delivered: 3 });
  assert.deepStrictEqual(state.queries.at(-1).replacements, [14, 14, 14]);
});

test('pedidos entregados cuentan distintos y solo en estado 5', async () => {
  await getDeliveryStats(14);
  const { sql } = state.queries.at(-1);
  assert.match(sql, /COUNT\(DISTINCT o\.id\)/);
  assert.match(sql, /ad\.user_id = \? AND o\.orderstatus_id = 5/);
});

test('listado admin filtra por repartidor y valoracion no nula, sin datos de contacto', async () => {
  state.reviews = [{ id: 3, order_id: 9, rating: '5.0', comment: null, created_at: '2026-01-02', customer_name: null, unique_order_id: 'A9' }];
  const rows = await listDeliveryReviews(14, 50);
  const q = state.queries.at(-1);
  assert.match(q.sql, /r\.delivery_id = \? AND r\.rating_delivery IS NOT NULL/);
  assert.doesNotMatch(q.sql, /email|phone/);
  assert.deepStrictEqual(q.replacements, [14, 50]);
  assert.deepStrictEqual(rows[0], { id: 3, order_id: 9, unique_order_id: 'A9', rating: 5, comment: '', created_at: '2026-01-02', customer_name: 'Cliente' });
});

test('delivery_details del cliente solo trae promedio, pedidos entregados y telefono (sin GPS ni limites)', async () => {
  state.stats = { average: '4.2', reviews_count: '5', orders_delivered: '12' };
  const res = fakeRes();
  await userController.updateUserInfo({ user: { id: 1, default_address_id: 0 }, body: {} }, res);
  assert.deepStrictEqual(res.body.delivery_details, { phone: '999', rating: '4.2', orders_delivered: 12 });
  const flat = JSON.stringify(res.body.delivery_details);
  assert.doesNotMatch(flat, /latitude|longitude|cash_limit|max_accept|commission|vehicle/);
});

test('delivery_details es null si el pedido no esta asignado o en camino', async () => {
  state.runningStatus = 1;
  const res = fakeRes();
  await userController.updateUserInfo({ user: { id: 1, default_address_id: 0 }, body: {} }, res);
  assert.strictEqual(res.body.delivery_details, null);
  state.runningStatus = 4;
});

test('endpoint del repartidor devuelve solo promedio y numero de valoraciones del usuario autenticado', async () => {
  state.stats = { average: '3.75', reviews_count: '4', orders_delivered: '9' };
  const res = fakeRes();
  await misc.getDeliveryRating({ user: { id: 22 } }, res);
  assert.deepStrictEqual(res.body, { success: true, average: '3.8', reviews_count: 4 });
  assert.deepStrictEqual(state.queries.at(-1).replacements, [22, 22, 22]);
});

test('agregado general (dashboard): sin repartidor usa todas las valoraciones no nulas', async () => {
  state.stats = { average: '4.0', reviews_count: '7', orders_delivered: '1' };
  const r = await getDeliveryStats();
  assert.strictEqual(r.average, '4.0');
  assert.strictEqual(r.reviews_count, 7);
  const q = state.queries.at(-1);
  assert.match(q.sql, /FROM ratings WHERE delivery_id IS NOT NULL AND rating_delivery IS NOT NULL/);
  assert.deepStrictEqual(q.replacements, []);
});

test('dashboard admin muestra solo el agregado de valoraciones de repartidores', async () => {
  const fs = require('fs');
  const ejs = require('ejs');
  const dir = path.join(__dirname, '..', 'views', 'admin');
  const esc = require('../src/helpers/escapeHtml');
  const base = { esc, settings: {}, currency: 'S/', csrfToken: 'x', appBase: '', user: { name: 'Admin' }, stats: {}, recentOrders: [], topStores: [], activeDelivery: [], formatOrderElapsed: () => '-' };
  const withData = await ejs.renderFile(path.join(dir, 'dashboard.ejs'), { ...base, deliveryRating: { average: '4.3', reviews_count: 12 } });
  assert.ok(withData.includes('Valoración repartidores (12)') && withData.includes('>4.3<'));
  const empty = await ejs.renderFile(path.join(dir, 'dashboard.ejs'), { ...base, deliveryRating: { average: '0.0', reviews_count: 0 } });
  assert.ok(empty.includes('Sin valoraciones'));
});

test('mapa de valoraciones por repartidor: una consulta agrupada, NULL excluido, 1 decimal', async () => {
  const { getDeliveryRatingsMap } = require('../src/helpers/deliveryReviews');
  state.reviews = [{ delivery_id: 5, average: '4.5000', reviews_count: '2' }, { delivery_id: 8, average: '3', reviews_count: '1' }];
  const before = state.queries.length;
  const map = await getDeliveryRatingsMap();
  assert.strictEqual(state.queries.length, before + 1);
  assert.match(state.queries.at(-1).sql, /rating_delivery IS NOT NULL GROUP BY delivery_id/);
  assert.deepStrictEqual(map, { 5: { average: '4.5', reviews_count: 2 }, 8: { average: '3.0', reviews_count: 1 } });
  state.reviews = [];
  assert.deepStrictEqual(await getDeliveryRatingsMap(), {});
});

test('lista admin de repartidores muestra valoracion o "Sin valoraciones"', async () => {
  const ejs = require('ejs');
  const esc = require('../src/helpers/escapeHtml');
  const file = path.join(__dirname, '..', 'views', 'admin', 'deliveryGuys.ejs');
  const guys = [{ id: 5, name: 'Ana <b>', is_active: 1 }, { id: 6, name: 'Luis', is_active: 1 }];
  const html = await ejs.renderFile(file, { esc, settings: {}, currency: 'S/', csrfToken: 'x', appBase: '', user: { name: 'A' }, deliveryGuys: guys, deliveryRatings: { 5: { average: '4.5', reviews_count: 2 } }, mapCenter: { lat: 1, lng: 2 } });
  assert.ok(html.includes('<th>Valoración</th>'));
  assert.ok(html.includes('4.5 (2)') && html.includes('/admin/delivery-guy/account/5'));
  assert.ok(html.includes('Sin valoraciones'));
  assert.ok(!html.includes('Ana <b>'));
});
