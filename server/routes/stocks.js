// Stock routes expose market-data services to the frontend.
// Static and specialized paths must be registered before /:ticker.

import { Router } from "express";
import {
  getQuote,
  getHistory,
  getNews,
  searchSymbols,
} from "../services/marketData.js";

const router = Router();

// GET /api/stocks/search?q=apple
// Search for stock symbols by company name or ticker.
router.get("/search", async (req, res, next) => {
  try {
    const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

    if (!query) {
      return res.status(400).json({ error: "Search query is required" });
    }

    res.json(await searchSymbols(query));
  } catch (err) {
    next(err);
  }
});

// GET /api/stocks/:ticker/history?range=1M
// Historical candles are not available on the current Finnhub plan.
router.get("/:ticker/history", async (req, res, next) => {
  try {
    res.json(await getHistory(req.params.ticker, req.query.range));
  } catch (err) {
    next(err);
  }
});

// GET /api/stocks/:ticker/news
// Return recent company news articles for one ticker.
router.get("/:ticker/news", async (req, res, next) => {
  try {
    res.json(await getNews(req.params.ticker));
  } catch (err) {
    next(err);
  }
});

// GET /api/stocks/:ticker
// Return the current quote for one normalized ticker.
router.get("/:ticker", async (req, res, next) => {
  try {
    res.json(await getQuote(req.params.ticker));
  } catch (err) {
    next(err);
  }
});

export default router;