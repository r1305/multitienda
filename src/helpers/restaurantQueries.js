const { sequelize, Restaurant } = require('../models');
const { getDistance } = require('./utils');
const cache = require('./cache');
const { DEFAULT_BUSINESS_TYPE_LABEL } = require('./businessTypes');
const storeHours = require('./storeHours');

function safeDistance(lat1, lon1, lat2, lon2) {
  const a = parseFloat(lat1);
  const b = parseFloat(lon1);
  const c = parseFloat(lat2);
  const d = parseFloat(lon2);
  if (![a, b, c, d].every(Number.isFinite)) return null;
  return getDistance(a, b, c, d);
}

function checkOperation(lat, lon, restaurant) {
  const latN = parseFloat(lat);
  const lonN = parseFloat(lon);
  if (!Number.isFinite(latN) || !Number.isFinite(lonN)) return true;

  const rLat = parseFloat(restaurant.latitude);
  const rLon = parseFloat(restaurant.longitude);
  if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) return true;

  const distance = safeDistance(latN, lonN, rLat, rLon);
  if (distance == null) return true;
  const radius = parseFloat(restaurant.delivery_radius) || 50;
  return distance <= radius;
}

function formatAvgRating(value) {
  if (value == null || value === '') return '0';
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return '0';
  return String(n.toFixed(1)).replace('.0', '');
}

function mapRow(r, latitude, longitude) {
  const avg = formatAvgRating(r.avgRating != null ? r.avgRating : r.rating);
  const latN = parseFloat(latitude);
  const lonN = parseFloat(longitude);
  const distance = Number.isFinite(latN) && Number.isFinite(lonN)
    ? safeDistance(latN, lonN, r.latitude, r.longitude)
    : null;

  return {
    id: r.id,
    name: r.name,
    description: r.description,
    image: r.image,
    rating: r.rating,
    avgRating: avg,
    ratings_count: Number(r.ratings_count) || 0,
    delivery_time: r.delivery_time,
    price_range: r.price_range,
    slug: r.slug,
    business_type_id: r.business_type_id == null ? null : r.business_type_id,
    business_type_name: r.business_type_name || DEFAULT_BUSINESS_TYPE_LABEL,
    is_featured: r.is_featured,
    is_pureveg: r.is_pureveg,
    is_active: r.is_active,
    distance,
    custom_featured_name: r.custom_featured_name || null,
    custom_message_on_list: r.custom_message_on_list || null,
  };
}

async function loadRatingStats(restaurantIds) {
  const map = {};
  if (!restaurantIds.length) return map;
  try {
    const placeholders = restaurantIds.map(() => '?').join(',');
    const [rows] = await sequelize.query(
      `SELECT restaurant_id, ROUND(AVG(rating_store), 1) AS avgRating, COUNT(rating_store) AS ratingsCount
       FROM ratings
       WHERE restaurant_id IN (${placeholders})
       GROUP BY restaurant_id`,
      { replacements: restaurantIds }
    );
    rows.forEach((row) => { map[row.restaurant_id] = { avg: row.avgRating, count: Number(row.ratingsCount) || 0 }; });
  } catch (err) {
    console.warn('[restaurantQueries] ratings aggregate skipped:', err.message);
  }
  return map;
}

async function loadAvgRatings(restaurantIds) {
  const stats = await loadRatingStats(restaurantIds);
  return Object.fromEntries(Object.entries(stats).map(([id, s]) => [id, s.avg]));
}

// Regla: primero las tiendas con valoraciones, por promedio desc; empate: más valoraciones, luego más cerca.
// Sin valoraciones van al final en su orden del admin (order_column; el sort es estable).
function compareByRating(a, b) {
  const ac = Number(a.ratings_count) || 0;
  const bc = Number(b.ratings_count) || 0;
  if (!ac !== !bc) return ac ? -1 : 1;
  if (!ac) return 0;
  const diff = (parseFloat(b.avgRating) || 0) - (parseFloat(a.avgRating) || 0);
  if (diff) return diff;
  if (bc !== ac) return bc - ac;
  const ad = a.distance == null ? Infinity : a.distance;
  const bd = b.distance == null ? Infinity : b.distance;
  return ad === bd ? 0 : (ad < bd ? -1 : 1);
}

async function queryRestaurants(deliveryTypes, isActive) {
  const types = Array.isArray(deliveryTypes) ? deliveryTypes : [deliveryTypes];
  const placeholders = types.map(() => '?').join(',');
  const [rows] = await sequelize.query(
    `SELECT r.*, bt.name AS business_type_name FROM restaurants r
     LEFT JOIN business_types bt ON bt.id = r.business_type_id
     WHERE r.is_accepted = 1 AND r.is_active = ? AND r.delivery_type IN (${placeholders})
     ORDER BY r.order_column ASC`,
    { replacements: [isActive ? 1 : 0, ...types] }
  );
  const stats = await loadRatingStats(rows.map((r) => r.id));
  return rows.map((r) => {
    const s = stats[r.id];
    return { ...r, avgRating: s && s.avg != null ? s.avg : r.rating, ratings_count: s ? s.count : 0 };
  });
}

function isOpenNow(r) {
  return storeHours.storeStatus(r).open;
}

function openOnly(list) {
  return list.filter((r) => isOpenNow(r._st)).map(({ _st, ...rest }) => rest);
}

async function getRestaurantsForLocation({ deliveryTypes, latitude, longitude, cachePrefix }) {
  const latKey = cache.roundCoord(latitude);
  const lngKey = cache.roundCoord(longitude);
  const typesKey = deliveryTypes.join('-');
  const cacheKey = `${cachePrefix}:v3:${typesKey}:${latKey}:${lngKey}`;

  const cached = await cache.get(cacheKey);
  if (cached) return openOnly(cached);

  const [activeRows, inactiveRows] = await Promise.all([
    queryRestaurants(deliveryTypes, true),
    queryRestaurants(deliveryTypes, false),
  ]);

  const mapForLocation = (rows) => rows
    .filter((r) => checkOperation(latitude, longitude, r))
    .map((r) => ({
      ...mapRow(r, latitude, longitude),
      _st: { is_accepted: r.is_accepted, is_active: r.is_active, schedule_data: r.schedule_data, manual_status: r.manual_status, manual_status_at: r.manual_status_at },
    }));

  const ttl = parseInt(process.env.CACHE_RESTAURANTS_TTL || '120', 10);
  const result = [...mapForLocation(activeRows), ...mapForLocation(inactiveRows)].sort(compareByRating);
  await cache.set(cacheKey, result, ttl);
  return openOnly(result);
}

const MODE_TYPES = { delivery: [1, 3], pickup: [2, 3] };

function matchesMode(restaurant, mode) {
  const types = MODE_TYPES[mode];
  return !types || types.includes(Number(restaurant.delivery_type));
}

async function getAvgRatingForRestaurant(restaurantId) {
  try {
    const [rows] = await sequelize.query(
      'SELECT ROUND(AVG(rating_store), 1) AS avgRating FROM ratings WHERE restaurant_id = ?',
      { replacements: [restaurantId] }
    );
    if (rows && rows[0] && rows[0].avgRating != null) {
      return formatAvgRating(rows[0].avgRating);
    }
  } catch (_) { /* ratings table may differ */ }

  const r = await Restaurant.findByPk(restaurantId, { attributes: ['rating'], raw: true });
  return formatAvgRating(r ? r.rating : null);
}

module.exports = {
  checkOperation,
  compareByRating,
  formatAvgRating,
  getRestaurantsForLocation,
  isOpenNow,
  getAvgRatingForRestaurant,
  loadAvgRatings,
  mapRow,
  matchesMode,
  MODE_TYPES,
  queryRestaurants,
  safeDistance,
};
