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

function nextTransition(schedule, at) {
  const first = Date.parse(`${limaDate(at)}T00:00:00${BUSINESS_UTC_OFFSET}`);
  let best = Infinity;
  for (let d = 0; d <= DAYS_AHEAD; d++) {
    const base = first + d * 86400000;
    const ranges = schedule[DAYS[new Date(`${limaDate(base)}T00:00:00Z`).getUTCDay()]] || [];
    for (const r of ranges) {
      for (const t of [base + toMin(r.open, false) * 60000, base + toMin(r.close, true) * 60000]) {
        if (t > at && t < best) best = t;
      }
    }
  }
  return best;
}

// Estado derivado al leer: override manual (manual_status 1/0 + manual_status_at) vale hasta el siguiente cambio de horario.
function storeStatus(restaurant, now = Date.now()) {
  const schedule = parseSchedule(restaurant.schedule_data);
  const hasSchedule = Object.keys(schedule).length > 0;
  const lima = new Date(now - OFFSET_MS);
  const ranges = schedule[DAYS[lima.getUTCDay()]] || [];
  const minute = lima.getUTCHours() * 60 + lima.getUTCMinutes();
  const scheduleOpen = !hasSchedule || ranges.some((r) => minute >= toMin(r.open, false) && minute < toMin(r.close, true));
  const at = restaurant.manual_status_at ? new Date(restaurant.manual_status_at).getTime() : NaN;
  const hasOverride = hasSchedule && restaurant.manual_status != null && Number.isFinite(at) && now < nextTransition(schedule, at);
  const override = hasOverride ? Number(restaurant.manual_status) === 1 : null;
  const open = !!restaurant.is_accepted && (hasOverride ? override : !!restaurant.is_active && scheduleOpen);
  const today = ranges.length ? `Horario de hoy: ${ranges.map((r) => `${r.open}-${r.close}`).join(', ')}.` : hasSchedule ? 'Hoy no atiende.' : '';
  return {
    open,
    hasSchedule,
    scheduleOpen,
    closed: open ? null : `La tienda está cerrada en este momento. ${today}`.trim(),
    notice: open && hasOverride && !scheduleOpen ? `La tienda está abierta fuera de su horario de atención. ${today}`.trim() : null,
  };
}

function closedMessage(restaurant, now = Date.now()) {
  return storeStatus(restaurant, now).closed;
}

module.exports = { DAYS, parseSchedule, slotsForDate, availableDays, isValidSlot, limaDate, closedMessage, storeStatus };
