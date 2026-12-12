import { Router } from "express";
import bcrypt from "bcryptjs";
import { pool } from "../db.js";
import { httpError } from "../utils/httpError.js";

const router = Router();

// Account routes: sign up, log in, log out, and "who am I".
// Passwords are hashed with bcrypt; logins are tracked with server-side sessions.
const SALT_ROUNDS = 10;
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,40}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

// The user fields that are safe to send to the browser (never the password hash).
function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    cashBalance: Number(row.cash_balance),
  };
}

function readString(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim();
}

// Logs the user in. regenerate() issues a brand new session ID first,
// which prevents session fixation attacks.
function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) {
        reject(err);
        return;
      }
      req.session.userId = userId;
      req.session.save((saveErr) => {
        if (saveErr) {
          reject(saveErr);
          return;
        }
        resolve();
      });
    });
  });
}

// POST /api/auth/signup: validate input, reject taken names, hash the password,
// create the user (with the default $100,000 cash), and log them in.
router.post("/signup", async (req, res) => {
  const body = req.body || {};
  const username = readString(body.username);
  const email = readString(body.email).toLowerCase();
  let password = "";
  if (typeof body.password === "string") {
    password = body.password;
  }

  if (!USERNAME_PATTERN.test(username)) {
    throw httpError(400, "Username must be 3 to 40 letters, numbers or underscores");
  }
  if (!EMAIL_PATTERN.test(email)) {
    throw httpError(400, "Enter a valid email address");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw httpError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }

  const existing = await pool.query(
    "SELECT 1 FROM users WHERE LOWER(username) = LOWER($1) OR email = $2",
    [username, email]
  );
  if (existing.rows.length > 0) {
    throw httpError(409, "That username or email is already taken");
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  let result;
  try {
    result = await pool.query(
      `INSERT INTO users (username, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, username, email, cash_balance`,
      [username, email, passwordHash]
    );
  } catch (err) {
    if (err.code === "23505") {
      throw httpError(409, "That username or email is already taken");
    }
    throw err;
  }

  const user = result.rows[0];
  await startSession(req, user.id);
  res.status(201).json({ user: publicUser(user) });
});

// POST /api/auth/login: accepts a username or an email plus a password.
// Wrong password and unknown user return the same message, so the form
// cannot be used to discover which accounts exist.
router.post("/login", async (req, res) => {
  const body = req.body || {};
  const identifier = readString(body.identifier).toLowerCase();
  let password = "";
  if (typeof body.password === "string") {
    password = body.password;
  }

  if (identifier === "" || password === "") {
    throw httpError(400, "Enter your username or email and password");
  }

  const result = await pool.query(
    `SELECT id, username, email, cash_balance, password_hash
     FROM users
     WHERE LOWER(username) = $1 OR email = $1`,
    [identifier]
  );

  let passwordMatches = false;
  if (result.rows.length > 0) {
    passwordMatches = await bcrypt.compare(password, result.rows[0].password_hash);
  }
  if (!passwordMatches) {
    throw httpError(401, "Incorrect username or password");
  }

  const user = result.rows[0];
  await startSession(req, user.id);
  res.json({ user: publicUser(user) });
});

// POST /api/auth/logout: deletes the session on the server and clears the cookie.
router.post("/logout", (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      next(err);
      return;
    }
    res.clearCookie("connect.sid");
    res.status(204).end();
  });
});

// GET /api/auth/me: the logged-in user, or { user: null }. Used by the header on every page.
router.get("/me", async (req, res) => {
  if (!req.session.userId) {
    res.json({ user: null });
    return;
  }

  const result = await pool.query(
    "SELECT id, username, email, cash_balance FROM users WHERE id = $1",
    [req.session.userId]
  );
  if (result.rows.length === 0) {
    res.json({ user: null });
    return;
  }
  res.json({ user: publicUser(result.rows[0]) });
});

export default router;
