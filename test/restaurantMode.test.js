const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const calls = [];
stub('src/models', { sequelize: {}, Restaurant: {}, Item: {}, ItemCategory: {}, AddonCategory: {}, Addon: {}, RestaurantCategory: {} });
stub('src/helpers/cache', { roundCoord: (v) => v, async get() { return null; }, async set() {} });
const rq = require('../src/helpers/restaurantQueries');
const real = { ...rq };
rq.getRestaurantsForLocation = async (o) => { calls.push(o.deliveryTypes); return []; };
stub('src/helpers/businessTypes', {
  DEFAULT_BUSINESS_TYPE_LABEL: 'Tienda',
  async listActiveBusinessTypes() { return []; },
  filterStoresByBusinessType: (l) => l,
});
const ctrl = require('../src/controllers/restaurantController');

const res = () => ({ json() {}, status() { return this; } });

test('tienda delivery solo sale en delivery', () => {
  const r = { delivery_type: 1 };
  assert.equal(real.matchesMode(r, 'delivery'), true);
  assert.equal(real.matchesMode(r, 'pickup'), false);
});

test('tienda self pickup solo sale en recoger', () => {
  const r = { delivery_type: 2 };
  assert.equal(real.matchesMode(r, 'delivery'), false);
  assert.equal(real.matchesMode(r, 'pickup'), true);
});

test('tienda ambos sale en delivery y recoger; sin modo no filtra', () => {
  const r = { delivery_type: 3 };
  assert.equal(real.matchesMode(r, 'delivery'), true);
  assert.equal(real.matchesMode(r, 'pickup'), true);
  assert.equal(real.matchesMode({ delivery_type: 2 }, undefined), true);
});

test('los tabs consultan tipos [1,3] y [2,3]', async () => {
  await ctrl.getDeliveryRestaurants({ body: {} }, res());
  await ctrl.getSelfPickupRestaurants({ body: {} }, res());
  assert.deepEqual(calls, [[1, 3], [2, 3]]);
});
