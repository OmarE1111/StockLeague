import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { getQuote } from "../services/marketData.js";
import { listOrders, placeOrder } from "../services/portfolio.js";

// Trading routes. All of them require a logged-in user.
const router = Router();

router.use(requireUser);

// GET /api/trades/quote/:ticker: live price for the order panel.
router.get("/quote/:ticker", async (req, res) => {
  const quote = await getQuote(req.params.ticker);
  res.json(quote);
});

// GET /api/trades: the user's 50 most recent orders.
router.get("/", async (req, res) => {
  const orders = await listOrders(req.userId);
  res.json(orders);
});

// POST /api/trades: place a buy or sell. Body: { ticker, side, quantity }.
// The price is never taken from the request; the server looks it up.
router.post("/", async (req, res) => {
  const result = await placeOrder(req.userId, req.body || {});
  res.status(201).json(result);
});

export default router;
