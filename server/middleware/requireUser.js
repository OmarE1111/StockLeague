// Protects a route: only logged-in users get through, and req.userId is set to them.
// DEV_USER_ID is an optional local-testing fallback for when nobody is logged in.
export function requireUser(req, res, next) {
  if (req.session && req.session.userId) {
    req.userId = req.session.userId;
    next();
    return;
  }

  if (process.env.DEV_USER_ID) {
    req.userId = Number(process.env.DEV_USER_ID);
    next();
    return;
  }

  res.status(401).json({ error: "Please log in" });
}
