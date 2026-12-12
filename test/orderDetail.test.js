const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { parseLocation, buildStoreOrderExtras, STORE_ORDER_ATTRIBUTES } = require('../src/helpers/orderDetail');

function fakeSequelize({ addr = { house: 'Piso 2', tag: 'Casa' }, guy = { user_id: 40, name: 'Luis', phone: '999', avatar: null, vehicle_type: 'Moto', vehicle_number: 'ABC-123' } } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, opts) {
      calls.push({ sql, opts });
      if (/FROM users u/.test(sql)) return [[{ id: 7, name: 'Ana', email: 'a@x.pe', phone: '111', avatar: null, created_at: '2026-01-01', total_orders: '4', delivered_orders: '3' }]];
      if (/FROM addresses/.test(sql)) return [addr ? [addr] : []];
      if (/FROM accept_deliveries/.test(sql)) return [guy ? [guy] : []];
      return [[]];
    },
  };
}

const restaurant = { id: 5, latitude: '-12.05', longitude: '-77.04' };
const location = JSON.stringify({ lat: -12.1, lng: -77.0, address: 'Av. Lima 1', address_id: 9 });
const gps = async () => ({ delivery_lat: '-12.07', delivery_long: '-77.02', heading: 90, updated_at: 1000, live: true });

test('parseLocation tolera JSON invalido y coordenadas fuera de rango', () => {
  assert.strictEqual(parseLocation('no json'), null);
  assert.strictEqual(parseLocation(null), null);
  const l = parseLocation(JSON.stringify({ lat: 200, lng: -77 }));
  assert.strictEqual(l.lat, null);
  assert.strictEqual(l.lng, -77);
});

test('domicilio en camino: cliente, direccion, repartidor con GPS y ubicacion de tienda', async () => {
  const seq = fakeSequelize();
  const out = await buildStoreOrderExtras(seq, { id: 1, user_id: 7, delivery_type: 1, orderstatus_id: 4, location, address: 'Av. Lima 1' }, restaurant, gps);
  assert.strictEqual(out.customer.name, 'Ana');
  assert.strictEqual(out.customer.total_orders, 4);
  assert.strictEqual(out.customer.delivered_orders, 3);
  assert.deepStrictEqual(out.delivery_address, { address: 'Av. Lima 1', house: 'Piso 2', tag: 'Casa', lat: -12.1, lng: -77 });
  assert.strictEqual(out.delivery_guy.name, 'Luis');
  assert.strictEqual(out.delivery_guy.lat, -12.07);
  assert.strictEqual(out.delivery_guy.live, true);
  assert.deepStrictEqual(out.store_location, { lat: -12.05, lng: -77.04 });
  const addrCall = seq.calls.find((c) => /FROM addresses/.test(c.sql));
  assert.deepStrictEqual(addrCall.opts.replacements, [9, 7]);
});

test('recojo en tienda: sin direccion con coordenadas ni repartidor', async () => {
  const seq = fakeSequelize();
  const out = await buildStoreOrderExtras(seq, { id: 2, user_id: 7, delivery_type: 2, orderstatus_id: 7, location: '{}', address: 'NA' }, restaurant, gps);
  assert.strictEqual(out.delivery_address, null);
  assert.strictEqual(out.delivery_guy, null);
  assert.strictEqual(seq.calls.some((c) => /accept_deliveries|addresses/.test(c.sql)), false);
});

test('repartidor asignado pero pedido no en ruta: sin consulta de GPS', async () => {
  let asked = 0;
  const out = await buildStoreOrderExtras(fakeSequelize(), { id: 3, user_id: 7, delivery_type: 1, orderstatus_id: 5, location }, restaurant, async () => { asked++; return null; });
  assert.strictEqual(out.delivery_guy.name, 'Luis');
  assert.strictEqual(out.delivery_guy.lat, null);
  assert.strictEqual(asked, 0);
});

test('sin repartidor asignado ni GPS devuelve delivery_guy null o sin coordenadas', async () => {
  const none = await buildStoreOrderExtras(fakeSequelize({ guy: null }), { id: 4, user_id: 7, delivery_type: 1, orderstatus_id: 2, location }, restaurant, gps);
  assert.strictEqual(none.delivery_guy, null);
  const noGps = await buildStoreOrderExtras(fakeSequelize(), { id: 5, user_id: 7, delivery_type: 1, orderstatus_id: 3, location }, restaurant, async () => null);
  assert.strictEqual(noGps.delivery_guy.lat, null);
});

test('pedidos de la tienda excluyen delivery_pin en detalle y listados', () => {
  assert.deepStrictEqual(STORE_ORDER_ATTRIBUTES, { exclude: ['delivery_pin'] });
  const src = fs.readFileSync(path.join(__dirname, '../src/controllers/storeOwnerController.js'), 'utf8');
  const queries = src.match(/Order\.find(All|One)\(\{[^]*?\n\s{4}\}\)/g).filter((q) => /restaurant_id: restaurant\.id/.test(q));
  assert.ok(queries.length >= 4);
  for (const q of queries) assert.match(q, /attributes: STORE_ORDER_ATTRIBUTES/);
});
