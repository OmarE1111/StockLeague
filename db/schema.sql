-- StockLeague schema. Money columns are NUMERIC (exact decimals, never floating point).
-- CHECK constraints make the database itself reject impossible values.

-- One row per account. Every user starts with $100,000 of virtual cash.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(40)  NOT NULL UNIQUE,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  cash_balance  NUMERIC(14,2) NOT NULL DEFAULT 100000.00 CHECK (cash_balance >= 0),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Stocks a user follows. The primary key prevents duplicates.
CREATE TABLE IF NOT EXISTS watchlist_items (
  user_id  INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticker   VARCHAR(10) NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, ticker)
);

-- Every filled buy or sell, kept as the user's order history.
CREATE TABLE IF NOT EXISTS orders (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticker     VARCHAR(10)   NOT NULL,
  side       VARCHAR(4)    NOT NULL CHECK (side IN ('BUY', 'SELL')),
  quantity   INTEGER       NOT NULL CHECK (quantity > 0),
  fill_price NUMERIC(14,2) NOT NULL CHECK (fill_price > 0),
  created_at TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- Shares currently held, one row per user and ticker. avg_cost is the weighted
-- average price paid. A position is deleted when its last share is sold.
CREATE TABLE IF NOT EXISTS positions (
  user_id  INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ticker   VARCHAR(10)   NOT NULL,
  quantity INTEGER       NOT NULL CHECK (quantity > 0),
  avg_cost NUMERIC(14,4) NOT NULL CHECK (avg_cost > 0),
  PRIMARY KEY (user_id, ticker)
);

-- Each user's total value at the end of each trading day (feeds the value chart
-- and freezes league standings when a league ends).
CREATE TABLE IF NOT EXISTS portfolio_snapshots (
  user_id       INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  snapshot_date DATE          NOT NULL,
  total_value   NUMERIC(14,2) NOT NULL,
  PRIMARY KEY (user_id, snapshot_date)
);

-- Private competitions, joined with a 6-character invite code.
CREATE TABLE IF NOT EXISTS leagues (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(80) NOT NULL,
  invite_code CHAR(6)     NOT NULL UNIQUE,
  owner_id    INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date  DATE        NOT NULL,
  end_date    DATE        NOT NULL,
  CHECK (end_date > start_date)
);

-- Who is in which league. starting_value is the member's portfolio value on the
-- day they joined; their league return is measured from it.
CREATE TABLE IF NOT EXISTS league_members (
  league_id      INTEGER       NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id        INTEGER       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starting_value NUMERIC(14,2) NOT NULL,
  joined_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  PRIMARY KEY (league_id, user_id)
);

-- Reserved for a database-backed market data cache (the app currently caches in memory).
CREATE TABLE IF NOT EXISTS quote_cache (
  ticker     VARCHAR(10) NOT NULL,
  kind       VARCHAR(10) NOT NULL CHECK (kind IN ('quote', 'profile', 'history', 'news')),
  data_json  JSONB       NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ticker, kind)
);
