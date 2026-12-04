const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const state = { queries: [], invalidated: [] };

const sequelize = {
  async query(sql, opts = {}) {
    state.queries.push({ sql, replacements: opts.replacements });
    return [[], 0];
  },
};

stub('src/models', { sequelize });
stub('src/helpers/cache', {
  async invalidate(prefix) { state.invalidated.push(prefix); },
  async get() { return null; },
  async set() {},
  async del() {},
});

const admin = require('../src/admin/controllers/adminController');

function fakeReqRes(body = {}, params = {}) {
  const req = { body, params, file: null, session: { user: { id: 1 } }, flash() { return []; } };
  const res = { redirect(url) { this.redirected = url; return this; } };
  return { req, res };
}

function lastUpdate() {
  return state.queries.filter((q) => /^UPDATE restaurants SET name=/.test(q.sql)).pop();
}

test('updateStore no habilita la tienda ni toca is_accepted ni is_sms_notifiable', async () => {
  state.queries = [];
  const { req, res } = fakeReqRes({ id: '5', name: 'Tienda', is_notifiable: 'true' });
  await admin.updateStore(req, res);
  const q = lastUpdate();
  assert.ok(q, 'debía ejecutar el UPDATE');
  assert.ok(!/is_accepted/.test(q.sql));
  assert.ok(!/is_sms_notifiable/.test(q.sql));
  const placeholders = (q.sql.match(/\?/g) || []).length;
  assert.strictEqual(q.replacements.length, placeholders);
  assert.strictEqual(q.replacements[q.replacements.length - 1], '5');
});

test('updateStore convierte vacío a null en latitude, longitude y delivery_radius', async () => {
  state.queries = [];
  const { req, res } = fakeReqRes({ id: '5', name: 'Tienda', latitude: '', longitude: '', delivery_radius: '' });
  await admin.updateStore(req, res);
  const r = lastUpdate().replacements;
  assert.strictEqual(r[3], null);
  assert.strictEqual(r[4], null);
  assert.strictEqual(r[15], null);
});

test('updateStore conserva coordenadas válidas', async () => {
  state.queries = [];
  const { req, res } = fakeReqRes({ id: '5', name: 'Tienda', latitude: '-12.05', longitude: '-77.04', delivery_radius: '3.5' });
  await admin.updateStore(req, res);
  const r = lastUpdate().replacements;
  assert.deepStrictEqual([r[3], r[4], r[15]], ['-12.05', '-77.04', '3.5']);
});

test('createStore convierte coordenadas vacías a null', async () => {
  state.queries = [];
  const { req, res } = fakeReqRes({ name: 'Nueva', latitude: '', longitude: '' });
  await admin.createStore(req, res);
  const q = state.queries.find((x) => /^INSERT INTO restaurants/.test(x.sql));
  assert.ok(q);
  assert.strictEqual(q.replacements[4], null);
  assert.strictEqual(q.replacements[5], null);
});

test('updateStore, createStore y disableStore invalidan la caché de listas', async () => {
  state.invalidated = [];
  await admin.updateStore(...Object.values(fakeReqRes({ id: '5', name: 'T' })));
  await admin.createStore(...Object.values(fakeReqRes({ name: 'N' })));
  await admin.disableStore(...Object.values(fakeReqRes({}, { id: '5' })));
  assert.deepStrictEqual(state.invalidated, ['restaurants:', 'restaurants:', 'restaurants:']);
});
