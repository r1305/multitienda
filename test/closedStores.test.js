const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const base = { is_accepted: 1, delivery_type: 1, latitude: null, longitude: null, schedule_data: null, manual_status: null, manual_status_at: null };
const rows = [
  { ...base, id: 1, name: 'abierta', is_active: 1 },
  { ...base, id: 2, name: 'cerrada', is_active: 0 },
];
const stored = {};
const sequelize = {
  async query(sql) { return [sql.includes('FROM ratings') ? [] : rows.filter((r) => sql.includes('r.is_active') && r.is_active === (sequelize.want ? 1 : 0))]; },
};
stub('src/models', { sequelize, Restaurant: { async findByPk(id) { return id === 2 ? rows[1] : id === 1 ? rows[0] : null; } }, Item: {}, ItemCategory: {}, AddonCategory: {}, Addon: {}, RestaurantCategory: {} });
stub('src/helpers/cache', { roundCoord: (v) => v, async get(k) { return stored[k] || null; }, async set(k, v) { stored[k] = v; } });
const rq = require('../src/helpers/restaurantQueries');
const ctrl = require('../src/controllers/restaurantController');

test('listado excluye tiendas cerradas, con y sin cache, y no expone _st', async () => {
  let call = 0;
  sequelize.query = async (sql, opts) => {
    if (sql.includes('FROM ratings')) return [[]];
    return [rows.filter((r) => r.is_active === opts.replacements[0])];
  };
  for (const _ of [0, 1]) {
    call++;
    const list = await rq.getRestaurantsForLocation({ deliveryTypes: [1, 3], latitude: 1, longitude: 1, cachePrefix: 'restaurants:test' });
    assert.deepEqual(list.map((r) => r.id), [1], `llamada ${call}`);
    assert.equal('_st' in list[0], false);
  }
});

test('manual_status abierto fuera de horario o cerrado manual se respeta en el listado', () => {
  const all = [{ open: '00:00', close: '23:59' }];
  const schedule = JSON.stringify({ sunday: all, monday: all, tuesday: all, wednesday: all, thursday: all, friday: all, saturday: all });
  const closedManual = { ...base, is_active: 1, schedule_data: schedule, manual_status: 0, manual_status_at: new Date().toISOString() };
  assert.equal(rq.isOpenNow(closedManual), false);
  assert.equal(rq.isOpenNow({ ...closedManual, manual_status: null }), true);
});

test('get-store-status devuelve cerrada con mensaje y 404 si no existe', async () => {
  const out = {};
  const res = { status(c) { out.code = c; return this; }, json(b) { out.body = b; } };
  await ctrl.getStoreStatus({ params: { id: 2 } }, res);
  assert.equal(out.body.open, false);
  assert.match(out.body.message, /cerrada/);
  await ctrl.getStoreStatus({ params: { id: 1 } }, res);
  assert.equal(out.body.open, true);
  await ctrl.getStoreStatus({ params: { id: 99 } }, res);
  assert.equal(out.code, 404);
});

test('listado por ubicación: mayor valoración primero, empate por cantidad y distancia, sin valoraciones al final', async () => {
  const shop = (id, extra) => ({ ...base, id, name: 'T' + id, is_active: 1, latitude: '-12.0', longitude: '-77.0', ...extra });
  const shops = [shop(1), shop(2), shop(3), shop(4), shop(5, { latitude: '-12.05' }), shop(6)];
  const stats = [
    { restaurant_id: 2, avgRating: '4.5', ratingsCount: 3 },
    { restaurant_id: 3, avgRating: '4.8', ratingsCount: 1 },
    { restaurant_id: 4, avgRating: '4.5', ratingsCount: 10 },
    { restaurant_id: 5, avgRating: '4.5', ratingsCount: 3 },
  ];
  sequelize.query = async (sql, opts) => {
    if (sql.includes('FROM ratings')) return [stats];
    return [opts.replacements[0] === 1 ? shops : []];
  };
  const list = await rq.getRestaurantsForLocation({ deliveryTypes: [1, 3], latitude: -12.0, longitude: -77.0, cachePrefix: 'restaurants:rating' });
  assert.deepEqual(list.map((r) => r.id), [3, 4, 2, 5, 1, 6]);
  assert.equal(list[0].ratings_count, 1);
  assert.equal(list[4].ratings_count, 0);
});
