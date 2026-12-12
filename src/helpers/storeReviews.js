const { sequelize } = require('../models');
const { storeAvgRating } = require('./utils');

function summarizeReviews(reviews) {
  return {
    reviews,
    total: reviews.length,
    average: storeAvgRating(reviews.map((r) => ({ rating_store: r.rating }))),
  };
}

// Valoraciones de UNA tienda (siempre filtradas por restaurant_id). Solo nombre del cliente, sin correo ni teléfono.
async function listStoreReviews(restaurantId) {
  const sql = (withReply) => `SELECT r.id, r.rating_store AS rating, r.review_store AS comment, ${withReply ? 'r.reply' : 'NULL'} AS reply, r.created_at, u.name AS customer_name
    FROM ratings r LEFT JOIN users u ON u.id = r.user_id
    WHERE r.restaurant_id = ? AND r.rating_store IS NOT NULL ORDER BY r.id DESC`;
  const opts = { replacements: [restaurantId], type: sequelize.QueryTypes.SELECT };
  let rows;
  try {
    rows = await sequelize.query(sql(true), opts);
  } catch (e) {
    rows = await sequelize.query(sql(false), opts);
  }
  return summarizeReviews(rows.map((r) => ({
    id: r.id,
    rating: Number(r.rating),
    comment: r.comment || '',
    reply: r.reply || null,
    created_at: r.created_at,
    customer_name: r.customer_name || 'Cliente',
  })));
}

module.exports = { listStoreReviews, summarizeReviews };
