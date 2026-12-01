import { Router } from "express";

const router = Router();

router.all("/{*rest}", (req, res) => {
  res.status(501).json({
    error: "Not implemented yet",
    owner: "Kevin",
    planned: [
      "GET /api/stocks/search?q=",
      "GET /api/stocks/:ticker",
      "GET /api/stocks/:ticker/history?range=",
      "GET /api/stocks/:ticker/news",
    ],
  });
});

export default router;
