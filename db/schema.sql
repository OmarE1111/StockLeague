CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  cash_balance  NUMERIC(14,2) NOT NULL DEFAULT 100000.00 CHECK (cash_balance >= 0),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS watchlist_items (
  user_id  INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticker   VARCHAR(10) NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, ticker)
);

CREATE TABLE IF NOT EXISTS orders (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticker     VARCHAR(10)   NOT NULL,
  side       VARCHAR(4)    NOT NULL CHECK (side IN ('BUY', 'SELL')),
  quantity   INTEGER       NOT NULL CHECK (quantity > 0),
  fill_price NUMERIC(14,2) NOT NULL CHECK (fill_price > 0),
  created_at TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS positions (
  user_id  INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticker   VARCHAR(10)   NOT NULL,
  quantity INTEGER       NOT NULL CHECK (quantity > 0),
  avg_cost NUMERIC(14,4) NOT NULL CHECK (avg_cost > 0),
  PRIMARY KEY (user_id, ticker)
);

CREATE TABLE IF NOT EXISTS portfolio_snapshots (
  user_id       INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  snapshot_date DATE          NOT NULL,
  total_value   NUMERIC(14,2) NOT NULL,
  PRIMARY KEY (user_id, snapshot_date)
);

CREATE TABLE IF NOT EXISTS leagues (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(80) NOT NULL,
  invite_code CHAR(6)     NOT NULL UNIQUE,
  owner_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date  DATE        NOT NULL,
  end_date    DATE        NOT NULL,
  CHECK (end_date > start_date)
);

CREATE TABLE IF NOT EXISTS league_members (
  league_id      INTEGER       NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id        INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starting_value NUMERIC(14,2) NOT NULL,
  joined_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  PRIMARY KEY (league_id, user_id)
);

CREATE TABLE IF NOT EXISTS quote_cache (
  ticker     VARCHAR(10) NOT NULL,
  kind       VARCHAR(10) NOT NULL CHECK (kind IN ('quote', 'profile', 'history', 'news')),
  data_json  JSONB       NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ticker, kind)
);
