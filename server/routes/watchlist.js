// All watchlist operations belong to the signed-in user.
// These routes read and write the watchlist_items table in PostgreSQL.

import { Router } from "express";
import { pool } from "../db.js";
import { normalizeTicker } from "../services/marketData.js";
import { httpError } from "../utils/httpError.js";
import { requireUser } from "../middleware/requireUser.js";

const router = Router();

// req.userId is filled by requireUser from the session or DEV_USER_ID.
router.use(requireUser);

// GET /api/watchlist
// Return only this user's saved tickers, newest additions first.
router.get("/", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT ticker, added_at
       FROM watchlist_items
       WHERE user_id = $1
       ORDER BY added_at DESC, ticker ASC`,
      [req.userId]
    );

    res.json(
      result.rows.map((row) => ({
        ticker: row.ticker,
        addedAt: row.added_at,
      }))
    );
  } catch (err) {
    next(err);
  }
});

// POST /api/watchlist
// Validate the ticker, then add it for this user.
// ON CONFLICT prevents duplicate (user_id, ticker) rows.
router.post("/", async (req, res, next) => {
  try {
    const ticker = normalizeTicker(req.body?.ticker);

    const result = await pool.query(
      `INSERT INTO watchlist_items (user_id, ticker)
       VALUES ($1, $2)
       ON CONFLICT (user_id, ticker) DO NOTHING
       RETURNING ticker, added_at`,
      [req.userId, ticker]
    );

    if (result.rows.length === 0) {
      throw httpError(409, `${ticker} is already in your watchlist`);
    }

    res.status(201).json({
      ticker: result.rows[0].ticker,
      addedAt: result.rows[0].added_at,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/watchlist/:ticker
// Remove only a matching ticker belonging to this user.
router.delete("/:ticker", async (req, res, next) => {
  try {
    const ticker = normalizeTicker(req.params.ticker);

    const result = await pool.query(
      `DELETE FROM watchlist_items
       WHERE user_id = $1 AND ticker = $2`,
      [req.userId, ticker]
    );

    if (result.rowCount === 0) {
      throw httpError(404, `${ticker} is not in your watchlist`);
    }

    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;
