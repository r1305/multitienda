const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const state = { sql: [], insertId: 77, ownedAddonCats: [100], ownedItemCats: [3], ownItem: true, order: null, affected: 1, events: [] };

const fakeTx = () => ({ finished: false, LOCK: { UPDATE: 'UPDATE' }, async commit() { this.finished = 'commit'; }, async rollback() { this.finished = 'rollback'; } });

const sequelize = {
  async transaction(fn) {
    const t = fakeTx();
    if (!fn) return t;
    try { const r = await fn(t); t.finished = 'commit'; return r; } catch (e) { t.finished = 'rollback'; throw e; }
  },
  async query(sql, opts = {}) {
    state.sql.push({ sql, opts });
    if (/FROM restaurants r JOIN restaurant_user/.test(sql)) return [[{ id: 5, name: 'Mi tienda' }]];
    if (/^INSERT INTO items/.test(sql)) return [state.insertId, 1];
    if (/FROM item_categories WHERE id/.test(sql)) return [state.ownedItemCats.includes(opts.replacements[0]) ? [{ id: opts.replacements[0] }] : []];
    if (/FROM addon_categories WHERE id IN/.test(sql)) {
      return [opts.replacements[0].filter((id) => state.ownedAddonCats.includes(id)).map((id) => ({ id }))];
    }
    if (/FROM items WHERE id = \? AND restaurant_id/.test(sql)) return [state.ownItem ? [{ id: opts.replacements[0] }] : []];
    if (/^UPDATE orders/.test(sql)) return [undefined, state.affected];
    if (/is_scheduled = 1/.test(sql)) return [];
    return [[], 0];
  },
};

stub('src/models', {
  sequelize,
  User: {}, Orderitem: {}, OrderItemAddon: {}, Item: {}, ItemCategory: {}, Restaurant: {}, Rating: {},
  Order: { async findOne() { return state.order; }, async findAll(q) { state.findAll = q; return state.orders || []; } },
  Wallet: { async findOne() { return null; }, async create() { return { id: 1, async increment() {} }; } },
  Transaction: { async create() {} },
});
stub('src/middleware/auth', { generateToken() { return 't'; } });
stub('src/helpers/notifications', {
  async notifyDeliveryNewOrder(o) { state.events.push(['delivery', o.id]); },
  async notifyCustomerOrderEvent(o, e) { state.events.push(['customer', e, o.id]); },
  async notifyDeliveryOrderReady(o) { state.events.push(['delivery_ready', o.id]); },
});

const controller = require('../src/controllers/storeOwnerController');

function fakeRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}
const user = { id: 9 };
const links = () => state.sql.filter((s) => /^INSERT IGNORE INTO addon_category_item/.test(s.sql)).map((s) => s.opts.replacements);

test('createItem vincula los complementos al id del ítem recién creado', async () => {
  state.sql = []; state.insertId = 77; state.ownedItemCats = [3]; state.ownedAddonCats = [100, 101];
  const res = fakeRes();
  await controller.createItem({ user, body: { name: 'Pizza', price: 20, item_category_id: 3, addon_category_ids: JSON.stringify([100, 101, 100]) } }, res);
  assert.strictEqual(res.body.success, true);
  assert.deepStrictEqual(links(), [[100, 77], [101, 77]]);
});

test('createItem rechaza una categoría de complementos de otra tienda sin insertar nada', async () => {
  state.sql = []; state.ownedAddonCats = [100];
  const res = fakeRes();
  await controller.createItem({ user, body: { name: 'Pizza', price: 20, addon_category_ids: [100, 999] } }, res);
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(state.sql.filter((s) => /^INSERT/.test(s.sql)).length, 0);
});

test('createItem rechaza una categoría de ítem de otra tienda', async () => {
  state.sql = []; state.ownedItemCats = [3];
  const res = fakeRes();
  await controller.createItem({ user, body: { name: 'Pizza', price: 20, item_category_id: 44 } }, res);
  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(state.sql.filter((s) => /^INSERT/.test(s.sql)).length, 0);
});

test('updateItem de un ítem ajeno responde 404 y no borra vínculos', async () => {
  state.sql = []; state.ownItem = false;
  const res = fakeRes();
  await controller.updateItem({ user, body: { item_id: 500, name: 'x', price: 1, addon_category_ids: [100] } }, res);
  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(state.sql.filter((s) => /DELETE FROM addon_category_item/.test(s.sql)).length, 0);
});

test('updateItem propio reemplaza vínculos acotados a la tienda', async () => {
  state.sql = []; state.ownItem = true; state.ownedAddonCats = [100]; state.ownedItemCats = [3];
  const res = fakeRes();
  await controller.updateItem({ user, body: { item_id: 12, name: 'x', price: 1, item_category_id: 3, addon_category_ids: [100] } }, res);
  assert.strictEqual(res.body.success, true);
  const del = state.sql.find((s) => /DELETE FROM addon_category_item/.test(s.sql));
  assert.match(del.sql, /restaurant_id = \?/);
  assert.deepStrictEqual(links(), [[100, 12]]);
});

test('acceptOrder: transición 1->2 acotada a la tienda y notifica a cliente y repartidores', async () => {
  state.sql = []; state.events = []; state.affected = 1;
  state.order = { id: 30, user_id: 2, unique_order_id: 'OD-30', delivery_type: 1 };
  const res = fakeRes();
  await controller.acceptOrder({ user, body: { order_id: 30 } }, res);
  assert.strictEqual(res.body.success, true);
  const upd = state.sql.find((s) => /^UPDATE orders/.test(s.sql));
  assert.deepStrictEqual(upd.opts.replacements, [2, 30, [1], 5]);
  assert.deepStrictEqual(state.events, [['customer', 'accepted', 30], ['delivery', 30]]);
});

test('acceptOrder sobre un pedido que ya no está pendiente responde 409', async () => {
  state.sql = []; state.events = []; state.affected = 0;
  state.order = { id: 31, user_id: 2, unique_order_id: 'OD-31', delivery_type: 1 };
  const res = fakeRes();
  await controller.acceptOrder({ user, body: { order_id: 31 } }, res);
  assert.strictEqual(res.statusCode, 409);
  assert.deepStrictEqual(state.events, []);
});

test('markSelfpickupOrderReady exige delivery_type=2', async () => {
  state.sql = []; state.affected = 1;
  state.order = { id: 32, delivery_type: 1 };
  const res = fakeRes();
  await controller.markSelfpickupOrderReady({ user, body: { order_id: 32 } }, res);
  assert.strictEqual(res.statusCode, 409);
  assert.strictEqual(state.sql.filter((s) => /^UPDATE orders/.test(s.sql)).length, 0);
  state.order = { id: 33, delivery_type: 2 };
  const ok = fakeRes();
  await controller.markSelfpickupOrderReady({ user, body: { order_id: 33 } }, ok);
  assert.strictEqual(ok.body.success, true);
});

test('markDeliveryOrderReady: 2/12 -> 13 persistente, avisa a cliente y repartidor y solo en domicilio', async () => {
  state.sql = []; state.events = []; state.affected = 1;
  const call = async (order) => {
    state.order = order;
    const res = fakeRes();
    await controller.markDeliveryOrderReady({ user, body: { order_id: order.id } }, res);
    return res;
  };
  assert.strictEqual((await call({ id: 40, user_id: 2, delivery_type: 2, orderstatus_id: 2 })).statusCode, 409);
  assert.strictEqual(state.sql.filter((s) => /^UPDATE orders/.test(s.sql)).length, 0);
  assert.deepStrictEqual(state.events, []);
  const ok = await call({ id: 41, user_id: 2, delivery_type: 1, orderstatus_id: 12, unique_order_id: 'OD-41' });
  assert.strictEqual(ok.body.success, true);
  const upd = state.sql.find((s) => /^UPDATE orders/.test(s.sql));
  assert.deepStrictEqual(upd.opts.replacements, [13, 41, [2, 12], 5, 1]);
  assert.match(upd.sql, /ready_at = NOW\(\).*ready_at IS NULL/);
  assert.deepStrictEqual(state.events, [['customer', 'ready', 41], ['delivery_ready', 41]]);
});

test('markDeliveryOrderReady con repartidor asignado (3): solo guarda ready_at sin cambiar el estado; segunda vez (ready_at puesto) responde 409', async () => {
  state.sql = []; state.events = []; state.affected = 1;
  state.order = { id: 45, user_id: 2, delivery_type: 1, orderstatus_id: 3, ready_at: null, unique_order_id: 'OD-45' };
  const first = fakeRes();
  await controller.markDeliveryOrderReady({ user, body: { order_id: 45 } }, first);
  assert.strictEqual(first.body.success, true);
  const mark = state.sql.find((s) => /^UPDATE orders/.test(s.sql));
  assert.ok(!/orderstatus_id = \?/.test(mark.sql.split('WHERE')[0]), 'no cambia el estado');
  assert.match(mark.sql, /SET ready_at = NOW\(\), updated_at = NOW\(\) WHERE id = \? AND restaurant_id = \? AND orderstatus_id = \? AND delivery_type = 1 AND ready_at IS NULL/);
  assert.deepStrictEqual(mark.opts.replacements, [45, 5, 3]);
  assert.deepStrictEqual(state.events, [['customer', 'ready', 45], ['delivery_ready', 45]]);
  state.sql = []; state.events = [];
  state.order = { id: 45, user_id: 2, delivery_type: 1, orderstatus_id: 3, ready_at: '2026-11-29 10:00:00' };
  const second = fakeRes();
  await controller.markDeliveryOrderReady({ user, body: { order_id: 45 } }, second);
  assert.strictEqual(second.statusCode, 409);
  assert.strictEqual(state.sql.filter((s) => /^UPDATE orders/.test(s.sql)).length, 0);
  assert.deepStrictEqual(state.events, []);
  state.affected = 0;
  state.order = { id: 45, user_id: 2, delivery_type: 1, orderstatus_id: 3, ready_at: null };
  const race = fakeRes();
  await controller.markDeliveryOrderReady({ user, body: { order_id: 45 } }, race);
  assert.strictEqual(race.statusCode, 409);
  assert.deepStrictEqual(state.events, []);
});

test('markDeliveryOrderReady dos veces o desde otro estado responde 409 y no avisa de nuevo', async () => {
  state.sql = []; state.events = []; state.affected = 0;
  for (const st of [13, 3, 4, 1]) {
    state.order = { id: 42, user_id: 2, delivery_type: 1, orderstatus_id: st };
    const res = fakeRes();
    await controller.markDeliveryOrderReady({ user, body: { order_id: 42 } }, res);
    assert.strictEqual(res.statusCode, 409, `estado ${st}`);
  }
  assert.deepStrictEqual(state.events, []);
});

test('autorecojo en 7: marcar listo otra vez responde 409', async () => {
  state.sql = []; state.events = []; state.affected = 0;
  state.order = { id: 43, user_id: 2, delivery_type: 2, orderstatus_id: 7 };
  const res = fakeRes();
  await controller.markSelfpickupOrderReady({ user, body: { order_id: 43 } }, res);
  assert.strictEqual(res.statusCode, 409);
  assert.deepStrictEqual(state.events, []);
});

test('la tienda no puede cancelar un pedido listo: 7 (autorecojo) y 13 (domicilio) responden 409 sin reembolso', async () => {
  for (const st of [7, 13]) {
    state.sql = []; state.events = []; state.affected = 1;
    state.order = { id: 44, user_id: 2, orderstatus_id: st, wallet_amount: '10.00', unique_order_id: 'OD-44' };
    const res = fakeRes();
    await controller.cancelOrder({ user, body: { order_id: 44 } }, res);
    assert.strictEqual(res.statusCode, 409, `estado ${st}`);
    assert.strictEqual(state.sql.filter((q) => /^UPDATE orders/.test(q.sql)).length, 0);
    assert.deepStrictEqual(state.events, []);
  }
});

test('cancelOrder de la tienda reembolsa y notifica al cliente', async () => {
  state.sql = []; state.events = []; state.affected = 1;
  state.order = { id: 34, user_id: 2, orderstatus_id: 2, wallet_amount: '10.00', unique_order_id: 'OD-34' };
  const res = fakeRes();
  await controller.cancelOrder({ user, body: { order_id: 34 } }, res);
  assert.deepStrictEqual(res.body, { success: true, refund: true });
  assert.deepStrictEqual(state.events, [['customer', 'cancelled', 34]]);
});

test('cancelOrder sobre un pedido entregado responde 409', async () => {
  state.sql = []; state.events = [];
  state.order = { id: 35, user_id: 2, orderstatus_id: 5, wallet_amount: '10.00', unique_order_id: 'OD-35' };
  const res = fakeRes();
  await controller.cancelOrder({ user, body: { order_id: 35 } }, res);
  assert.strictEqual(res.statusCode, 409);
  assert.deepStrictEqual(state.events, []);
});

test('autorecojo: 7 -> 14 (recogido) acotado a la tienda y a delivery_type=2, avisa al cliente; domicilio responde 409', async () => {
  state.sql = []; state.events = []; state.affected = 1;
  state.order = { id: 50, user_id: 2, unique_order_id: 'OD-50', delivery_type: 2 };
  const ok = fakeRes();
  await controller.markSelfpickupOrderPickedUp({ user, body: { order_id: 50 } }, ok);
  assert.strictEqual(ok.body.success, true);
  const upd = state.sql.find((s) => /^UPDATE orders/.test(s.sql));
  assert.deepStrictEqual(upd.opts.replacements, [14, 50, [7], 5, 2]);
  assert.deepStrictEqual(state.events, [['customer', 'picked_up', 50]]);

  state.sql = []; state.events = [];
  state.order = { id: 51, user_id: 2, delivery_type: 1 };
  const bad = fakeRes();
  await controller.markSelfpickupOrderPickedUp({ user, body: { order_id: 51 } }, bad);
  assert.strictEqual(bad.statusCode, 409);
  assert.strictEqual(state.sql.filter((s) => /^UPDATE orders/.test(s.sql)).length, 0);
  assert.deepStrictEqual(state.events, []);
});

test('autorecojo: recogido solo desde 7 (409 si ya cambió) y entregado solo desde 14', async () => {
  state.sql = []; state.events = []; state.affected = 0;
  state.order = { id: 52, user_id: 2, delivery_type: 2, orderstatus_id: 14 };
  const res = fakeRes();
  await controller.markSelfpickupOrderPickedUp({ user, body: { order_id: 52 } }, res);
  assert.strictEqual(res.statusCode, 409);
  state.order = { id: 53, user_id: 2, delivery_type: 2, orderstatus_id: 7 };
  const done = fakeRes();
  await controller.markSelfpickupOrderCompleted({ user, body: { order_id: 53 } }, done);
  assert.strictEqual(done.statusCode, 409);
  assert.deepStrictEqual(state.events, []);
});

test('getOrders de la tienda devuelve order_comment (no se excluye de los atributos)', async () => {
  state.sql = []; state.orders = [{ id: 1, unique_order_id: 'OD-1', order_comment: 'Sin cebolla' }];
  const res = fakeRes();
  await controller.getOrders({ user, body: {} }, res);
  assert.strictEqual(res.body[0].order_comment, 'Sin cebolla');
  assert.ok(!(state.findAll.attributes.exclude || []).includes('order_comment'));
  state.orders = null;
});
