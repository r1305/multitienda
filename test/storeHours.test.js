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

test('closedMessage: abierta por horario, fuera, límite de cierre, día sin horario y cierre manual', () => {
  const r = (o) => ({ is_accepted: 1, is_active: 1, schedule_data: schedule, ...o });
  assert.strictEqual(h.closedMessage(r(), monAt('16:00')), null);
  assert.strictEqual(h.closedMessage(r(), monAt('15:00')), null);
  assert.match(h.closedMessage(r(), monAt('14:59')), /Horario de hoy: 15:00-18:30/);
  assert.match(h.closedMessage(r(), monAt('18:30')), /cerrada/);
  assert.match(h.closedMessage(r(), Date.parse('2026-12-02T10:00:00-05:00')), /Hoy no atiende/);
  assert.strictEqual(h.closedMessage(r({ schedule_data: null }), monAt('03:00')), null);
  assert.match(h.closedMessage(r({ is_active: 0, schedule_data: null }), monAt('16:00')), /cerrada/);
  assert.match(h.closedMessage(r({ is_active: 0 }), monAt('16:00')), /Horario de hoy/);
});

test('storeStatus: override manual vale hasta el siguiente cambio de horario', () => {
  const base = { is_accepted: 1, is_active: 1, schedule_data: schedule };
  const at = monAt('20:00');
  const open = { ...base, manual_status: 1, manual_status_at: new Date(at) };
  const s1 = h.storeStatus(open, monAt('21:00'));
  assert.strictEqual(s1.open, true);
  assert.match(s1.notice, /fuera de su horario/);
  assert.strictEqual(h.storeStatus(open, Date.parse('2026-12-01T21:59:00-05:00')).open, true);
  assert.strictEqual(h.storeStatus(open, Date.parse('2026-12-01T22:00:00-05:00')).open, true);
  assert.strictEqual(h.storeStatus(open, Date.parse('2026-12-02T09:00:00-05:00')).open, false);
  const shut = { ...base, manual_status: 0, manual_status_at: new Date(monAt('16:00')) };
  assert.strictEqual(h.storeStatus(shut, monAt('17:00')).open, false);
  assert.strictEqual(h.storeStatus(shut, monAt('18:29')).open, false);
  assert.strictEqual(h.storeStatus(shut, monAt('18:31')).open, false);
  assert.strictEqual(h.storeStatus(shut, Date.parse('2026-12-07T16:00:00-05:00')).open, true);
  assert.strictEqual(h.storeStatus(base, monAt('16:00')).open, true);
  assert.strictEqual(h.storeStatus(base, monAt('16:00')).notice, null);
  assert.strictEqual(h.storeStatus({ ...open, is_accepted: 0 }, monAt('21:00')).open, false);
});
