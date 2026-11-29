const test = require('node:test');
const assert = require('node:assert');
const h = require('../src/helpers/storeHours');

const MON = '2026-11-30';
const monAt = (hhmm) => Date.parse(`${MON}T${hhmm}:00-05:00`);
const schedule = JSON.stringify({ monday: [{ open: '15:00', close: '18:30' }], tuesday: [{ open: '22:00', close: '00:00' }] });

test('slotsForDate: rangos de 1 h dentro del horario, sin slots ya empezados', () => {
  assert.deepStrictEqual(h.slotsForDate(schedule, MON, monAt('08:00')), ['15:00-16:00', '16:00-17:00', '17:00-18:00']);
  assert.deepStrictEqual(h.slotsForDate(schedule, MON, monAt('15:00')), ['16:00-17:00', '17:00-18:00']);
  assert.deepStrictEqual(h.slotsForDate(schedule, '2026-12-01', monAt('08:00')), ['22:00-23:00', '23:00-00:00']);
  assert.deepStrictEqual(h.slotsForDate(schedule, '2026-12-02', monAt('08:00')), []);
  assert.deepStrictEqual(h.slotsForDate(schedule, 'mañana', monAt('08:00')), []);
});

test('availableDays: 7 días desde hoy (hora Lima) y solo días con slots', () => {
  const days = h.availableDays(schedule, Date.parse('2026-12-01T08:00:00-05:00'));
  assert.deepStrictEqual(days.map((d) => d.date), ['2026-12-01', '2026-12-07']);
  assert.deepStrictEqual(h.availableDays(null, monAt('08:00')), []);
});

test('isValidSlot: solo slots generados, ni pasados ni fuera del horario', () => {
  const now = monAt('16:10');
  assert.strictEqual(h.isValidSlot(schedule, MON, '17:00-18:00', now), true);
  assert.strictEqual(h.isValidSlot(schedule, MON, ' 17:00-18:00 ', now), true);
  assert.strictEqual(h.isValidSlot(schedule, MON, '16:00-17:00', now), false);
  assert.strictEqual(h.isValidSlot(schedule, MON, '18:00-19:00', now), false);
  assert.strictEqual(h.isValidSlot(schedule, MON, '17:00', now), false);
  assert.strictEqual(h.isValidSlot(schedule, MON, { open: '17:00' }, now), false);
  assert.strictEqual(h.isValidSlot(schedule, '2026-12-08', '15:00-16:00', now), false);
});

test('parseSchedule strict rechaza rangos inválidos; lenient los ignora', () => {
  assert.deepStrictEqual(h.parseSchedule('{"monday":[{"open":"9:00","close":"00:00"}]}', { strict: true }), { monday: [{ open: '09:00', close: '00:00' }] });
  assert.strictEqual(h.parseSchedule('{"monday":[{"open":"22:00","close":"02:00"}]}', { strict: true }), null);
  assert.strictEqual(h.parseSchedule('{"monday":[{"open":"25:00","close":"26:00"}]}', { strict: true }), null);
  assert.strictEqual(h.parseSchedule('no-json', { strict: true }), null);
  assert.deepStrictEqual(h.parseSchedule('{}', { strict: true }), {});
  assert.deepStrictEqual(h.parseSchedule('{"monday":[{"open":"22:00","close":"02:00"}]}'), {});
});
