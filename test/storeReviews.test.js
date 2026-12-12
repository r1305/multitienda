const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const state = { queries: [] };
const sequelize = {
  QueryTypes: { SELECT: 'SELECT' },
  async query(sql, opts = {}) {
    state.queries.push({ sql, replacements: opts.replacements });
    return [
      { id: 2, rating: '5.0', comment: 'Genial', reply: null, created_at: '2026-01-02', customer_name: 'Ana' },
      { id: 1, rating: '4.0', comment: null, reply: null, created_at: '2026-01-01', customer_name: null },
    ];
  },
};
stub('src/models', { sequelize });

const { listStoreReviews, summarizeReviews } = require('../src/helpers/storeReviews');

test('total y promedio de valoraciones', () => {
  const r = summarizeReviews([{ rating: 5 }, { rating: 4 }]);
  assert.strictEqual(r.total, 2);
  assert.strictEqual(r.average, '4.5');
  assert.deepStrictEqual(summarizeReviews([]), { reviews: [], total: 0, average: '0' });
});

test('la lista se filtra por restaurant_id y no expone correo ni telefono', async () => {
  const r = await listStoreReviews(7);
  assert.match(state.queries[0].sql, /WHERE r\.restaurant_id = \?/);
  assert.deepStrictEqual(state.queries[0].replacements, [7]);
  assert.doesNotMatch(state.queries[0].sql, /email|phone/);
  assert.strictEqual(r.total, 2);
  assert.strictEqual(r.average, '4.5');
  assert.strictEqual(r.reviews[1].customer_name, 'Cliente');
});
