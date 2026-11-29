const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const BUSINESS_UTC_OFFSET = '-05:00';
const OFFSET_MS = 5 * 60 * 60 * 1000;
const SLOT_MIN = 60;
const DAYS_AHEAD = 7;

function toMin(value, isClose) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value == null ? '' : value).trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  const v = h * 60 + mi;
  return isClose && v === 0 ? 1440 : v;
}

function fmt(min) {
  const m = min % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function parseSchedule(raw, { strict = false } = {}) {
  let obj = raw;
  if (obj == null || obj === '') return {};
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch (_) { return strict ? null : {}; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return strict ? null : {};
  const out = {};
  for (const day of DAYS) {
    const ranges = obj[day] == null ? [] : obj[day];
    if (!Array.isArray(ranges)) { if (strict) return null; continue; }
    const list = [];
    for (const r of ranges) {
      const o = toMin(r && r.open, false);
      const c = toMin(r && r.close, true);
      if (o == null || c == null || c <= o) { if (strict) return null; continue; }
      list.push({ open: fmt(o), close: fmt(c) });
    }
    if (list.length) out[day] = list;
  }
  return out;
}

function limaDate(ts) {
  return new Date(ts - OFFSET_MS).toISOString().slice(0, 10);
}

function slotsForDate(schedule, date, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) return [];
  const dayStart = Date.parse(`${date}T00:00:00${BUSINESS_UTC_OFFSET}`);
  if (!Number.isFinite(dayStart)) return [];
  const ranges = parseSchedule(schedule)[DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]] || [];
  const slots = new Set();
  for (const r of ranges) {
    const o = toMin(r.open, false);
    const c = toMin(r.close, true);
    for (let s = o; s + SLOT_MIN <= c; s += SLOT_MIN) {
      if (dayStart + s * 60000 > now) slots.add(`${fmt(s)}-${fmt(s + SLOT_MIN)}`);
    }
  }
  return [...slots].sort();
}

function availableDays(schedule, now = Date.now(), daysAhead = DAYS_AHEAD) {
  const days = [];
  for (let i = 0; i < daysAhead; i++) {
    const date = limaDate(now + i * 86400000);
    const slots = slotsForDate(schedule, date, now);
    if (slots.length) days.push({ date, slots });
  }
  return days;
}

function isValidSlot(schedule, date, slot, now = Date.now()) {
  if (typeof date !== 'string' || typeof slot !== 'string') return false;
  const d = date.trim();
  const s = slot.trim();
  return availableDays(schedule, now).some((day) => day.date === d && day.slots.includes(s));
}

module.exports = { DAYS, parseSchedule, slotsForDate, availableDays, isValidSlot, limaDate };
