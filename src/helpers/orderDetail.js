const GPS_STATUSES = [3, 4];

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function parseLocation(raw) {
  let loc = raw;
  if (typeof raw === 'string') {
    try { loc = JSON.parse(raw); } catch (_) { return null; }
  }
  if (!loc || typeof loc !== 'object') return null;
  const lat = num(loc.lat);
  const lng = num(loc.lng);
  return {
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lng: lng !== null && lng >= -180 && lng <= 180 ? lng : null,
    address: loc.address || '',
    address_id: loc.address_id || null,
  };
}

// Datos extra del detalle de pedido para el panel de tienda: cliente, dirección de entrega y repartidor.
// Solo delivery_type != 2 (entrega a domicilio) lleva dirección con coordenadas y repartidor.
async function buildStoreOrderExtras(sequelize, order, restaurant, getGps) {
  const isDelivery = Number(order.delivery_type) !== 2;
  const [[customerRow]] = await sequelize.query(
    `SELECT u.id, u.name, u.email, u.phone, u.avatar, u.created_at,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.restaurant_id = ? AND o.orderstatus_id NOT IN (8, 9)) AS total_orders,
      (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id AND o.restaurant_id = ? AND o.orderstatus_id = 5) AS delivered_orders
     FROM users u WHERE u.id = ? LIMIT 1`,
    { replacements: [restaurant.id, restaurant.id, order.user_id] }
  );
  const customer = customerRow
    ? {
        id: customerRow.id,
        name: customerRow.name,
        email: customerRow.email,
        phone: customerRow.phone,
        avatar: customerRow.avatar,
        created_at: customerRow.created_at,
        total_orders: Number(customerRow.total_orders) || 0,
        delivered_orders: Number(customerRow.delivered_orders) || 0,
      }
    : null;

  let deliveryAddress = null;
  if (isDelivery) {
    const loc = parseLocation(order.location);
    deliveryAddress = { address: (loc && loc.address) || order.address || '', house: null, tag: null, lat: loc ? loc.lat : null, lng: loc ? loc.lng : null };
    if (loc && loc.address_id) {
      const [[addr]] = await sequelize.query(
        'SELECT house, tag FROM addresses WHERE id = ? AND user_id = ? LIMIT 1',
        { replacements: [loc.address_id, order.user_id] }
      );
      if (addr) { deliveryAddress.house = addr.house || null; deliveryAddress.tag = addr.tag || null; }
    }
  }

  let deliveryGuy = null;
  if (isDelivery) {
    const [[row]] = await sequelize.query(
      `SELECT ad.user_id, u.name, u.phone, u.avatar, dgd.vehicle_type, dgd.vehicle_number
       FROM accept_deliveries ad
       JOIN users u ON u.id = ad.user_id
       LEFT JOIN delivery_guy_details dgd ON dgd.user_id = u.id
       WHERE ad.order_id = ? ORDER BY ad.id DESC LIMIT 1`,
      { replacements: [order.id] }
    );
    if (row) {
      deliveryGuy = { id: row.user_id, name: row.name, phone: row.phone, avatar: row.avatar, vehicle_type: row.vehicle_type, vehicle_number: row.vehicle_number, lat: null, lng: null, heading: null, updated_at: null, live: false };
      if (GPS_STATUSES.includes(Number(order.orderstatus_id))) {
        const gps = await getGps(row.user_id);
        const lat = gps ? num(gps.delivery_lat) : null;
        const lng = gps ? num(gps.delivery_long) : null;
        if (lat !== null && lng !== null) {
          deliveryGuy.lat = lat;
          deliveryGuy.lng = lng;
          deliveryGuy.heading = num(gps.heading);
          deliveryGuy.updated_at = gps.updated_at || null;
          deliveryGuy.live = !!gps.live;
        }
      }
    }
  }

  return {
    customer,
    delivery_address: deliveryAddress,
    delivery_guy: deliveryGuy,
    store_location: { lat: num(restaurant.latitude), lng: num(restaurant.longitude) },
  };
}

const STORE_ORDER_ATTRIBUTES = { exclude: ['delivery_pin'] };

module.exports = { parseLocation, buildStoreOrderExtras, STORE_ORDER_ATTRIBUTES };
