const test = require('node:test');
const assert = require('node:assert');
const AP = require('../public/app/js/addressPin.js');

test('pinCoordinates acepta un punto válido', () => {
  assert.deepStrictEqual(AP.pinCoordinates(-12.05, -77.04), { lat: -12.05, lng: -77.04 });
});

for (const [name, lat, lng] of [
  ['0,0', 0, 0],
  ['latitud fuera de rango', 91, -77],
  ['longitud fuera de rango', -12, -181],
  ['NaN', NaN, -77],
  ['Infinity', -12, Infinity],
  ['texto', '-12', '-77'],
  ['null', null, -77],
]) {
  test(`pinCoordinates rechaza ${name}`, () => assert.strictEqual(AP.pinCoordinates(lat, lng), null));
}

test('pinCoordinates acepta 0 en un solo eje', () => {
  assert.deepStrictEqual(AP.pinCoordinates(0, -77), { lat: 0, lng: -77 });
});

test('isCurrentResult descarta respuesta si cambió el texto', () => {
  const c = { lat: -12, lng: -77 };
  assert.strictEqual(AP.isCurrentResult('Av. Lima', 'Av. Lima', c, { lat: -12, lng: -77 }), true);
  assert.strictEqual(AP.isCurrentResult('Av. Lima', 'Av. Lima 2', c, c), false);
});

test('isCurrentResult descarta respuesta si se movió el pin', () => {
  assert.strictEqual(AP.isCurrentResult('', '', { lat: -12, lng: -77 }, { lat: -12.1, lng: -77 }), false);
  assert.strictEqual(AP.isCurrentResult('', '', { lat: -12, lng: -77 }, null), false);
  assert.strictEqual(AP.isCurrentResult('', '', null, null), true);
});

test('pinAddressOutcome usa la dirección encontrada', () => {
  assert.deepStrictEqual(AP.pinAddressOutcome('  Jr. Cusco 5 ', 'viejo'), { address: 'Jr. Cusco 5', error: '' });
});

test('pinAddressOutcome conserva el texto si no hay dirección y ya había una', () => {
  assert.deepStrictEqual(AP.pinAddressOutcome('', 'Mi casa'), { address: 'Mi casa', error: '' });
});

test('pinAddressOutcome avisa si no hay dirección ni texto previo', () => {
  const out = AP.pinAddressOutcome(undefined, '  ');
  assert.strictEqual(out.address, '  ');
  assert.match(out.error, /No se pudo obtener la dirección/);
});

test('placesErrorText usa el motivo del servidor solo con 424', () => {
  const e424 = Object.assign(new Error('servicio de direcciones no disponible temporalmente'), { status: 424 });
  assert.strictEqual(AP.placesErrorText('No pude buscar direcciones', e424), 'No pude buscar direcciones: servicio de direcciones no disponible temporalmente.');
  assert.match(AP.placesErrorText('X', Object.assign(new Error('Invalid token'), { status: 401 })), /sesión expiró/);
  assert.match(AP.placesErrorText('X', new Error('Failed to fetch')), /revisa tu conexión/);
  assert.match(AP.placesErrorText('X', undefined), /revisa tu conexión/);
});

test('gpsErrorText distingue permiso denegado', () => {
  assert.match(AP.gpsErrorText({ code: 1, message: 'User denied Geolocation' }), /Permiso de ubicación denegado/);
  assert.match(AP.gpsErrorText(new Error('PERMISO_DENEGADO')), /Permiso de ubicación denegado/);
  assert.match(AP.gpsErrorText(new Error('GPS_NO_DISPONIBLE')), /no permite/);
  assert.match(AP.gpsErrorText({ code: 3, message: 'Timeout' }), /No se pudo obtener tu ubicación/);
});
