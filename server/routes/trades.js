import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";

const router = Router();

router.use(requireUser);

router.all("/{*rest}", (req, res) => {
  res.status(501).json({
    error: "Not implemented yet",
    owner: "Omar",
    planned: [
      "POST /api/trades",
      "GET /api/trades",
    ],
  });
});

export default router;
