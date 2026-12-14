const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const created = [];
stub('src/models', {
  sequelize: { async query() { return [[], 0]; } },
  Address: { async create(d) { created.push(d); return { id: 1, ...d }; } },
});
stub('src/helpers/notifications', { async notifyDeliveryNewOrder() {}, async notifyCustomerOrderEvent() {} });
stub('src/helpers/gps', { async updateDeliveryGps() { return { success: true }; } });

const axios = require('axios');
const places = require('../src/helpers/places');
const controller = require('../src/controllers/miscControllers');

function fakeRes() {
  return {
    statusCode: 200, body: undefined,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}
const req = (body) => ({ user: { id: 5 }, body });

for (const [name, body] of [
  ['latitud 91', { address: 'Av. Lima 1', latitude: 91, longitude: -77 }],
  ['longitud -181', { address: 'Av. Lima 1', latitude: -12, longitude: -181 }],
  ['NaN', { address: 'Av. Lima 1', latitude: NaN, longitude: -77 }],
  ['texto no numérico', { address: 'Av. Lima 1', latitude: 'abc', longitude: '-77' }],
  ['solo latitud', { address: 'Av. Lima 1', latitude: -12 }],
  ['sin dirección', { address: '  ', latitude: -12, longitude: -77 }],
]) {
  test(`saveAddress rechaza ${name}`, async () => {
    created.length = 0;
    const res = fakeRes();
    await controller.saveAddress(req(body), res);
    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(created.length, 0);
  });
}

test('saveAddress guarda latitud y longitud válidas como número', async () => {
  created.length = 0;
  const res = fakeRes();
  await controller.saveAddress(req({ address: ' Av. Lima 1 ', house: 'Dpto 3', tag: 'Casa', latitude: '-12.0464', longitude: -77.0428 }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.deepStrictEqual(created[0], { user_id: 5, address: 'Av. Lima 1', house: 'Dpto 3', tag: 'Casa', latitude: -12.0464, longitude: -77.0428 });
});

test('saveAddress sin coordenadas conserva el comportamiento anterior (null)', async () => {
  created.length = 0;
  const res = fakeRes();
  await controller.saveAddress(req({ address: 'Jr. Uno 5' }), res);
  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(created[0].latitude, null);
  assert.strictEqual(created[0].longitude, null);
});

test('parseCoords acepta los límites exactos', () => {
  assert.deepStrictEqual(places.parseCoords(90, 180), { lat: 90, lng: 180 });
  assert.deepStrictEqual(places.parseCoords('-90', '-180'), { lat: -90, lng: -180 });
  assert.strictEqual(places.parseCoords(90.0001, 0), false);
  assert.strictEqual(places.parseCoords(undefined, undefined), null);
});

test('parseCoords trata (0,0) como sin ubicación', () => {
  assert.strictEqual(places.parseCoords(0, 0), null);
  assert.strictEqual(places.parseCoords('0', '0'), null);
  assert.deepStrictEqual(places.parseCoords(0, -77), { lat: 0, lng: -77 });
});

test('cleanQuery recorta, quita control y limita longitud', () => {
  assert.strictEqual(places.cleanQuery('  Av.\n\tLima   123 '), 'Av. Lima 123');
  assert.strictEqual(places.cleanQuery('x'.repeat(500)).length, places.MAX_QUERY);
  assert.strictEqual(places.cleanQuery({ a: 1 }), '');
});

function withGoogle(handler, fn) {
  const prevKey = process.env.GOOGLE_MAPS_API_KEY;
  const prevGet = axios.get;
  process.env.GOOGLE_MAPS_API_KEY = 'test-key';
  axios.get = handler;
  return Promise.resolve(fn()).finally(() => {
    axios.get = prevGet;
    if (prevKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY; else process.env.GOOGLE_MAPS_API_KEY = prevKey;
  });
}

test('addressSuggestions devuelve sugerencias sin exponer la clave y no llama con consulta corta', async () => {
  const seen = [];
  await withGoogle(async (url, opts) => {
    seen.push({ url, opts });
    return { data: { status: 'OK', predictions: [{ description: 'Av. Lima 123, Lima', place_id: 'ChIJabcdefghij', structured_formatting: { main_text: 'Av. Lima 123', secondary_text: 'Lima' } }] } };
  }, async () => {
    const short = fakeRes();
    await controller.addressSuggestions(req({ query: 'ab' }), short);
    assert.deepStrictEqual(short.body, []);
    assert.strictEqual(seen.length, 0);

    const res = fakeRes();
    await controller.addressSuggestions(req({ query: 'Av. Lima', latitude: -12, longitude: -77 }), res);
    assert.strictEqual(seen.length, 1);
    assert.strictEqual(seen[0].opts.params.location, '-12,-77');
    assert.deepStrictEqual(res.body, [{ place_id: 'ChIJabcdefghij', description: 'Av. Lima 123, Lima', main_text: 'Av. Lima 123', secondary_text: 'Lima' }]);
    assert.ok(!JSON.stringify(res.body).includes('test-key'));
  });
});

test('addressSuggestions responde [] si Google falla', async () => {
  await withGoogle(async () => { throw new Error('boom'); }, async () => {
    const res = fakeRes();
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), res);
    assert.deepStrictEqual(res.body, []);
  });
});

test('placeCoordinates valida place_id y devuelve coordenadas', async () => {
  let calls = 0;
  await withGoogle(async () => {
    calls++;
    return { data: { results: [{ formatted_address: 'Av. Lima 123, Lima', geometry: { location: { lat: -12.05, lng: -77.04 } } }] } };
  }, async () => {
    const bad = fakeRes();
    await controller.placeCoordinates(req({ place_id: 'x&key=1' }), bad);
    assert.strictEqual(bad.statusCode, 404);
    assert.strictEqual(calls, 0);

    const ok = fakeRes();
    await controller.placeCoordinates(req({ place_id: 'ChIJabcdefghij' }), ok);
    assert.deepStrictEqual(ok.body, { latitude: -12.05, longitude: -77.04, address: 'Av. Lima 123, Lima' });
  });
});
