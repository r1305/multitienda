// Clave de Google Maps del servidor: primero la BD (settings.googleApiKey, editable en /admin/settings,
// la misma que usa el front) y GOOGLE_MAPS_API_KEY del entorno solo como respaldo si la de BD está vacía.
// El valor de BD se cachea con el cache del proyecto (TTL de settings) y se invalida al guardar ajustes.
// Nunca se loguea ni se devuelve al cliente.
const cache = require('./cache');

const CACHE_KEY = 'settings:googleApiKey';
const TTL = () => parseInt(process.env.CACHE_SETTINGS_TTL || '300', 10);

async function readDbKey() {
  const cached = await cache.get(CACHE_KEY);
  if (typeof cached === 'string') return cached;
  const { QueryTypes } = require('sequelize');
  const { sequelize } = require('../models');
  const rows = await sequelize.query(
    "SELECT `value` FROM settings WHERE `key` = 'googleApiKey' LIMIT 1",
    { type: QueryTypes.SELECT }
  );
  const value = String((Array.isArray(rows) && rows[0] && rows[0].value) || '').trim();
  await cache.set(CACHE_KEY, value, TTL());
  return value;
}

async function getGoogleKey() {
  let key = '';
  try {
    key = await readDbKey();
  } catch (err) {
    console.error('[googleKey] no se pudo leer la BD:', err.message);
  }
  return key || String(process.env.GOOGLE_MAPS_API_KEY || '').trim();
}

function invalidate() {
  return cache.del(CACHE_KEY);
}

module.exports = { getGoogleKey, invalidate };
