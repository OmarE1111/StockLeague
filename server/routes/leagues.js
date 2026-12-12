import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { createLeague, getLeague, joinLeague, listLeagues } from "../services/leagues.js";

const router = Router();

router.use(requireUser);

router.get("/", async (req, res) => {
  const leagues = await listLeagues(req.userId);
  res.json(leagues);
});

router.post("/", async (req, res) => {
  const result = await createLeague(req.userId, req.body || {});
  res.status(201).json(result);
});

router.post("/join", async (req, res) => {
  const result = await joinLeague(req.userId, req.body || {});
  res.status(201).json(result);
});

router.get("/:id", async (req, res) => {
  const result = await getLeague(req.params.id, req.userId);
  res.json(result);
});

export default router;
