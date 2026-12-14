const axios = require('axios');
const { getGoogleKey } = require('./googleKey');

const MAX_QUERY = 120;
const MAX_SUGGESTIONS = 6;
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;
const TIMEOUT_MS = 5000;

function toNumber(raw) {
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'string' && raw.trim() !== '') return Number(raw);
  return NaN;
}

function isInRange(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

// null = no enviadas; false = inválidas; {lat,lng} = válidas
function parseCoords(rawLat, rawLng) {
  const empty = (v) => v === undefined || v === null || v === '';
  if (empty(rawLat) && empty(rawLng)) return null;
  const lat = toNumber(rawLat);
  const lng = toNumber(rawLng);
  if (lat === 0 && lng === 0) return null;
  return isInRange(lat, lng) ? { lat, lng } : false;
}

function cleanQuery(raw) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);
}

const STATUS_TEXT = {
  NO_KEY: 'servicio de direcciones no disponible temporalmente',
  REQUEST_DENIED: 'Google rechazó la clave del servidor (revisa que tenga habilitadas Places API y Geocoding API y que no esté restringida por referrer)',
  OVER_QUERY_LIMIT: 'se superó la cuota de Google Maps',
  OVER_DAILY_LIMIT: 'se superó la cuota diaria de Google Maps o falta facturación',
};

function placesError(code) {
  const err = new Error(STATUS_TEXT[code] || 'Google Maps no respondió correctamente');
  err.places = code;
  return err;
}

function checkStatus(tag, data) {
  if (data.status === 'OK' || data.status === 'ZERO_RESULTS') return;
  console.error(`[places] ${tag} status=`, data.status, data.error_message || '');
  throw placesError(data.status);
}

async function requireKey() {
  const apiKey = await getGoogleKey();
  if (!apiKey) {
    console.error('[places] sin clave de Google Maps (ajuste googleApiKey en BD ni variable de entorno)');
    throw placesError('NO_KEY');
  }
  return apiKey;
}

async function autocomplete(query, near) {
  const q = cleanQuery(query);
  if (q.length < 3) return [];
  const apiKey = await requireKey();
  const params = { input: q, key: apiKey, language: 'es', types: 'geocode' };
  if (near) { params.location = `${near.lat},${near.lng}`; params.radius = 50000; }
  const { data } = await axios.get('https://maps.googleapis.com/maps/api/place/autocomplete/json', { params, timeout: TIMEOUT_MS });
  checkStatus('autocomplete', data);
  return (data.predictions || []).slice(0, MAX_SUGGESTIONS).map((p) => ({
    place_id: p.place_id,
    description: p.description,
    main_text: p.structured_formatting ? p.structured_formatting.main_text : p.description,
    secondary_text: p.structured_formatting ? p.structured_formatting.secondary_text || '' : '',
  }));
}

async function placeCoordinates(placeId) {
  if (typeof placeId !== 'string' || !PLACE_ID_RE.test(placeId)) return null;
  const apiKey = await requireKey();
  const { data } = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
    params: { place_id: placeId, key: apiKey, language: 'es' },
    timeout: TIMEOUT_MS,
  });
  if (data.status === 'NOT_FOUND' || data.status === 'INVALID_REQUEST') return null;
  checkStatus('placeCoordinates', data);
  const r = data.results && data.results[0];
  const loc = r && r.geometry && r.geometry.location;
  if (!loc || !isInRange(Number(loc.lat), Number(loc.lng))) return null;
  return { latitude: loc.lat, longitude: loc.lng, address: r.formatted_address || '' };
}

module.exports = { parseCoords, cleanQuery, autocomplete, placeCoordinates, PLACE_ID_RE, MAX_QUERY };
