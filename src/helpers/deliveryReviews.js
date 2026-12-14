const { sequelize } = require('../models');

const SELECT = { type: 'SELECT' };

// Promedio de rating_delivery (las NULL no cuentan) y pedidos entregados sin duplicar por filas de accept_deliveries.
// Sin deliveryId devuelve el agregado de todos los repartidores.
async function getDeliveryStats(deliveryId = null) {
  const all = deliveryId === null || deliveryId === undefined;
  const ratingWhere = all ? 'delivery_id IS NOT NULL' : 'delivery_id = ?';
  const deliveredWhere = all ? '1 = 1' : 'ad.user_id = ?';
  const rows = await sequelize.query(
    `SELECT
       (SELECT AVG(rating_delivery) FROM ratings WHERE ${ratingWhere} AND rating_delivery IS NOT NULL) AS average,
       (SELECT COUNT(*) FROM ratings WHERE ${ratingWhere} AND rating_delivery IS NOT NULL) AS reviews_count,
       (SELECT COUNT(DISTINCT o.id) FROM orders o JOIN accept_deliveries ad ON ad.order_id = o.id
         WHERE ${deliveredWhere} AND o.orderstatus_id = 5) AS orders_delivered`,
    { replacements: all ? [] : [deliveryId, deliveryId, deliveryId], ...SELECT }
  );
  const r = rows[0] || {};
  const avg = r.average === null || r.average === undefined ? 0 : Number(r.average);
  return {
    average: Number.isFinite(avg) ? avg.toFixed(1) : '0.0',
    reviews_count: Number(r.reviews_count) || 0,
    orders_delivered: Number(r.orders_delivered) || 0,
  };
}

// Promedio y conteo por repartidor en una sola consulta: { [deliveryId]: { average, reviews_count } }
async function getDeliveryRatingsMap() {
  const rows = await sequelize.query(
    `SELECT delivery_id, ROUND(AVG(rating_delivery), 1) AS average, COUNT(*) AS reviews_count
     FROM ratings WHERE delivery_id IS NOT NULL AND rating_delivery IS NOT NULL GROUP BY delivery_id`,
    SELECT
  );
  const map = {};
  rows.forEach((r) => { map[r.delivery_id] = { average: Number(r.average).toFixed(1), reviews_count: Number(r.reviews_count) || 0 }; });
  return map;
}

// Detalle para el admin: cliente, fecha, estrellas, comentario y pedido (sin correo ni teléfono del cliente)
async function listDeliveryReviews(deliveryId, limit = 100) {
  const rows = await sequelize.query(
    `SELECT r.id, r.order_id, r.rating_delivery AS rating, r.review_delivery AS comment, r.created_at,
       u.name AS customer_name, o.unique_order_id
     FROM ratings r
     LEFT JOIN users u ON u.id = r.user_id
     LEFT JOIN orders o ON o.id = r.order_id
     WHERE r.delivery_id = ? AND r.rating_delivery IS NOT NULL
     ORDER BY r.id DESC LIMIT ?`,
    { replacements: [deliveryId, limit], ...SELECT }
  );
  return rows.map((r) => ({
    id: r.id,
    order_id: r.order_id,
    unique_order_id: r.unique_order_id || null,
    rating: Number(r.rating),
    comment: r.comment || '',
    created_at: r.created_at,
    customer_name: r.customer_name || 'Cliente',
  }));
}

module.exports = { getDeliveryStats, getDeliveryRatingsMap, listDeliveryReviews };
