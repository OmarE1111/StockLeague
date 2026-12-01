import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";

const router = Router();

router.use(requireUser);

router.all("/{*rest}", (req, res) => {
  res.status(501).json({
    error: "Not implemented yet",
    owner: "Omar",
    planned: [
      "GET /api/portfolio",
      "GET /api/portfolio/history?range=",
    ],
  });
});

export default router;
