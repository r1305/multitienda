const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

function stub(relPath, exports) {
  const file = require.resolve(path.join(__dirname, '..', relPath));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}

const created = [];
const db = { key: '', fail: false, reads: 0 };
stub('src/models', {
  sequelize: {
    async query() {
      db.reads++;
      if (db.fail) throw new Error('db down');
      return db.key ? [{ value: db.key }] : [];
    },
  },
  Address: { async create(d) { created.push(d); return { id: 1, ...d }; } },
});
stub('src/helpers/notifications', { async notifyDeliveryNewOrder() {}, async notifyCustomerOrderEvent() {} });
stub('src/helpers/gps', { async updateDeliveryGps() { return { success: true }; } });

const axios = require('axios');
const places = require('../src/helpers/places');
const googleKey = require('../src/helpers/googleKey');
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

async function withKeys({ dbKey = '', envKey, dbFail = false }, handler, fn) {
  const prevKey = process.env.GOOGLE_MAPS_API_KEY;
  const prevGet = axios.get;
  if (envKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY; else process.env.GOOGLE_MAPS_API_KEY = envKey;
  Object.assign(db, { key: dbKey, fail: dbFail, reads: 0 });
  await googleKey.invalidate();
  axios.get = handler;
  try {
    return await fn();
  } finally {
    axios.get = prevGet;
    await googleKey.invalidate();
    if (prevKey === undefined) delete process.env.GOOGLE_MAPS_API_KEY; else process.env.GOOGLE_MAPS_API_KEY = prevKey;
  }
}

const withGoogle = (handler, fn) => withKeys({ dbKey: 'test-key' }, handler, fn);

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

test('addressSuggestions responde 424 genérico si Google no responde', async () => {
  await withGoogle(async () => { throw new Error('boom'); }, async () => {
    const res = fakeRes();
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), res);
    assert.strictEqual(res.statusCode, 424);
    assert.deepStrictEqual(res.body, { code: 'UNAVAILABLE', message: 'Google Maps no respondió, inténtalo de nuevo' });
  });
});

test('addressSuggestions explica REQUEST_DENIED sin exponer la clave ni el mensaje de Google', async () => {
  await withGoogle(async () => ({ data: { status: 'REQUEST_DENIED', error_message: 'secreto test-key', predictions: [] } }), async () => {
    const res = fakeRes();
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), res);
    assert.strictEqual(res.statusCode, 424);
    assert.strictEqual(res.body.code, 'REQUEST_DENIED');
    assert.match(res.body.message, /Places API/);
    assert.ok(!JSON.stringify(res.body).includes('test-key'));
  });
});

test('addressSuggestions sin clave en BD ni en entorno responde 424 genérico sin nombres de variables', async () => {
  let calls = 0;
  await withKeys({}, async () => { calls++; return { data: { status: 'OK', predictions: [] } }; }, async () => {
    const res = fakeRes();
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), res);
    assert.strictEqual(res.statusCode, 424);
    assert.deepStrictEqual(res.body, { code: 'NO_KEY', message: 'servicio de direcciones no disponible temporalmente' });
    assert.strictEqual(calls, 0);
  });
});

test('la clave de la BD tiene prioridad sobre GOOGLE_MAPS_API_KEY', async () => {
  const seen = [];
  await withKeys({ dbKey: ' clave-bd ', envKey: 'clave-env' }, async (url, opts) => { seen.push(opts.params.key); return { data: { status: 'OK', predictions: [] } }; }, async () => {
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), fakeRes());
    assert.deepStrictEqual(seen, ['clave-bd']);
  });
});

test('sin clave en BD usa GOOGLE_MAPS_API_KEY como respaldo', async () => {
  const seen = [];
  await withKeys({ dbKey: '', envKey: 'clave-env' }, async (url, opts) => { seen.push(opts.params.key); return { data: { status: 'OK', predictions: [] } }; }, async () => {
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), fakeRes());
    assert.deepStrictEqual(seen, ['clave-env']);
  });
});

test('si falla la BD usa el entorno y no cachea el fallo', async () => {
  const seen = [];
  await withKeys({ dbFail: true, envKey: 'clave-env' }, async (url, opts) => { seen.push(opts.params.key); return { data: { status: 'OK', predictions: [] } }; }, async () => {
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), fakeRes());
    db.fail = false; db.key = 'clave-bd';
    await controller.addressSuggestions(req({ query: 'Av. Lima' }), fakeRes());
    assert.deepStrictEqual(seen, ['clave-env', 'clave-bd']);
  });
});

test('la clave de la BD se cachea entre peticiones y se relee tras invalidar', async () => {
  await withKeys({ dbKey: 'clave-1' }, async () => ({ data: { status: 'OK', predictions: [] } }), async () => {
    for (let i = 0; i < 3; i++) await controller.addressSuggestions(req({ query: 'Av. Lima' }), fakeRes());
    assert.strictEqual(db.reads, 1);
    db.key = 'clave-2';
    assert.strictEqual(await googleKey.getGoogleKey(), 'clave-1');
    await googleKey.invalidate();
    assert.strictEqual(await googleKey.getGoogleKey(), 'clave-2');
    assert.strictEqual(db.reads, 2);
  });
});

test('coordinatesToAddress y addressToCoordinates usan la clave de la BD', async () => {
  const urls = [];
  await withKeys({ dbKey: 'clave-bd' }, async (url) => {
    urls.push(url);
    return { data: { results: [{ formatted_address: 'Av. Lima 123', geometry: { location: { lat: -12.05, lng: -77.04 } } }] } };
  }, async () => {
    const a = fakeRes();
    await controller.coordinatesToAddress(req({ lat: -12.05, lng: -77.04 }), a);
    assert.strictEqual(a.body, 'Av. Lima 123');
    const b = fakeRes();
    await controller.addressToCoordinates(req({ address: 'Av. Lima 123' }), b);
    assert.deepStrictEqual(b.body, { latitude: -12.05, longitude: -77.04 });
    assert.strictEqual(urls.length, 2);
    assert.ok(urls.every((u) => u.includes('key=clave-bd')));
  });
  await withKeys({}, async () => { throw new Error('no debe llamarse'); }, async () => {
    const a = fakeRes();
    await controller.coordinatesToAddress(req({ lat: -12, lng: -77 }), a);
    assert.strictEqual(a.body, '');
    const b = fakeRes();
    await controller.addressToCoordinates(req({ address: 'x' }), b);
    assert.deepStrictEqual(b.body, { latitude: 0, longitude: 0 });
  });
});

test('placeCoordinates responde 424 si Google rechaza la clave y 404 si no existe el lugar', async () => {
  await withGoogle(async () => ({ data: { status: 'REQUEST_DENIED', results: [] } }), async () => {
    const res = fakeRes();
    await controller.placeCoordinates(req({ place_id: 'ChIJabcdefghij' }), res);
    assert.strictEqual(res.statusCode, 424);
    assert.strictEqual(res.body.code, 'REQUEST_DENIED');
  });
  await withGoogle(async () => ({ data: { status: 'NOT_FOUND', results: [] } }), async () => {
    const res = fakeRes();
    await controller.placeCoordinates(req({ place_id: 'ChIJabcdefghij' }), res);
    assert.strictEqual(res.statusCode, 404);
  });
});

test('placeCoordinates valida place_id y devuelve coordenadas', async () => {
  let calls = 0;
  await withGoogle(async () => {
    calls++;
    return { data: { status: 'OK', results: [{ formatted_address: 'Av. Lima 123, Lima', geometry: { location: { lat: -12.05, lng: -77.04 } } }] } };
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

test('saveAddress guarda nombre o referencia libre en tag y lo limita a 100 caracteres', async () => {
  const res = fakeRes();
  await controller.saveAddress(req({ address: 'Av. Lima 1', tag: `  Casa de mamá ${'x'.repeat(200)}` }), res);
  assert.strictEqual(created[created.length - 1].tag.length, 100);
  assert.ok(created[created.length - 1].tag.startsWith('Casa de mamá'));
});
