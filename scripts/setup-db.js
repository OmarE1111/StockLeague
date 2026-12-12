import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "../server/db.js";

// Creates all tables (db/schema.sql) and the demo user (db/seed.sql).
// Both files only create what is missing, so this is safe to run again.
const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

async function runFile(fileName) {
  const sql = await fs.readFile(path.join(rootDir, "db", fileName), "utf8");
  await pool.query(sql);
  console.log(`Ran db/${fileName}`);
}

try {
  await runFile("schema.sql");
  await runFile("seed.sql");
  const result = await pool.query("SELECT id, username, cash_balance FROM users ORDER BY id");
  console.table(result.rows);
  console.log("Database is ready.");
} catch (err) {
  console.error("Database setup failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
