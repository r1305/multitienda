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

test('el cliente ve la respuesta de la tienda junto a su valoración; sin columna reply no falla', async () => {
  const { attachRatingReplies } = require('../src/helpers/storeReviews');
  const prev = sequelize.query;
  try {
    sequelize.query = async (sql, opts) => {
      state.queries.push({ sql, replacements: opts.replacements });
      return [{ order_id: 3, reply: 'Gracias' }];
    };
    const orders = [{ id: 3, rating: { rating_store: 5 } }, { id: 4, rating: null }, { id: 5, rating: { rating_store: 2 } }];
    await attachRatingReplies(orders);
    assert.deepStrictEqual(state.queries.at(-1).replacements, [[3, 5]]);
    assert.strictEqual(orders[0].rating.reply, 'Gracias');
    assert.strictEqual(orders[2].rating.reply, null);
    const before = state.queries.length;
    await attachRatingReplies([{ id: 9, rating: null }]);
    assert.strictEqual(state.queries.length, before);
    sequelize.query = async () => { throw new Error("Unknown column 'reply'"); };
    const old = [{ id: 6, rating: { rating_store: 4 } }];
    await attachRatingReplies(old);
    assert.strictEqual(old[0].rating.reply, null);
  } finally {
    sequelize.query = prev;
  }
});
