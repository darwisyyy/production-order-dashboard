CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  passwordHash TEXT NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS production_orders (
  id INTEGER PRIMARY KEY,
  productName TEXT NOT NULL CHECK (length(trim(productName)) BETWEEN 1 AND 120),
  productSearchName TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 2147483647),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
  dueDate TEXT NOT NULL CHECK (dueDate GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  -- Seeded and pre-registration orders have no account ID and belong to the built-in manager.
  ownerId INTEGER REFERENCES accounts (id),
  orderNumber INTEGER CHECK (orderNumber > 0)
) STRICT;

CREATE TABLE IF NOT EXISTS order_id_sequence (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  lastId INTEGER NOT NULL
) STRICT;

INSERT OR IGNORE INTO order_id_sequence (singleton, lastId)
SELECT 1, COALESCE(MAX(id), 0) FROM production_orders;

CREATE TRIGGER IF NOT EXISTS advance_order_id
AFTER INSERT ON production_orders
BEGIN
  UPDATE order_id_sequence SET lastId = MAX(lastId, NEW.id) WHERE singleton = 1;
END;

CREATE TABLE IF NOT EXISTS production_order_events (
  id INTEGER PRIMARY KEY,
  orderId INTEGER NOT NULL REFERENCES production_orders (id),
  previousStatus TEXT,
  status TEXT NOT NULL,
  recordedAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE INDEX IF NOT EXISTS production_order_events_order_id
  ON production_order_events (orderId, id DESC);

CREATE TRIGGER IF NOT EXISTS record_order_creation
AFTER INSERT ON production_orders
BEGIN
  INSERT INTO production_order_events (orderId, status) VALUES (NEW.id, NEW.status);
END;

CREATE TRIGGER IF NOT EXISTS record_order_status_change
AFTER UPDATE OF status ON production_orders
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO production_order_events (orderId, previousStatus, status)
  VALUES (NEW.id, OLD.status, NEW.status);
END;
