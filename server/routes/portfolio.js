import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { getPortfolio } from "../services/portfolio.js";
import { getHistory } from "../services/snapshots.js";

const router = Router();

router.use(requireUser);

router.get("/", async (req, res) => {
  const portfolio = await getPortfolio(req.userId);
  res.json(portfolio);
});

router.get("/history", async (req, res) => {
  const history = await getHistory(req.userId, req.query.range);
  res.json(history);
});

export default router;
