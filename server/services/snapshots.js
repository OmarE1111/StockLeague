import { pool } from "../db.js";
import { getPortfolio, STARTING_CASH } from "./portfolio.js";
import { httpError } from "../utils/httpError.js";

// Daily portfolio snapshots and the history behind the portfolio value chart.
// Once per trading day, after the market closes, every user's total value is saved.
const MARKET_TIME_ZONE = "America/New_York";
const SNAPSHOT_HOUR = 16;
const SNAPSHOT_MINUTE = 15;
const CHECK_EVERY_MS = 10 * 60 * 1000;

const RANGE_DAYS = {
  "1W": 7,
  "1M": 30,
  "3M": 90,
};

// Current date and time in the market's time zone (New York),
// so "today" and "after close" mean the same thing wherever the server runs.
export function marketClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MARKET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);

  const values = {};
  for (const part of parts) {
    values[part.type] = part.value;
  }

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    weekday: values.weekday,
    hour: Number(values.hour),
    minute: Number(values.minute),
  };
}

// True on weekdays after 4:15 PM Eastern, when closing prices are settled.
function isAfterClose(clock) {
  if (clock.weekday === "Sat" || clock.weekday === "Sun") {
    return false;
  }
  if (clock.hour > SNAPSHOT_HOUR) {
    return true;
  }
  return clock.hour === SNAPSHOT_HOUR && clock.minute >= SNAPSHOT_MINUTE;
}

// Saves every user's current total value for the given date.
// Re-running on the same date updates the value instead of duplicating it.
// One user's failure is logged and skipped so the others are still saved.
export async function takeSnapshots(snapshotDate) {
  const users = await pool.query("SELECT id FROM users ORDER BY id");
  let saved = 0;
  let failed = 0;

  for (const user of users.rows) {
    try {
      const portfolio = await getPortfolio(user.id);
      await pool.query(
        `INSERT INTO portfolio_snapshots (user_id, snapshot_date, total_value)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, snapshot_date)
         DO UPDATE SET total_value = EXCLUDED.total_value`,
        [user.id, snapshotDate, portfolio.totalValue.toFixed(2)]
      );
      saved = saved + 1;
    } catch (err) {
      failed = failed + 1;
      console.warn(`Snapshot failed for user ${user.id}: ${err.message}`);
    }
  }

  return { date: snapshotDate, saved, failed };
}

async function snapshotsExistFor(snapshotDate) {
  const result = await pool.query(
    "SELECT 1 FROM portfolio_snapshots WHERE snapshot_date = $1 LIMIT 1",
    [snapshotDate]
  );
  return result.rows.length > 0;
}

// Checks every 10 minutes whether today's snapshots are due and missing.
// unref() lets the process exit normally even though the timer is running.
export function startSnapshotScheduler() {
  let running = false;

  async function check() {
    if (running) {
      return;
    }
    const clock = marketClock();
    if (!isAfterClose(clock)) {
      return;
    }

    running = true;
    try {
      const alreadyDone = await snapshotsExistFor(clock.date);
      if (!alreadyDone) {
        const result = await takeSnapshots(clock.date);
        console.log(`Saved ${result.saved} portfolio snapshots for ${result.date}`);
      }
    } catch (err) {
      console.warn(`Snapshot job failed: ${err.message}`);
    } finally {
      running = false;
    }
  }

  check();
  const timer = setInterval(check, CHECK_EVERY_MS);
  timer.unref();
}

// Points for the portfolio value chart: { date, value } from oldest to newest.
// Starts at $100,000 on the signup date (if it falls in the range), then one
// point per saved snapshot, and ends with today's live value.
export async function getHistory(userId, rawRange) {
  let range = "1M";
  if (typeof rawRange === "string" && rawRange !== "") {
    range = rawRange.toUpperCase();
  }
  if (range !== "ALL" && !RANGE_DAYS[range]) {
    throw httpError(400, "Range must be 1W, 1M, 3M or ALL");
  }

  const userResult = await pool.query(
    "SELECT to_char(created_at AT TIME ZONE $2, 'YYYY-MM-DD') AS joined FROM users WHERE id = $1",
    [userId, MARKET_TIME_ZONE]
  );
  if (userResult.rows.length === 0) {
    throw httpError(404, "User not found");
  }
  const joined = userResult.rows[0].joined;

  let fromDate = joined;
  if (range !== "ALL") {
    const cutoff = await pool.query(
      "SELECT to_char((NOW() AT TIME ZONE $1)::date - $2::int, 'YYYY-MM-DD') AS d",
      [MARKET_TIME_ZONE, RANGE_DAYS[range]]
    );
    if (cutoff.rows[0].d > joined) {
      fromDate = cutoff.rows[0].d;
    }
  }

  const snapshots = await pool.query(
    `SELECT to_char(snapshot_date, 'YYYY-MM-DD') AS date, total_value
     FROM portfolio_snapshots
     WHERE user_id = $1 AND snapshot_date >= $2
     ORDER BY snapshot_date`,
    [userId, fromDate]
  );

  const points = [];
  if (fromDate === joined) {
    points.push({ date: joined, value: STARTING_CASH });
  }
  for (const row of snapshots.rows) {
    const value = Number(row.total_value);
    const last = points[points.length - 1];
    if (last && last.date === row.date) {
      last.value = value;
    } else {
      points.push({ date: row.date, value });
    }
  }

  const portfolio = await getPortfolio(userId);
  const today = marketClock().date;
  const last = points[points.length - 1];
  if (last && last.date === today) {
    last.value = portfolio.totalValue;
  } else {
    points.push({ date: today, value: portfolio.totalValue });
  }

  return { range, startingCash: STARTING_CASH, points };
}
