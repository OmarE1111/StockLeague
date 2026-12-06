import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { getPortfolio } from "../services/portfolio.js";

const router = Router();

router.use(requireUser);

router.get("/", async (req, res) => {
  const portfolio = await getPortfolio(req.userId);
  res.json(portfolio);
});

router.get("/history", (req, res) => {
  res.status(501).json({ error: "Not implemented yet", owner: "Omar" });
});

export default router;
