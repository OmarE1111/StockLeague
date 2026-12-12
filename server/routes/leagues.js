import { Router } from "express";
import { requireUser } from "../middleware/requireUser.js";
import { createLeague, getLeague, joinLeague, listLeagues } from "../services/leagues.js";

// League routes. All of them require a logged-in user.
const router = Router();

router.use(requireUser);

// GET /api/leagues: leagues the user belongs to, with their rank in each.
router.get("/", async (req, res) => {
  const leagues = await listLeagues(req.userId);
  res.json(leagues);
});

// POST /api/leagues: create a league. Body: { name, endDate }.
router.post("/", async (req, res) => {
  const result = await createLeague(req.userId, req.body || {});
  res.status(201).json(result);
});

// POST /api/leagues/join: join with an invite code. Body: { inviteCode }.
router.post("/join", async (req, res) => {
  const result = await joinLeague(req.userId, req.body || {});
  res.status(201).json(result);
});

// GET /api/leagues/:id: league details and leaderboard (members only).
router.get("/:id", async (req, res) => {
  const result = await getLeague(req.params.id, req.userId);
  res.json(result);
});

export default router;
