/**
 * Database Schema for Offline-First Mobile App
 * Uses SQLite for local storage with sync capabilities
 */

export interface DatabaseSchema {
  // Products table for offline catalog
  products: {
    id: string;
    name: string;
    sku: string;
    description: string;
    hsn_code: string;
    unit: string;
    mrp: number;
    retail_price: number;
    wholesale_price: number;
    distributor_price: number;
    stock_quantity: number;
    image_url: string | null;
    category: string;
    is_active: boolean;
    last_synced: string;
  };

  // Customers table for offline access
  customers: {
    id: string;
    name: string;
    type: 'B2B' | 'B2C';
    gstin: string | null;
    phone: string;
    email: string | null;
    address: string;
    city: string;
    state: string;
    pincode: string;
    credit_limit: number;
    outstanding_balance: number;
    price_list_id: string | null;
    latitude: number | null;
    longitude: number | null;
    last_synced: string;
  };

  // Orders table for offline order creation
  orders: {
    id: string;
    customer_id: string;
    order_number: string;
    order_date: string;
    total_amount: number;
    tax_amount: number;
    discount_amount: number;
    status: 'draft' | 'pending_sync' | 'synced' | 'failed';
    sales_rep_id: string;
    notes: string | null;
    created_at: string;
    synced_at: string | null;
    sync_error: string | null;
  };

  // Order items
  order_items: {
    id: string;
    order_id: string;
    product_id: string;
    quantity: number;
    unit_price: number;
    discount_percentage: number;
    tax_rate: number;
    line_total: number;
  };

  // Visit logs for GPS check-in/check-out
  visits: {
    id: string;
    customer_id: string;
    sales_rep_id: string;
    check_in_time: string;
    check_out_time: string | null;
    check_in_latitude: number;
    check_in_longitude: number;
    check_out_latitude: number | null;
    check_out_longitude: number | null;
    purpose: string;
    notes: string | null;
    status: 'in_progress' | 'completed' | 'pending_sync' | 'synced';
    synced_at: string | null;
  };

  // Photos captured during visits
  photos: {
    id: string;
    type: 'customer' | 'shop' | 'order' | 'product' | 'delivery';
    related_id: string; // customer_id, order_id, etc.
    uri: string;
    local_path: string;
    timestamp: string;
    latitude: number | null;
    longitude: number | null;
    notes: string | null;
    sync_status: 'pending' | 'synced' | 'failed';
  };

  // Sync queue for tracking pending syncs
  sync_queue: {
    id: string;
    entity_type: 'order' | 'visit' | 'photo';
    entity_id: string;
    action: 'create' | 'update' | 'delete';
    payload: string; // JSON string
    retry_count: number;
    last_attempt: string | null;
    error_message: string | null;
    created_at: string;
  };

  // Price lists for customer-specific pricing
  price_lists: {
    id: string;
    name: string;
    effective_from: string;
    effective_to: string | null;
    last_synced: string;
  };

  // Product prices per price list
  product_prices: {
    product_id: string;
    price_list_id: string;
    price: number;
    min_quantity: number;
  };

  // Schemes for promotional discounts
  schemes: {
    id: string;
    name: string;
    type: 'flat_discount' | 'percentage' | 'buy_x_get_y' | 'volume_slab';
    start_date: string;
    end_date: string;
    rules: string; // JSON string
    is_active: boolean;
    last_synced: string;
  };

  // Delivery notifications for real-time updates
  delivery_notifications: {
    id: string;
    order_id: string;
    status: 'dispatched' | 'in_transit' | 'nearby' | 'delivered' | 'failed';
    message: string;
    estimated_delivery_time: string | null;
    current_lat: number | null;
    current_lng: number | null;
    sent_at: string;
    notification_type: 'sms' | 'whatsapp' | 'both' | 'none';
    delivery_confirmed: boolean;
  };
}

// SQL statements for table creation
export const CREATE_TABLES_SQL = `
  -- Products table
  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    description TEXT,
    hsn_code TEXT,
    unit TEXT NOT NULL,
    mrp REAL NOT NULL,
    retail_price REAL NOT NULL,
    wholesale_price REAL NOT NULL,
    distributor_price REAL NOT NULL,
    stock_quantity INTEGER DEFAULT 0,
    image_url TEXT,
    category TEXT,
    is_active INTEGER DEFAULT 1,
    last_synced TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
  CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);

  -- Customers table
  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('B2B', 'B2C')),
    gstin TEXT,
    phone TEXT NOT NULL,
    email TEXT,
    address TEXT NOT NULL,
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    pincode TEXT NOT NULL,
    credit_limit REAL DEFAULT 0,
    outstanding_balance REAL DEFAULT 0,
    price_list_id TEXT,
    latitude REAL,
    longitude REAL,
    last_synced TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
  CREATE INDEX IF NOT EXISTS idx_customers_gstin ON customers(gstin);

  -- Orders table
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    order_number TEXT NOT NULL UNIQUE,
    order_date TEXT NOT NULL,
    total_amount REAL NOT NULL,
    tax_amount REAL NOT NULL,
    discount_amount REAL DEFAULT 0,
    status TEXT NOT NULL CHECK(status IN ('draft', 'pending_sync', 'synced', 'failed')),
    sales_rep_id TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL,
    synced_at TEXT,
    sync_error TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
  CREATE INDEX IF NOT EXISTS idx_orders_date ON orders(order_date);

  -- Order items table
  CREATE TABLE IF NOT EXISTS order_items (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    discount_percentage REAL DEFAULT 0,
    tax_rate REAL NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id)
  );

  CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

  -- Visits table
  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    sales_rep_id TEXT NOT NULL,
    check_in_time TEXT NOT NULL,
    check_out_time TEXT,
    check_in_latitude REAL NOT NULL,
    check_in_longitude REAL NOT NULL,
    check_out_latitude REAL,
    check_out_longitude REAL,
    purpose TEXT NOT NULL,
    notes TEXT,
    status TEXT NOT NULL CHECK(status IN ('in_progress', 'completed', 'pending_sync', 'synced')),
    synced_at TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  CREATE INDEX IF NOT EXISTS idx_visits_customer ON visits(customer_id);
  CREATE INDEX IF NOT EXISTS idx_visits_status ON visits(status);

  -- Photos table
  CREATE TABLE IF NOT EXISTS photos (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK(type IN ('customer', 'shop', 'order', 'product', 'delivery')),
    related_id TEXT NOT NULL,
    uri TEXT NOT NULL,
    local_path TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    notes TEXT,
    sync_status TEXT NOT NULL CHECK(sync_status IN ('pending', 'synced', 'failed')) DEFAULT 'pending'
  );

  CREATE INDEX IF NOT EXISTS idx_photos_type_related ON photos(type, related_id);
  CREATE INDEX IF NOT EXISTS idx_photos_sync_status ON photos(sync_status);

  -- Sync queue table
  CREATE TABLE IF NOT EXISTS sync_queue (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL CHECK(entity_type IN ('order', 'visit', 'photo')),
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('create', 'update', 'delete')),
    payload TEXT NOT NULL,
    retry_count INTEGER DEFAULT 0,
    last_attempt TEXT,
    error_message TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sync_queue_entity ON sync_queue(entity_type, entity_id);
  CREATE INDEX IF NOT EXISTS idx_sync_queue_retry ON sync_queue(retry_count);

  -- Price lists table
  CREATE TABLE IF NOT EXISTS price_lists (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    effective_from TEXT NOT NULL,
    effective_to TEXT,
    last_synced TEXT NOT NULL
  );

  -- Product prices table
  CREATE TABLE IF NOT EXISTS product_prices (
    product_id TEXT NOT NULL,
    price_list_id TEXT NOT NULL,
    price REAL NOT NULL,
    min_quantity INTEGER DEFAULT 1,
    PRIMARY KEY (product_id, price_list_id),
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (price_list_id) REFERENCES price_lists(id)
  );

  -- Schemes table
  CREATE TABLE IF NOT EXISTS schemes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('flat_discount', 'percentage', 'buy_x_get_y', 'volume_slab')),
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    rules TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    last_synced TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_schemes_dates ON schemes(start_date, end_date);
  CREATE INDEX IF NOT EXISTS idx_schemes_active ON schemes(is_active);

  -- Sync conflicts table
  CREATE TABLE IF NOT EXISTS sync_conflicts (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    local_data TEXT NOT NULL,
    server_data TEXT NOT NULL,
    conflict_type TEXT NOT NULL CHECK(conflict_type IN ('update', 'delete')),
    resolved INTEGER DEFAULT 0,
    resolved_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sync_conflicts_resolved ON sync_conflicts(resolved, created_at);
  CREATE INDEX IF NOT EXISTS idx_sync_conflicts_entity ON sync_conflicts(entity_type, entity_id);

  -- Delivery notifications table
  CREATE TABLE IF NOT EXISTS delivery_notifications (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('dispatched', 'in_transit', 'nearby', 'delivered', 'failed')),
    message TEXT NOT NULL,
    estimated_delivery_time TEXT,
    current_lat REAL,
    current_lng REAL,
    sent_at TEXT NOT NULL,
    notification_type TEXT NOT NULL CHECK(notification_type IN ('sms', 'whatsapp', 'both', 'none')),
    delivery_confirmed INTEGER DEFAULT 0,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  );

  CREATE INDEX IF NOT EXISTS idx_delivery_notifications_order ON delivery_notifications(order_id);
  CREATE INDEX IF NOT EXISTS idx_delivery_notifications_status ON delivery_notifications(status);
  CREATE INDEX IF NOT EXISTS idx_delivery_notifications_sent ON delivery_notifications(sent_at);

  -- Sales representatives table for manager analytics
  CREATE TABLE IF NOT EXISTS sales_reps (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT NOT NULL,
    territory TEXT,
    is_active INTEGER DEFAULT 1,
    last_synced TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sales_reps_active ON sales_reps(is_active);

  -- Customer ledgers for collection tracking
  CREATE TABLE IF NOT EXISTS customer_ledgers (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    invoice_id TEXT,
    outstanding_amount REAL NOT NULL,
    due_date TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  CREATE INDEX IF NOT EXISTS idx_customer_ledgers_customer ON customer_ledgers(customer_id);
  CREATE INDEX IF NOT EXISTS idx_customer_ledgers_due_date ON customer_ledgers(due_date);

  -- Payments table for collection tracking
  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    invoice_id TEXT,
    amount REAL NOT NULL,
    payment_date TEXT NOT NULL,
    payment_method TEXT,
    reference_number TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(id)
  );

  CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);
  CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);

  -- Customer visits table (renamed from visits for clarity)
  CREATE TABLE IF NOT EXISTS customer_visits (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    sales_rep_id TEXT NOT NULL,
    check_in_time TEXT NOT NULL,
    check_out_time TEXT,
    check_in_latitude REAL NOT NULL,
    check_in_longitude REAL NOT NULL,
    check_out_latitude REAL,
    check_out_longitude REAL,
    purpose TEXT NOT NULL,
    notes TEXT,
    status TEXT NOT NULL CHECK(status IN ('in_progress', 'completed', 'pending_sync', 'synced')),
    synced_at TEXT,
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (sales_rep_id) REFERENCES sales_reps(id)
  );

  CREATE INDEX IF NOT EXISTS idx_customer_visits_customer ON customer_visits(customer_id);
  CREATE INDEX IF NOT EXISTS idx_customer_visits_sales_rep ON customer_visits(sales_rep_id);
  CREATE INDEX IF NOT EXISTS idx_customer_visits_status ON customer_visits(status);
  CREATE INDEX IF NOT EXISTS idx_customer_visits_check_in ON customer_visits(check_in_time);
`;
