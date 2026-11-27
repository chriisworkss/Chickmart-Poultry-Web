CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  emailVerified INTEGER NOT NULL DEFAULT 0, image TEXT, isAnonymous INTEGER DEFAULT 0,
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY, token TEXT NOT NULL UNIQUE, expiresAt INTEGER NOT NULL,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL, ipAddress TEXT, userAgent TEXT
);
CREATE INDEX sessions_user ON sessions(userId);
CREATE INDEX sessions_expiry ON sessions(expiresAt);
CREATE TABLE accounts (
  id TEXT PRIMARY KEY, accountId TEXT NOT NULL, providerId TEXT NOT NULL, password TEXT,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  accessToken TEXT, refreshToken TEXT, idToken TEXT, accessTokenExpiresAt INTEGER,
  refreshTokenExpiresAt INTEGER, scope TEXT, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL,
  UNIQUE(providerId, accountId)
);
CREATE INDEX accounts_user ON accounts(userId);
CREATE TABLE verifications (
  id TEXT PRIMARY KEY, identifier TEXT NOT NULL, value TEXT NOT NULL,
  expiresAt INTEGER NOT NULL, createdAt INTEGER, updatedAt INTEGER
);
CREATE INDEX verifications_identifier ON verifications(identifier);
CREATE TABLE administrators (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE workspaces (
  id TEXT PRIMARY KEY, owner_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('market','customer','admin')),
  expires_at INTEGER, CHECK ((mode = 'market') = (owner_id IS NULL AND expires_at IS NULL))
);
CREATE INDEX workspaces_expiry ON workspaces(expires_at);
CREATE TABLE addresses (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL, recipient TEXT NOT NULL, line TEXT NOT NULL,
  municipality TEXT NOT NULL, province TEXT NOT NULL, postal_code TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX addresses_user ON addresses(user_id);
CREATE TABLE categories (
  workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL, name TEXT NOT NULL, icon TEXT NOT NULL,
  PRIMARY KEY(workspace,id), UNIQUE(workspace,name)
);
CREATE TABLE products (
  workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL, category_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL,
  unit TEXT NOT NULL, city TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(typeof(price) = 'integer' AND price BETWEEN 1 AND 100000000),
  stock INTEGER NOT NULL DEFAULT 0 CHECK(typeof(stock) = 'integer' AND stock BETWEEN 0 AND 1000000),
  low_stock INTEGER NOT NULL DEFAULT 5 CHECK(low_stock BETWEEN 0 AND 1000000),
  featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0,1)),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(workspace,id), FOREIGN KEY(workspace,category_id) REFERENCES categories(workspace,id)
);
CREATE INDEX products_category ON products(workspace,category_id,active);
CREATE TABLE product_images (
  workspace TEXT NOT NULL, product_id TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
  path TEXT NOT NULL, alt TEXT NOT NULL,
  PRIMARY KEY(workspace,product_id,position),
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id) ON DELETE CASCADE
);
CREATE TABLE cart_items (
  workspace TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_id TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(typeof(quantity) = 'integer' AND quantity BETWEEN 1 AND 99),
  PRIMARY KEY(workspace,user_id,product_id),
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id) ON DELETE CASCADE
);
CREATE TABLE wishlists (
  workspace TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, product_id TEXT NOT NULL,
  PRIMARY KEY(workspace,user_id,product_id),
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id) ON DELETE CASCADE
);
CREATE TABLE orders (
  workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'placed' CHECK(status IN ('placed','packed','shipped','delivered','cancelled')),
  recipient TEXT NOT NULL, shipping_address TEXT NOT NULL,
  total INTEGER NOT NULL CHECK(typeof(total) = 'integer' AND total > 0),
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(workspace,id), UNIQUE(workspace,user_id,idempotency_key)
);
CREATE INDEX orders_customer ON orders(workspace,user_id,created_at DESC);
CREATE INDEX orders_date ON orders(workspace,created_at DESC);
CREATE TABLE order_items (
  workspace TEXT NOT NULL, order_id TEXT NOT NULL, product_id TEXT NOT NULL,
  name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 99),
  price INTEGER NOT NULL CHECK(price > 0), PRIMARY KEY(workspace,order_id,product_id),
  FOREIGN KEY(workspace,order_id) REFERENCES orders(workspace,id) ON DELETE CASCADE,
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id)
);
CREATE INDEX order_items_product ON order_items(workspace,product_id);
CREATE TABLE order_status_history (
  id INTEGER PRIMARY KEY, workspace TEXT NOT NULL, order_id TEXT NOT NULL, status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workspace,order_id) REFERENCES orders(workspace,id) ON DELETE CASCADE
);
CREATE INDEX order_history_order ON order_status_history(workspace,order_id,id);
CREATE TABLE inventory_movements (
  id INTEGER PRIMARY KEY, workspace TEXT NOT NULL, product_id TEXT NOT NULL,
  delta INTEGER NOT NULL CHECK(typeof(delta) = 'integer' AND delta <> 0),
  reason TEXT NOT NULL, actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id) ON DELETE CASCADE
);
CREATE INDEX movements_product ON inventory_movements(workspace,product_id,id DESC);
CREATE TABLE reviews (
  workspace TEXT NOT NULL, product_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(workspace,product_id,user_id),
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id) ON DELETE CASCADE
);
CREATE TABLE articles (
  workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT NOT NULL,
  title TEXT NOT NULL, category TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL,
  image TEXT NOT NULL, published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(workspace,id)
);
CREATE TABLE article_products (
  workspace TEXT NOT NULL, article_id TEXT NOT NULL, product_id TEXT NOT NULL,
  PRIMARY KEY(workspace,article_id,product_id),
  FOREIGN KEY(workspace,article_id) REFERENCES articles(workspace,id) ON DELETE CASCADE,
  FOREIGN KEY(workspace,product_id) REFERENCES products(workspace,id) ON DELETE CASCADE
);
CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id) ON DELETE SET NULL, action TEXT NOT NULL, target TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX audit_workspace ON audit_logs(workspace,id DESC);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, window INTEGER NOT NULL, hits INTEGER NOT NULL);
CREATE INDEX rate_expiry ON rate_limits(window);
CREATE TRIGGER inventory_apply AFTER INSERT ON inventory_movements BEGIN
  UPDATE products SET stock=stock+NEW.delta WHERE workspace=NEW.workspace AND id=NEW.product_id;
END;
CREATE TRIGGER cart_limit BEFORE INSERT ON cart_items WHEN
  NOT EXISTS (SELECT 1 FROM cart_items WHERE workspace=NEW.workspace AND user_id=NEW.user_id AND product_id=NEW.product_id)
  AND (SELECT COUNT(*) FROM cart_items WHERE workspace=NEW.workspace AND user_id=NEW.user_id) >= 30
BEGIN
  SELECT RAISE(ABORT,'cart_limit');
END;
CREATE TRIGGER order_checkout AFTER INSERT ON orders BEGIN
  SELECT RAISE(ABORT,'stock_unavailable') WHERE EXISTS (
    SELECT 1 FROM cart_items c JOIN products p ON p.workspace=c.workspace AND p.id=c.product_id
    WHERE c.workspace=NEW.workspace AND c.user_id=NEW.user_id AND (p.stock<c.quantity OR p.active=0)
  );
  INSERT INTO order_items(workspace,order_id,product_id,name,quantity,price)
    SELECT NEW.workspace,NEW.id,p.id,p.name,c.quantity,p.price FROM cart_items c
    JOIN products p ON p.workspace=c.workspace AND p.id=c.product_id
    WHERE c.workspace=NEW.workspace AND c.user_id=NEW.user_id;
  INSERT INTO inventory_movements(workspace,product_id,delta,reason,actor_id)
    SELECT workspace,product_id,-quantity,'Checkout '||NEW.id,NEW.user_id FROM order_items
    WHERE workspace=NEW.workspace AND order_id=NEW.id;
  DELETE FROM cart_items WHERE workspace=NEW.workspace AND user_id=NEW.user_id;
  INSERT INTO order_status_history(workspace,order_id,status) VALUES(NEW.workspace,NEW.id,'placed');
END;
CREATE TRIGGER order_transition BEFORE UPDATE OF status ON orders WHEN NEW.status <> OLD.status BEGIN
  SELECT RAISE(ABORT,'invalid_order_transition') WHERE NOT (
    (OLD.status='placed' AND NEW.status IN ('packed','cancelled')) OR
    (OLD.status='packed' AND NEW.status IN ('shipped','cancelled')) OR
    (OLD.status='shipped' AND NEW.status='delivered')
  );
END;
CREATE TRIGGER order_history AFTER UPDATE OF status ON orders WHEN NEW.status <> OLD.status BEGIN
  INSERT INTO order_status_history(workspace,order_id,status) VALUES(NEW.workspace,NEW.id,NEW.status);
  INSERT INTO inventory_movements(workspace,product_id,delta,reason,actor_id)
    SELECT workspace,product_id,quantity,'Cancellation '||NEW.id,NEW.updated_by FROM order_items
    WHERE workspace=NEW.workspace AND order_id=NEW.id AND NEW.status='cancelled';
END;
