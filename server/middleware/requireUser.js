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
