// RiftLog - "must be logged in" check (Controller layer)
// Put this in front of any private route. The check happens on the SERVER,
// so typing a private URL into the address bar without logging in gets a 401,
// even if the page hides its buttons.

export default function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ type: 'Unauthorized', message: 'You must be logged in' });
  }
  next();
}