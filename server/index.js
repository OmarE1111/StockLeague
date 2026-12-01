import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db.js";
import authRouter from "./routes/auth.js";
import stocksRouter from "./routes/stocks.js";
import watchlistRouter from "./routes/watchlist.js";
import tradesRouter from "./routes/trades.js";
import portfolioRouter from "./routes/portfolio.js";
import leaguesRouter from "./routes/leagues.js";

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

app.use(express.json());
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
});
