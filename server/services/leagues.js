import crypto from "node:crypto";
import { pool, withTransaction } from "../db.js";
import { getPortfolio } from "./portfolio.js";
import { marketClock } from "./snapshots.js";
import { httpError } from "../utils/httpError.js";

// Leagues: create, join by invite code, and rank members.
// Members are ranked by % return since they joined, measured from their
// portfolio value on the join day, so late joiners compete fairly.

// Invite code alphabet without look-alike characters (no 0/O or 1/I).
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const MAX_LEAGUE_DAYS = 366;

// Random 6-character invite code from a cryptographically secure generator.
function makeInviteCode() {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code = code + CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
  }
  return code;
}

// "upcoming", "active" or "ended". ISO date strings compare correctly as text.
function leagueStatus(startDate, endDate, today) {
  if (today < startDate) {
    return "upcoming";
  }
  if (today > endDate) {
    return "ended";
  }
  return "active";
}

function daysBetween(fromDate, toDate) {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  return Math.round((to - from) / (24 * 60 * 60 * 1000));
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function readString(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim();
}

// A user's live total value, cached for the length of one request so a user
// who is in several leagues is only priced once.
async function currentValue(userId, cache) {
  if (cache.has(userId)) {
    return cache.get(userId);
  }
  const portfolio = await getPortfolio(userId);
  cache.set(userId, portfolio.totalValue);
  return portfolio.totalValue;
}

// A user's value on the league's last day, from the latest snapshot on or
// before the end date. Used to freeze the standings of a finished league.
async function finalValue(userId, endDate) {
  const result = await pool.query(
    `SELECT total_value FROM portfolio_snapshots
     WHERE user_id = $1 AND snapshot_date <= $2
     ORDER BY snapshot_date DESC LIMIT 1`,
    [userId, endDate]
  );
  if (result.rows.length === 0) {
    return null;
  }
  return Number(result.rows[0].total_value);
}

const LEAGUE_COLUMNS = `l.id, l.name, l.invite_code, l.owner_id,
  to_char(l.start_date, 'YYYY-MM-DD') AS start_date,
  to_char(l.end_date, 'YYYY-MM-DD') AS end_date,
  (SELECT COUNT(*) FROM league_members c WHERE c.league_id = l.id)::int AS member_count`;

function publicLeague(row, userId, today) {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    startDate: row.start_date,
    endDate: row.end_date,
    status: leagueStatus(row.start_date, row.end_date, today),
    memberCount: row.member_count,
    isOwner: row.owner_id === userId,
  };
}

// Creates a league starting today and adds the creator as the first member.
// If the random invite code already exists, it retries with a new one.
export async function createLeague(ownerId, body) {
  const name = readString(body.name);
  const endDate = readString(body.endDate);
  const today = marketClock().date;

  if (name.length < 3 || name.length > 80) {
    throw httpError(400, "League name must be 3 to 80 characters");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || Number.isNaN(Date.parse(endDate))) {
    throw httpError(400, "Pick a valid end date");
  }
  if (endDate <= today) {
    throw httpError(400, "The end date must be after today");
  }
  if (daysBetween(today, endDate) > MAX_LEAGUE_DAYS) {
    throw httpError(400, "A league can last at most one year");
  }

  const startingValue = await currentValue(ownerId, new Map());

  for (let attempt = 0; attempt < 5; attempt++) {
    const inviteCode = makeInviteCode();
    try {
      const leagueId = await withTransaction(async (client) => {
        const inserted = await client.query(
          `INSERT INTO leagues (name, invite_code, owner_id, start_date, end_date)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [name, inviteCode, ownerId, today, endDate]
        );
        const id = inserted.rows[0].id;
        await client.query(
          "INSERT INTO league_members (league_id, user_id, starting_value) VALUES ($1, $2, $3)",
          [id, ownerId, startingValue.toFixed(2)]
        );
        return id;
      });
      return getLeague(leagueId, ownerId);
    } catch (err) {
      const isCodeClash = err.code === "23505" && String(err.constraint).includes("invite_code");
      if (!isCodeClash) {
        throw err;
      }
    }
  }
  throw httpError(500, "Could not create a unique invite code. Try again.");
}

// Adds the user to the league with this invite code, recording their current
// portfolio value as their starting value.
export async function joinLeague(userId, body) {
  const inviteCode = readString(body.inviteCode).toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(inviteCode)) {
    throw httpError(400, "Invite codes are 6 letters and numbers");
  }

  const result = await pool.query(
    `SELECT ${LEAGUE_COLUMNS} FROM leagues l WHERE l.invite_code = $1`,
    [inviteCode]
  );
  if (result.rows.length === 0) {
    throw httpError(404, "No league found with that invite code");
  }
  const league = result.rows[0];
  const today = marketClock().date;
  if (leagueStatus(league.start_date, league.end_date, today) === "ended") {
    throw httpError(400, "This league has already ended");
  }

  const startingValue = await currentValue(userId, new Map());
  const inserted = await pool.query(
    `INSERT INTO league_members (league_id, user_id, starting_value)
     VALUES ($1, $2, $3)
     ON CONFLICT (league_id, user_id) DO NOTHING`,
    [league.id, userId, startingValue.toFixed(2)]
  );
  if (inserted.rowCount === 0) {
    throw httpError(409, "You're already in this league");
  }

  return getLeague(league.id, userId);
}

// Ranks all members of a league by % return. Finished leagues use the frozen
// end-date values; active leagues use live values.
async function buildLeaderboard(league, userId, today, valueCache) {
  const status = leagueStatus(league.start_date, league.end_date, today);
  const members = await pool.query(
    `SELECT m.user_id, u.username, m.starting_value
     FROM league_members m JOIN users u ON u.id = m.user_id
     WHERE m.league_id = $1`,
    [league.id]
  );

  const rows = [];
  for (const member of members.rows) {
    const startingValue = Number(member.starting_value);
    let value = null;
    if (status === "ended") {
      value = await finalValue(member.user_id, league.end_date);
    }
    if (value === null) {
      value = await currentValue(member.user_id, valueCache);
    }
    let returnPercent = 0;
    if (startingValue > 0) {
      returnPercent = ((value - startingValue) / startingValue) * 100;
    }
    rows.push({
      userId: member.user_id,
      username: member.username,
      startingValue: round2(startingValue),
      currentValue: round2(value),
      returnPercent: round2(returnPercent),
      isYou: member.user_id === userId,
    });
  }

  rows.sort((a, b) => b.returnPercent - a.returnPercent || a.username.localeCompare(b.username));
  rows.forEach((row, index) => {
    row.rank = index + 1;
  });
  return rows;
}

// League details plus leaderboard. Only members may view a league.
export async function getLeague(leagueId, userId) {
  const id = Number(leagueId);
  if (!Number.isInteger(id) || id <= 0) {
    throw httpError(400, "Invalid league id");
  }

  const result = await pool.query(`SELECT ${LEAGUE_COLUMNS} FROM leagues l WHERE l.id = $1`, [id]);
  if (result.rows.length === 0) {
    throw httpError(404, "League not found");
  }
  const membership = await pool.query(
    "SELECT 1 FROM league_members WHERE league_id = $1 AND user_id = $2",
    [id, userId]
  );
  if (membership.rows.length === 0) {
    throw httpError(403, "You're not a member of this league");
  }

  const today = marketClock().date;
  const league = result.rows[0];
  const leaderboard = await buildLeaderboard(league, userId, today, new Map());
  return { league: publicLeague(league, userId, today), leaderboard };
}

// Every league the user belongs to, with their rank, return and the leader.
export async function listLeagues(userId) {
  const result = await pool.query(
    `SELECT ${LEAGUE_COLUMNS}
     FROM leagues l JOIN league_members m ON m.league_id = l.id
     WHERE m.user_id = $1
     ORDER BY l.end_date DESC, l.id DESC`,
    [userId]
  );

  const today = marketClock().date;
  const valueCache = new Map();
  const leagues = [];
  for (const row of result.rows) {
    const leaderboard = await buildLeaderboard(row, userId, today, valueCache);
    const me = leaderboard.find((entry) => entry.isYou);
    leagues.push({
      ...publicLeague(row, userId, today),
      yourRank: me.rank,
      yourReturnPercent: me.returnPercent,
      leader: leaderboard[0].username,
    });
  }
  return leagues;
}
