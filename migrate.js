require('dotenv').config();
const { sequelize } = require('./src/models');

const ES_TRANSLATION_SQL = JSON.stringify(require('./db/translation-es.json')).replace(/\\/g, '\\\\').replace(/'/g, "''");

const tables = [
  `CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    email_verified_at TIMESTAMP NULL,
    password VARCHAR(255) NOT NULL,
    phone VARCHAR(255) NULL,
    auth_token TEXT NULL,
    default_address_id INT DEFAULT 0,
    avatar VARCHAR(255) NULL,
    tax_number VARCHAR(255) NULL,
    is_active TINYINT(1) DEFAULT 1,
    user_ip VARCHAR(255) NULL,
    delivery_pin VARCHAR(255) NULL,
    delivery_guy_detail_id INT NULL,
    remember_token VARCHAR(100) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS password_resets (
    email VARCHAR(255) NOT NULL,
    token VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NULL,
    INDEX password_resets_email_index (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS settings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    \`key\` VARCHAR(255) NOT NULL,
    \`value\` TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS locations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    is_primary TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS promo_sliders (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NULL,
    image VARCHAR(255) NULL,
    url VARCHAR(255) NULL,
    location_id INT NULL,
    position_id INT NULL,
    size VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurants (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT NULL,
    slug VARCHAR(255) UNIQUE NULL,
    image VARCHAR(255) NULL,
    placeholder_image VARCHAR(255) NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    address VARCHAR(255) NULL,
    pincode VARCHAR(255) NULL,
    landmark VARCHAR(255) NULL,
    certificate VARCHAR(255) NULL,
    delivery_charges DECIMAL(10,2) DEFAULT 0,
    delivery_charge_type VARCHAR(255) DEFAULT 'FIXED',
    base_delivery_charge DECIMAL(10,2) DEFAULT 0,
    base_delivery_distance DECIMAL(8,2) DEFAULT 0,
    extra_delivery_charge DECIMAL(10,2) DEFAULT 0,
    extra_delivery_distance DECIMAL(8,2) DEFAULT 0,
    restaurant_charges DECIMAL(10,2) DEFAULT 0,
    delivery_time VARCHAR(255) NULL,
    price_range VARCHAR(255) NULL,
    delivery_radius DECIMAL(8,2) DEFAULT 5,
    is_active TINYINT(1) DEFAULT 1,
    is_accepted TINYINT(1) DEFAULT 0,
    is_featured TINYINT(1) DEFAULT 0,
    is_pureveg TINYINT(1) DEFAULT 0,
    auto_acceptable TINYINT(1) DEFAULT 0,
    is_sms_notifiable TINYINT(1) DEFAULT 0,
    delivery_type INT DEFAULT 1,
    commission_rate DECIMAL(5,2) DEFAULT 0,
    min_order_price DECIMAL(10,2) DEFAULT 0,
    free_delivery_subtotal DECIMAL(10,2) DEFAULT 0,
    custom_featured_name VARCHAR(255) NULL,
    custom_message_on_list TEXT NULL,
    custom_message_block TEXT NULL,
    custom_message_on_list_2 TEXT NULL,
    schedule_data TEXT NULL,
    is_schedulable TINYINT(1) DEFAULT 0,
    is_orderscheduling TINYINT(1) DEFAULT 0,
    accept_schedule_orders TINYINT(1) DEFAULT 0,
    schedule_slot_buffer INT DEFAULT 0,
    zone_id INT NULL,
    order_column INT DEFAULT 0,
    sku VARCHAR(255) NULL,
    rating VARCHAR(255) NULL,
    location_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS item_categories (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    restaurant_id INT UNSIGNED NULL,
    user_id INT UNSIGNED NULL,
    is_enabled TINYINT(1) DEFAULT 1,
    order_column INT DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS items (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT NULL,
    price DECIMAL(10,2) NOT NULL,
    old_price DECIMAL(10,2) NULL,
    image VARCHAR(255) NULL,
    is_active TINYINT(1) DEFAULT 1,
    is_recommended TINYINT(1) DEFAULT 0,
    is_veg TINYINT(1) DEFAULT 0,
    restaurant_id INT UNSIGNED NULL,
    item_category_id INT UNSIGNED NULL,
    order_column INT DEFAULT 0,
    zone_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS addon_categories (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT NULL,
    restaurant_id INT UNSIGNED NULL,
    addonlimit INT DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS addons (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    price DECIMAL(10,2) DEFAULT 0,
    addon_category_id INT UNSIGNED NULL,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS addon_category_item (
    addon_category_id INT UNSIGNED NOT NULL,
    item_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (addon_category_id, item_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS orders (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    unique_order_id VARCHAR(255) NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    restaurant_id INT UNSIGNED NULL,
    orderstatus_id INT DEFAULT 1,
    total DECIMAL(10,2) NOT NULL,
    sub_total DECIMAL(10,2) NULL,
    delivery_charge DECIMAL(10,2) DEFAULT 0,
    actual_delivery_charge DECIMAL(10,2) DEFAULT 0,
    restaurant_charge DECIMAL(10,2) DEFAULT 0,
    tax DECIMAL(5,2) NULL,
    tax_amount DECIMAL(10,2) DEFAULT 0,
    coupon_name VARCHAR(255) NULL,
    coupon_amount DECIMAL(10,2) DEFAULT 0,
    tip_amount DECIMAL(10,2) DEFAULT 0,
    wallet_amount DECIMAL(10,2) NULL,
    payable DECIMAL(10,2) NULL,
    payment_mode VARCHAR(255) NULL,
    transaction_id VARCHAR(255) NULL,
    address TEXT NULL,
    location TEXT NULL,
    delivery_type INT DEFAULT 1,
    delivery_pin VARCHAR(255) NULL,
    order_comment TEXT NULL,
    distance DECIMAL(8,2) NULL,
    cash_change_amount DECIMAL(10,2) NULL,
    is_scheduled TINYINT(1) DEFAULT 0,
    schedule_date TEXT NULL,
    schedule_slot TEXT NULL,
    zone_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS orderitems (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id INT UNSIGNED NOT NULL,
    item_id INT UNSIGNED NULL,
    name VARCHAR(255) NOT NULL,
    quantity INT NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS order_item_addons (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    orderitem_id INT UNSIGNED NOT NULL,
    addon_category_name VARCHAR(255) NULL,
    addon_name VARCHAR(255) NULL,
    addon_price DECIMAL(10,2) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS addresses (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    address TEXT NULL,
    house VARCHAR(255) NULL,
    tag VARCHAR(255) NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS coupons (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(255) NOT NULL,
    discount DECIMAL(10,2) NOT NULL,
    discount_type VARCHAR(255) DEFAULT 'PERCENTAGE',
    max_discount DECIMAL(10,2) NULL,
    min_sub_total DECIMAL(10,2) NULL,
    max_sub_total DECIMAL(10,2) NULL,
    count INT DEFAULT 0,
    max_count INT NULL,
    max_count_per_user INT NULL,
    restaurant_id INT NULL,
    user_type VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS coupon_restaurant (
    coupon_id INT UNSIGNED NOT NULL,
    restaurant_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (coupon_id, restaurant_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS ratings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id INT UNSIGNED NULL,
    user_id INT UNSIGNED NULL,
    restaurant_id INT UNSIGNED NULL,
    delivery_id INT NULL,
    rating_store DECIMAL(3,1) NULL,
    rating_delivery DECIMAL(3,1) NULL,
    review_store TEXT NULL,
    review_delivery TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_favorite_stores (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    restaurant_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY user_favorite_stores_unique (user_id, restaurant_id),
    KEY user_favorite_stores_restaurant (restaurant_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS pages (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    body LONGTEXT NULL,
    slug VARCHAR(255) NULL,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS translations (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    language_name VARCHAR(255) NOT NULL,
    language_code VARCHAR(255) NOT NULL,
    is_default TINYINT(1) DEFAULT 0,
    is_active TINYINT(1) DEFAULT 1,
    translation_data LONGTEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS push_tokens (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NULL,
    token TEXT NULL,
    device_type VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS sms_otps (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    phone VARCHAR(255) NOT NULL,
    otp VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY sms_otps_phone_unique (phone)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS password_reset_otps (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    otp VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY password_reset_otps_email_unique (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurant_categories (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    image VARCHAR(255) NULL,
    order_column INT DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurant_category_restaurant (
    restaurant_category_id INT UNSIGNED NOT NULL,
    restaurant_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (restaurant_category_id, restaurant_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurant_category_sliders (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_category_id INT UNSIGNED NULL,
    image VARCHAR(255) NULL,
    order_column INT DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS delivery_guy_details (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    vehicle_number VARCHAR(255) NULL,
    vehicle_type VARCHAR(255) NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    heading DECIMAL(5,2) NULL,
    is_available TINYINT(1) DEFAULT 1,
    status VARCHAR(255) NULL,
    commission_rate DECIMAL(5,2) DEFAULT 0,
    tip_commission_rate DECIMAL(5,2) DEFAULT 0,
    max_accept_delivery_limit INT DEFAULT 1,
    cash_limit DECIMAL(10,2) NULL,
    is_sms_notifiable TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS accept_deliveries (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS delivery_earnings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NULL,
    order_id INT UNSIGNED NULL,
    amount DECIMAL(10,2) NULL,
    commission_type VARCHAR(50) NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS popular_geo_places (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    latitude DECIMAL(10,8) NULL,
    longitude DECIMAL(11,8) NULL,
    is_default TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS wallets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    holder_type VARCHAR(255) NOT NULL,
    holder_id INT UNSIGNED NOT NULL,
    balance DECIMAL(64,2) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX wallets_holder_type_holder_id_index (holder_type, holder_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS transactions (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    payable_type VARCHAR(255) NOT NULL,
    payable_id INT UNSIGNED NOT NULL,
    wallet_id INT UNSIGNED NOT NULL,
    type VARCHAR(255) NOT NULL,
    amount DECIMAL(64,2) NOT NULL,
    confirmed TINYINT(1) DEFAULT 1,
    meta TEXT NULL,
    uuid VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS payment_gateways (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    title VARCHAR(255) NULL,
    is_active TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS payment_gateway_secrets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    gateway_id INT UNSIGNED NOT NULL,
    \`key\` VARCHAR(64) NOT NULL,
    value_encrypted TEXT NOT NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY payment_gateway_secrets_gateway_key_unique (gateway_id, \`key\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS payment_gateway_restaurant (
    payment_gateway_id INT UNSIGNED NOT NULL,
    restaurant_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (payment_gateway_id, restaurant_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS user_restaurant (
    user_id INT UNSIGNED NOT NULL,
    restaurant_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id, restaurant_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurant_earnings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT UNSIGNED NOT NULL,
    order_id INT UNSIGNED NULL,
    total DECIMAL(10,2) NOT NULL,
    commission DECIMAL(10,2) DEFAULT 0,
    restaurant_earning DECIMAL(10,2) DEFAULT 0,
    restaurant_payout_id INT NULL,
    zone_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurant_payouts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT UNSIGNED NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    is_paid TINYINT(1) DEFAULT 0,
    zone_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS store_payout_details (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT UNSIGNED NOT NULL,
    bank_name VARCHAR(255) NULL,
    account_name VARCHAR(255) NULL,
    account_number VARCHAR(255) NULL,
    ifsc_code VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS zones (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    coordinates TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS slides (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NULL,
    image VARCHAR(255) NULL,
    url VARCHAR(255) NULL,
    sort_position INT DEFAULT 0,
    location_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS alerts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NULL,
    body TEXT NULL,
    is_active TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS modules (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    short_name VARCHAR(255) NULL,
    code VARCHAR(255) NULL,
    is_enabled TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS favorites (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    favoriteable_type VARCHAR(255) NOT NULL,
    favoriteable_id INT UNSIGNED NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX favorites_user_id_index (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id CHAR(36) NOT NULL,
    type VARCHAR(255) NOT NULL,
    notifiable_type VARCHAR(255) NOT NULL,
    notifiable_id INT UNSIGNED NOT NULL,
    data TEXT NOT NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    PRIMARY KEY (id),
    INDEX notifications_notifiable_type_notifiable_id_index (notifiable_type, notifiable_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS delivery_collections (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NULL,
    amount DECIMAL(10,2) DEFAULT 0,
    zone_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS delivery_collection_logs (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    delivery_collection_id INT UNSIGNED NULL,
    user_id INT UNSIGNED NULL,
    order_id INT UNSIGNED NULL,
    amount DECIMAL(10,2) DEFAULT 0,
    zone_id INT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS sms_gateways (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    is_active TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS todo_notes (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    note TEXT NULL,
    is_done TINYINT(1) DEFAULT 0,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS razorpay_data (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id INT UNSIGNED NULL,
    razorpay_order_id VARCHAR(255) NULL,
    razorpay_payment_id VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS activity_log (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    log_name VARCHAR(255) NULL,
    description TEXT NOT NULL,
    subject_type VARCHAR(255) NULL,
    subject_id INT UNSIGNED NULL,
    causer_type VARCHAR(255) NULL,
    causer_id INT UNSIGNED NULL,
    properties TEXT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX activity_log_log_name_index (log_name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Spatie permissions
  `CREATE TABLE IF NOT EXISTS permissions (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    guard_name VARCHAR(255) NOT NULL,
    readable_name VARCHAR(255) NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY permissions_name_guard_name_unique (name, guard_name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS roles (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    guard_name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY roles_name_guard_name_unique (name, guard_name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS model_has_permissions (
    permission_id INT UNSIGNED NOT NULL,
    model_type VARCHAR(255) NOT NULL,
    model_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (permission_id, model_id, model_type)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS model_has_roles (
    role_id INT UNSIGNED NOT NULL,
    model_type VARCHAR(255) NOT NULL,
    model_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (role_id, model_id, model_type)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS role_has_permissions (
    permission_id INT UNSIGNED NOT NULL,
    role_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (permission_id, role_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS restaurant_user (
    restaurant_id INT UNSIGNED,
    user_id INT UNSIGNED
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS delivery_ignored_orders (
    user_id INT UNSIGNED,
    order_id INT UNSIGNED
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS chats (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    order_id INT UNSIGNED,
    sender_id INT UNSIGNED,
    message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `CREATE TABLE IF NOT EXISTS business_types (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY business_types_name_unique (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  `INSERT IGNORE INTO business_types (name, is_active) VALUES
    ('Restaurante', 1),
    ('Farmacia', 1),
    ('Tienda', 1),
    ('Licorería', 1),
    ('Ferretería', 1),
    ('Panadería', 1)`,

  // Cierres de caja: el repartidor entrega a la plataforma el efectivo cobrado
  `CREATE TABLE IF NOT EXISTS cash_collections (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    delivery_guy_id INT UNSIGNED NOT NULL,
    expected_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    received_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    difference DECIMAL(10,2) NOT NULL DEFAULT 0,
    note VARCHAR(500) NULL,
    created_by INT UNSIGNED NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    KEY cash_collections_delivery_guy_idx (delivery_guy_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Liquidaciones de ganancias del repartidor (pago registrado por el admin)
  `CREATE TABLE IF NOT EXISTS delivery_payouts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    delivery_guy_id INT UNSIGNED NOT NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    reference VARCHAR(255) NULL,
    note VARCHAR(500) NULL,
    created_by INT UNSIGNED NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    KEY delivery_payouts_delivery_guy_idx (delivery_guy_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Lo que le corresponde a cada tienda por pedido entregado (subtotal - comisión - cupón de la tienda)
  `CREATE TABLE IF NOT EXISTS store_earnings (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT UNSIGNED NOT NULL,
    order_id INT UNSIGNED NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
    commission_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    coupon_absorbed_by VARCHAR(20) NOT NULL DEFAULT 'platform',
    coupon_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    net_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    kind VARCHAR(30) NOT NULL DEFAULT 'sale',
    payout_id INT UNSIGNED NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY store_earnings_order_id_unique (order_id),
    KEY store_earnings_restaurant_payout_idx (restaurant_id, payout_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Solicitudes de pago de las tiendas y su depósito (status: requested | paid | rejected)
  `CREATE TABLE IF NOT EXISTS store_payouts (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT UNSIGNED NOT NULL,
    user_id INT UNSIGNED NULL,
    amount DECIMAL(10,2) NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'requested',
    notes TEXT NULL,
    reference VARCHAR(255) NULL,
    paid_at DATETIME NULL,
    paid_amount DECIMAL(10,2) NULL,
    difference DECIMAL(10,2) NULL,
    paid_by INT UNSIGNED NULL,
    created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
    KEY store_payouts_restaurant_status_idx (restaurant_id, status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

  // Seeds con WHERE NOT EXISTS: roles/settings/translations del instalador no tienen UNIQUE y INSERT IGNORE duplicaba filas
  `INSERT INTO roles (name, guard_name, created_at, updated_at)
    SELECT s.name, 'web', NOW(), NOW() FROM (
      SELECT 'Admin' AS name UNION ALL SELECT 'Customer' UNION ALL SELECT 'Store Owner' UNION ALL SELECT 'Delivery Guy'
    ) s WHERE NOT EXISTS (SELECT 1 FROM roles r WHERE r.name = s.name)`,

  `INSERT INTO settings (\`key\`, \`value\`, created_at, updated_at)
    SELECT s.k, s.v, NOW(), NOW() FROM (
      SELECT 'taxApplicable' AS k, 'false' AS v
      UNION ALL SELECT 'taxPercentage', '0'
      UNION ALL SELECT 'enablePushNotificationOrders', 'false'
      UNION ALL SELECT 'randomizeStores', 'false'
      UNION ALL SELECT 'sortDeliveryStoresByDistance', 'false'
      UNION ALL SELECT 'sortSelfpickupStoresByDistance', 'false'
      UNION ALL SELECT 'showInActiveItemsToo', 'false'
      UNION ALL SELECT 'enGDMA', 'false'
      UNION ALL SELECT 'enDelChrRnd', 'false'
      UNION ALL SELECT 'smsRestaurantNotify', 'false'
      UNION ALL SELECT 'currencySymbol', '$'
      UNION ALL SELECT 'currencyFormat', '$'
      UNION ALL SELECT 'currencySymbolAlign', 'left'
      UNION ALL SELECT 'deliveryRadius', '10'
      UNION ALL SELECT 'enableDeliveryPin', 'false'
      UNION ALL SELECT 'uploadImageQuality', '75'
      UNION ALL SELECT 'googleApiKey', ''
    ) s WHERE NOT EXISTS (SELECT 1 FROM settings x WHERE x.\`key\` = s.k)`,

  `UPDATE translations SET is_default = 0
    WHERE is_default = 1 AND (SELECT c FROM (SELECT COUNT(*) AS c FROM translations WHERE language_code = 'es') t) = 0`,

  `INSERT INTO translations (language_name, language_code, is_default, is_active, translation_data, created_at, updated_at)
    SELECT 'Español', 'es', 1, 1, '${ES_TRANSLATION_SQL}', NOW(), NOW() FROM DUAL
    WHERE NOT EXISTS (SELECT 1 FROM translations WHERE language_code = 'es')`,

  `UPDATE translations SET is_default = 1
    WHERE language_code = 'es' AND (SELECT c FROM (SELECT COUNT(*) AS c FROM translations WHERE is_default = 1) t) = 0
    ORDER BY id LIMIT 1`,

  `INSERT INTO translations (language_name, language_code, is_default, is_active, translation_data, created_at, updated_at)
    SELECT 'English', 'en', 1, 1, '{"orderPaymentWalletComment":"Payment for order ","orderPartialPaymentWalletComment":"Partial payment for order ","orderRefundWalletComment":"Refund for order ","orderPartialRefundWalletComment":"Partial refund for order "}', NOW(), NOW() FROM DUAL
    WHERE NOT EXISTS (SELECT 1 FROM translations WHERE language_code = 'en' OR is_default = 1)`,

  // Seed: Mercado Pago inactivo hasta que el admin guarde sus credenciales
  `INSERT INTO payment_gateways (name, title, is_active, created_at, updated_at)
    SELECT 'MERCADOPAGO', 'Mercado Pago', 0, NOW(), NOW() FROM DUAL
    WHERE NOT EXISTS (SELECT 1 FROM payment_gateways WHERE UPPER(TRIM(name)) = 'MERCADOPAGO')`,

  `INSERT INTO payment_gateways (name, is_active, created_at, updated_at)
    SELECT 'COD', 1, NOW(), NOW() FROM DUAL
    WHERE NOT EXISTS (SELECT 1 FROM payment_gateways WHERE UPPER(TRIM(name)) = 'COD')`,
];

const columns = [
  { table: 'users', column: 'pin_code', ddl: 'ALTER TABLE users ADD COLUMN pin_code VARCHAR(50) NULL' },
  { table: 'restaurants', column: 'business_type_id', ddl: 'ALTER TABLE restaurants ADD COLUMN business_type_id INT UNSIGNED NULL' },
  { table: 'restaurants', column: 'is_pureveg', ddl: 'ALTER TABLE restaurants ADD COLUMN is_pureveg TINYINT(1) DEFAULT 0' },
  { table: 'restaurants', column: 'is_schedulable', ddl: 'ALTER TABLE restaurants ADD COLUMN is_schedulable TINYINT(1) DEFAULT 0' },
  { table: 'restaurants', column: 'schedule_data', ddl: 'ALTER TABLE restaurants ADD COLUMN schedule_data TEXT NULL' },
  { table: 'restaurants', column: 'manual_status', ddl: 'ALTER TABLE restaurants ADD COLUMN manual_status TINYINT NULL' },
  { table: 'restaurants', column: 'manual_status_at', ddl: 'ALTER TABLE restaurants ADD COLUMN manual_status_at DATETIME NULL' },
  { table: 'restaurants', column: 'is_sms_notifiable', ddl: 'ALTER TABLE restaurants ADD COLUMN is_sms_notifiable TINYINT(1) DEFAULT 0' },
  { table: 'restaurants', column: 'custom_featured_name', ddl: 'ALTER TABLE restaurants ADD COLUMN custom_featured_name VARCHAR(255) NULL' },
  { table: 'restaurants', column: 'custom_message_on_list', ddl: 'ALTER TABLE restaurants ADD COLUMN custom_message_on_list TEXT NULL' },
  // belongsToMany por string: Sequelize selecciona los timestamps de la tabla puente
  { table: 'restaurant_category_restaurant', column: 'created_at', ddl: 'ALTER TABLE restaurant_category_restaurant ADD COLUMN created_at TIMESTAMP NULL' },
  { table: 'restaurant_category_restaurant', column: 'updated_at', ddl: 'ALTER TABLE restaurant_category_restaurant ADD COLUMN updated_at TIMESTAMP NULL' },
  { table: 'popular_geo_places', column: 'is_default', ddl: 'ALTER TABLE popular_geo_places ADD COLUMN is_default TINYINT(1) DEFAULT 0' },
  { table: 'popular_geo_places', column: 'is_active', ddl: 'ALTER TABLE popular_geo_places ADD COLUMN is_active TINYINT(1) DEFAULT 1' },
  { table: 'addon_categories', column: 'type', ddl: "ALTER TABLE addon_categories ADD COLUMN type ENUM('SINGLE','MULTIPLE') DEFAULT 'SINGLE'" },
  { table: 'delivery_guy_details', column: 'commission_type', ddl: "ALTER TABLE delivery_guy_details ADD COLUMN commission_type ENUM('fixed','percentage','dynamic') DEFAULT 'fixed'" },
  { table: 'delivery_guy_details', column: 'percentage_base', ddl: "ALTER TABLE delivery_guy_details ADD COLUMN percentage_base ENUM('total','delivery_charge') DEFAULT 'total'" },
  { table: 'delivery_guy_details', column: 'dynamic_base_distance', ddl: 'ALTER TABLE delivery_guy_details ADD COLUMN dynamic_base_distance DECIMAL(8,2) DEFAULT 0' },
  { table: 'delivery_guy_details', column: 'dynamic_base_price', ddl: 'ALTER TABLE delivery_guy_details ADD COLUMN dynamic_base_price DECIMAL(10,2) DEFAULT 0' },
  { table: 'delivery_guy_details', column: 'dynamic_price_per_km', ddl: 'ALTER TABLE delivery_guy_details ADD COLUMN dynamic_price_per_km DECIMAL(10,2) DEFAULT 0' },
  { table: 'delivery_guy_details', column: 'fixed_commission', ddl: 'ALTER TABLE delivery_guy_details ADD COLUMN fixed_commission DECIMAL(10,2) DEFAULT 0' },
  { table: 'restaurants', column: 'prep_minutes', ddl: 'ALTER TABLE restaurants ADD COLUMN prep_minutes INT NULL DEFAULT 20' },
  { table: 'promo_sliders', column: 'image', ddl: 'ALTER TABLE promo_sliders ADD COLUMN image VARCHAR(255) NULL' },
  { table: 'promo_sliders', column: 'url', ddl: 'ALTER TABLE promo_sliders ADD COLUMN url VARCHAR(255) NULL' },
  // INT UNSIGNED como promo_sliders.id (la FK exige el mismo tipo); un solo ALTER, de modo que columna, índice y FK se aplican juntos o ninguno
  { table: 'slides', column: 'promo_slider_id', ddl: 'ALTER TABLE slides ADD COLUMN promo_slider_id INT UNSIGNED NULL, ADD INDEX slides_promo_slider_idx (promo_slider_id), ADD CONSTRAINT slides_promo_slider_fk FOREIGN KEY (promo_slider_id) REFERENCES promo_sliders (id) ON DELETE CASCADE' },
  { table: 'ratings', column: 'reply', ddl: 'ALTER TABLE ratings ADD COLUMN reply TEXT NULL' },
  { table: 'payment_gateways', column: 'account_number', ddl: 'ALTER TABLE payment_gateways ADD COLUMN account_number VARCHAR(255) NULL' },
  { table: 'payment_gateways', column: 'phone_number', ddl: 'ALTER TABLE payment_gateways ADD COLUMN phone_number VARCHAR(255) NULL' },
  { table: 'orders', column: 'ready_at', ddl: 'ALTER TABLE orders ADD COLUMN ready_at DATETIME NULL' },
  { table: 'orders', column: 'cash_collection_id', ddl: 'ALTER TABLE orders ADD COLUMN cash_collection_id INT UNSIGNED NULL, ADD INDEX orders_cash_collection_idx (cash_collection_id)' },
  { table: 'delivery_earnings', column: 'payout_id', ddl: 'ALTER TABLE delivery_earnings ADD COLUMN payout_id INT UNSIGNED NULL, ADD INDEX delivery_earnings_payout_idx (payout_id)' },
  { table: 'delivery_earnings', column: 'tip_amount', ddl: 'ALTER TABLE delivery_earnings ADD COLUMN tip_amount DECIMAL(10,2) NOT NULL DEFAULT 0' },
  // kind: 'sale' (liquidación normal) | 'cash_pickup_commission' (comisión adeudada por recojo pagado en efectivo, net_amount negativo)
  { table: 'store_earnings', column: 'kind', ddl: "ALTER TABLE store_earnings ADD COLUMN kind VARCHAR(30) NOT NULL DEFAULT 'sale'" },
  // store_payouts puede existir ya (instalador/Laravel) con otras columnas: se completan sin tocar datos
  { table: 'store_payouts', column: 'amount', ddl: 'ALTER TABLE store_payouts ADD COLUMN amount DECIMAL(10,2) NOT NULL DEFAULT 0' },
  { table: 'store_payouts', column: 'status', ddl: "ALTER TABLE store_payouts ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'requested'" },
  { table: 'store_payouts', column: 'user_id', ddl: 'ALTER TABLE store_payouts ADD COLUMN user_id INT UNSIGNED NULL' },
  { table: 'store_payouts', column: 'notes', ddl: 'ALTER TABLE store_payouts ADD COLUMN notes TEXT NULL' },
  { table: 'store_payouts', column: 'reference', ddl: 'ALTER TABLE store_payouts ADD COLUMN reference VARCHAR(255) NULL' },
  { table: 'store_payouts', column: 'paid_at', ddl: 'ALTER TABLE store_payouts ADD COLUMN paid_at DATETIME NULL' },
  { table: 'store_payouts', column: 'paid_amount', ddl: 'ALTER TABLE store_payouts ADD COLUMN paid_amount DECIMAL(10,2) NULL' },
  { table: 'store_payouts', column: 'difference', ddl: 'ALTER TABLE store_payouts ADD COLUMN difference DECIMAL(10,2) NULL' },
  { table: 'store_payouts', column: 'paid_by', ddl: 'ALTER TABLE store_payouts ADD COLUMN paid_by INT UNSIGNED NULL' },
  { table: 'store_payouts', column: 'created_at', ddl: 'ALTER TABLE store_payouts ADD COLUMN created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP' },
  { table: 'store_payouts', column: 'updated_at', ddl: 'ALTER TABLE store_payouts ADD COLUMN updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP' },
  { table: 'restaurant_categories', column: 'is_active', ddl: 'ALTER TABLE restaurant_categories ADD COLUMN is_active TINYINT(1) DEFAULT 1' },
  // categoría a la que se agrupa el slider (restaurant_categories.id, INT UNSIGNED); NULL = sin categoría
  { table: 'promo_sliders', column: 'restaurant_category_id', ddl: 'ALTER TABLE promo_sliders ADD COLUMN restaurant_category_id INT UNSIGNED NULL, ADD INDEX promo_sliders_category_idx (restaurant_category_id)' },
];

const uniques = [
  { table: 'ratings', index: 'ratings_order_id_unique' },
  { table: 'accept_deliveries', index: 'accept_deliveries_order_id_unique' },
  { table: 'delivery_earnings', index: 'delivery_earnings_order_id_unique' },
];

const indexes = [
  { table: 'orders', index: 'idx_orders_restaurant', cols: 'restaurant_id' },
  { table: 'orders', index: 'idx_orders_user', cols: 'user_id' },
  { table: 'orders', index: 'idx_orders_status', cols: 'orderstatus_id' },
  { table: 'orders', index: 'idx_orders_created', cols: 'created_at' },
  { table: 'orderitems', index: 'idx_orderitems_order', cols: 'order_id' },
  { table: 'accept_deliveries', index: 'idx_accept_deliveries_order', cols: 'order_id' },
  { table: 'model_has_roles', index: 'idx_model_has_roles_model', cols: 'model_id' },
  { table: 'delivery_earnings', index: 'idx_delivery_earnings_user', cols: 'user_id' },
];

async function columnExists(table, column) {
  const [rows] = await sequelize.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1',
    { replacements: [table, column] }
  );
  return rows.length > 0;
}

async function indexExists(table, index) {
  const [rows] = await sequelize.query(
    'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1',
    { replacements: [table, index] }
  );
  return rows.length > 0;
}

async function run() {
  let ok = 0, skipped = 0, fail = 0;

  for (const sql of tables) {
    try {
      await sequelize.query(sql);
      ok++;
    } catch (err) {
      console.error('Error en:', sql.substring(0, 60), '\n  ->', err.message);
      fail++;
    }
  }

  for (const c of columns) {
    try {
      if (await columnExists(c.table, c.column)) {
        console.log(`OMITIDO: ${c.table}.${c.column} ya existe`);
        skipped++;
      } else {
        await sequelize.query(c.ddl);
        console.log(`APLICADO: columna ${c.table}.${c.column}`);
        ok++;
      }
    } catch (err) {
      console.error(`Error columna ${c.table}.${c.column}:`, err.message);
      fail++;
    }
  }

  // store_payouts.status viene como ENUM('pending','approved','rejected') del instalador: pasa a VARCHAR conservando valores
  try {
    const [st] = await sequelize.query(
      "SELECT DATA_TYPE AS dt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'store_payouts' AND COLUMN_NAME = 'status' LIMIT 1"
    );
    if (st.length && String(st[0].dt).toLowerCase() === 'enum') {
      await sequelize.query("ALTER TABLE store_payouts MODIFY COLUMN status VARCHAR(20) NOT NULL DEFAULT 'requested'");
      console.log('APLICADO: store_payouts.status de ENUM a VARCHAR(20)');
      ok++;
    } else if (st.length && !['varchar', 'char'].includes(String(st[0].dt).toLowerCase())) {
      console.warn(`AVISO: store_payouts.status es ${st[0].dt}; convertir a VARCHAR(20) a mano.`);
      skipped++;
    } else {
      console.log('OMITIDO: store_payouts.status ya es VARCHAR');
      skipped++;
    }
  } catch (err) {
    console.error('Error store_payouts.status:', err.message);
    fail++;
  }

  // Legacy: el instalador usaba status 'approved'; en el nuevo flujo equivale a 'paid'. Idempotente (solo toca filas
  // 'approved'), sin DELETE. Solo si status ya es VARCHAR (con ENUM 'paid' no sería un valor válido). A esas filas se
  // les completa paid_amount con amount si estaba vacío, para que el "pagado" de la tienda no quede en 0.
  try {
    const [st2] = await sequelize.query(
      "SELECT DATA_TYPE AS dt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'store_payouts' AND COLUMN_NAME = 'status' LIMIT 1"
    );
    if (st2.length && ['varchar', 'char'].includes(String(st2[0].dt).toLowerCase())) {
      const hasPaidAmount = await columnExists('store_payouts', 'paid_amount');
      const [, affected] = await sequelize.query(
        hasPaidAmount
          ? "UPDATE store_payouts SET status = 'paid', paid_amount = COALESCE(paid_amount, amount) WHERE status = 'approved'"
          : "UPDATE store_payouts SET status = 'paid' WHERE status = 'approved'"
      );
      console.log(`APLICADO: store_payouts 'approved' -> 'paid' (${Number(affected) || 0} filas)`);
      ok++;
    } else {
      console.log("OMITIDO: store_payouts.status no existe o no es VARCHAR; sin mapeo 'approved' -> 'paid'");
      skipped++;
    }
  } catch (err) {
    console.error("Error mapeo store_payouts 'approved' -> 'paid':", err.message);
    fail++;
  }

  for (const u of uniques) {
    try {
      if (await indexExists(u.table, u.index)) {
        console.log(`OMITIDO: UNIQUE ${u.index} ya existe`);
        skipped++;
        continue;
      }
      const [dups] = await sequelize.query(
        `SELECT order_id, COUNT(*) AS cnt FROM \`${u.table}\` WHERE order_id IS NOT NULL GROUP BY order_id HAVING COUNT(*) > 1`
      );
      if (dups.length > 0) {
        const ids = dups.map((d) => d.order_id).join(', ');
        console.warn(`AVISO: ${u.table} tiene order_id duplicados (${dups.length}): ${ids}. UNIQUE ${u.index} NO creado; depurar a mano y volver a correr.`);
        skipped++;
        continue;
      }
      await sequelize.query(`ALTER TABLE \`${u.table}\` ADD UNIQUE KEY \`${u.index}\` (order_id)`);
      console.log(`APLICADO: UNIQUE ${u.index} en ${u.table}(order_id)`);
      ok++;
    } catch (err) {
      console.error(`Error UNIQUE ${u.index}:`, err.message);
      fail++;
    }
  }

  for (const ix of indexes) {
    try {
      if (await indexExists(ix.table, ix.index)) {
        skipped++;
        continue;
      }
      await sequelize.query(`ALTER TABLE \`${ix.table}\` ADD INDEX \`${ix.index}\` (${ix.cols})`);
      console.log(`APLICADO: INDEX ${ix.index} en ${ix.table}(${ix.cols})`);
      ok++;
    } catch (err) {
      console.error(`Error INDEX ${ix.index}:`, err.message);
      fail++;
    }
  }

  console.log(`\nMigración completada: ${ok} aplicadas | ${skipped} omitidas | ${fail} errores`);
  return fail;
}

module.exports = { run };

if (require.main === module) {
  run()
    .then(async (fail) => {
      await sequelize.close();
      process.exitCode = fail > 0 ? 1 : 0;
    })
    .catch(async (err) => {
      console.error('Migración abortada:', err.message);
      try { await sequelize.close(); } catch (e) {}
      process.exitCode = 1;
    });
}
