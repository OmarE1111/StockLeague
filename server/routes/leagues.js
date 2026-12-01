import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";

const router = Router();

router.use(requireUser);

router.all("/{*rest}", (req, res) => {
  res.status(501).json({
    error: "Not implemented yet",
    owner: "Levon",
    planned: [
      "GET /api/leagues",
      "POST /api/leagues",
      "POST /api/leagues/join",
      "GET /api/leagues/:id",
    ],
  });
});

export default router;
