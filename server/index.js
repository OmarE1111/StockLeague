import "dotenv/config";
import express from "express";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";
import authRouter from "./routes/auth.js";
import stocksRouter from "./routes/stocks.js";
import watchlistRouter from "./routes/watchlist.js";
import tradesRouter from "./routes/trades.js";
import portfolioRouter from "./routes/portfolio.js";
import leaguesRouter from "./routes/leagues.js";
import { startSnapshotScheduler } from "./services/snapshots.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

const PgSessionStore = connectPgSimple(session);
const isProduction = process.env.NODE_ENV === "production";

if (isProduction) {
  app.set("trust proxy", 1);
}

app.use(express.json());
app.use(
  session({
    store: new PgSessionStore({ pool, createTableIfMissing: true }),
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);
app.use(express.static(publicDir));

app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS now");
    res.json({ ok: true, database: "connected", time: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ ok: false, database: "error", error: err.message });
  }
});

app.use("/api/auth", authRouter);
app.use("/api/stocks", stocksRouter);
app.use("/api/watchlist", watchlistRouter);
app.use("/api/trades", tradesRouter);
app.use("/api/portfolio", portfolioRouter);
app.use("/api/leagues", leaguesRouter);

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API route not found" });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Server error" });
});

app.listen(PORT, () => {
  console.log(`StockLeague running at http://localhost:${PORT}`);
  if (process.env.DISABLE_SNAPSHOTS !== "true") {
    startSnapshotScheduler();
  }
});
