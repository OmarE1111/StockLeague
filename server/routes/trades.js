import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { getQuote } from "../services/marketData.js";
import { listOrders, placeOrder } from "../services/portfolio.js";

const router = Router();

router.use(requireUser);

router.get("/quote/:ticker", async (req, res) => {
  const quote = await getQuote(req.params.ticker);
  res.json(quote);
});

router.get("/", async (req, res) => {
  const orders = await listOrders(req.userId);
  res.json(orders);
});

router.post("/", async (req, res) => {
  const result = await placeOrder(req.userId, req.body || {});
  res.status(201).json(result);
});

export default router;
