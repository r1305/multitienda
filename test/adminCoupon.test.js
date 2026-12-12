const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const calls = [];
const sequelize = { async query(sql, opts = {}) { calls.push({ sql, r: opts.replacements || [] }); return [[], 0]; } };
const file = require.resolve(path.join(__dirname, '..', 'src/models'));
require.cache[file] = { id: file, filename: file, loaded: true, exports: { sequelize } };

const admin = require('../src/admin/controllers/adminController');
const rules = require('../src/helpers/orderRules');

function run(fn, body) {
  const req = { body, params: {}, session: { user: { id: 1 } }, flash() {} };
  const res = { redirect() {} };
  return fn(req, res);
}

function rowFromInsert({ sql, r }) {
  const cols = /\(([^)]*)\) VALUES/.exec(sql)[1].split(',').map((c) => c.trim());
  const row = {};
  let i = 0;
  const vals = /VALUES \(([^)]*)\)/.exec(sql)[1].split(',').map((v) => v.trim());
  cols.forEach((c, k) => { row[c] = vals[k] === '?' ? r[i++] : vals[k]; });
  return row;
}

test('admin createCoupon guarda pedido minimo en min_sub_total y evaluateCoupon lo aplica', async () => {
  calls.length = 0;
  await run(admin.createCoupon, { code: 'abc', discount_type: 'FIXED', discount: '5', max_count: '10', max_count_per_user: '1', min_sub_total: '60', max_discount: '0' });
  assert.ok(!/min_subtotal|\bname\b|is_active/.test(calls[0].sql));
  const row = rowFromInsert(calls[0]);
  assert.strictEqual(row.min_sub_total, '60');
  assert.strictEqual(row.max_count, '10');
  assert.strictEqual(rules.evaluateCoupon(row, { subTotal: 50 }).ok, false);
  assert.strictEqual(rules.evaluateCoupon(row, { subTotal: 70 }).ok, true);
});

test('admin updateCoupon escribe min_sub_total y max_count', async () => {
  calls.length = 0;
  await run(admin.updateCoupon, { id: 3, code: 'abc', discount_type: 'FIXED', discount: '5', max_count: '4', max_count_per_user: '1', min_sub_total: '30', max_discount: '0' });
  assert.ok(/min_sub_total=\?/.test(calls[0].sql) && /max_count=\?/.test(calls[0].sql));
  assert.ok(!/min_subtotal|name=|is_active/.test(calls[0].sql));
  assert.ok(calls[0].r.includes('30') && calls[0].r.includes('4'));
});
