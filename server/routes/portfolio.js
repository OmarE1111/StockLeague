import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { getPortfolio } from "../services/portfolio.js";
import { getHistory } from "../services/snapshots.js";

// Portfolio routes. All of them require a logged-in user.
const router = Router();

router.use(requireUser);

// GET /api/portfolio: cash, positions with live prices, P&L and totals.
router.get("/", async (req, res) => {
  const portfolio = await getPortfolio(req.userId);
  res.json(portfolio);
});

// GET /api/portfolio/history?range=1W|1M|3M|ALL: daily values for the value chart.
router.get("/history", async (req, res) => {
  const history = await getHistory(req.userId, req.query.range);
  res.json(history);
});

export default router;
