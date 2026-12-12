import "dotenv/config";
import { pool } from "../server/db.js";
import { marketClock, takeSnapshots } from "../server/services/snapshots.js";

// Saves today's portfolio snapshot for every user right now.
// Normally the server does this automatically after market close.
try {
  const date = marketClock().date;
  const result = await takeSnapshots(date);
  console.log(`Saved ${result.saved} snapshots for ${result.date} (${result.failed} failed)`);
} catch (err) {
  console.error("Snapshot failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
