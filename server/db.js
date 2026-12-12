// Database access shared by every route and service.
// One connection pool is created for the whole app and reused for every query.
import pg from "pg";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env and fill it in.");
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

// Runs work(client) inside a single transaction on one dedicated connection.
// If work throws, everything it did is rolled back, so the database never
// ends up half-updated (for example, cash taken but no shares added).
export async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
