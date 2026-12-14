(function (root) {
  function isSameAddressInput(origin, current) { return origin === current; }

  // Misma regla que el servidor (places.parseCoords): rango válido y 0,0 es "sin ubicación".
  function isUsableCoordinate(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
      && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 && !(lat === 0 && lng === 0);
  }

  function pinCoordinates(lat, lng) { return isUsableCoordinate(lat, lng) ? { lat, lng } : null; }

  function sameCoords(a, b) {
    if (!a || !b) return !a && !b;
    return a.lat === b.lat && a.lng === b.lng;
  }

  // false si el texto o el pin cambiaron mientras la respuesta estaba en vuelo.
  function isCurrentResult(origin, current, expectedCoords, currentCoords) {
    return isSameAddressInput(origin, current) && sameCoords(expectedCoords, currentCoords);
  }

  function pinAddressOutcome(found, current) {
    const f = typeof found === 'string' ? found.trim() : '';
    if (f) return { address: f, error: '' };
    return {
      address: current,
      error: String(current || '').trim() ? '' : 'No se pudo obtener la dirección de ese punto. Escríbela y vuelve a marcar el punto en el mapa.',
    };
  }

  function gpsErrorText(e) {
    const msg = String((e && e.message) || e || '');
    if ((e && e.code === 1) || msg === 'PERMISO_DENEGADO') return 'Permiso de ubicación denegado. Actívalo en tu navegador o escribe la dirección.';
    if (msg === 'GPS_NO_DISPONIBLE' || msg === 'PLUGIN_GEOLOCATION_NO_DISPONIBLE') return 'Tu dispositivo no permite obtener la ubicación. Escribe la dirección o marca el punto en el mapa.';
    return 'No se pudo obtener tu ubicación. Escribe la dirección o marca el punto en el mapa.';
  }

  // 424 = el servidor explica por qué falló Google (sin exponer la clave).
  function placesErrorText(prefix, e) {
    const s = e && e.status;
    const why = s === 424 && e.message ? e.message
      : s === 401 ? 'tu sesión expiró, vuelve a iniciar sesión'
        : 'revisa tu conexión e inténtalo de nuevo';
    return prefix + ': ' + why + '.';
  }

  const api = { isSameAddressInput, isUsableCoordinate, pinCoordinates, sameCoords, isCurrentResult, pinAddressOutcome, gpsErrorText, placesErrorText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AddressPin = api;
})(typeof window !== 'undefined' ? window : globalThis);
