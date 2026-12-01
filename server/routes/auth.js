import { Router } from "express";

const router = Router();

router.all("/{*rest}", (req, res) => {
  res.status(501).json({
    error: "Not implemented yet",
    owner: "Levon",
    planned: [
      "POST /api/auth/signup",
      "POST /api/auth/login",
      "POST /api/auth/logout",
      "GET /api/auth/me",
    ],
  });
});

export default router;
