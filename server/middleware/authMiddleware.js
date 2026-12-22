const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { AUTH_COOKIE_NAME } = require('../utils/constants');

function extractToken(req) {
  const authHeader = req.headers && req.headers.authorization;
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim()) {
      return match[1].trim();
    }
  }
  return req.cookies && req.cookies[AUTH_COOKIE_NAME];
}

async function authMiddleware(req, res, next) {
  try {
    const token = extractToken(req);

    if (!token) {
      return res.status(401).json({
        message: 'Authentication required. Please log in.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ message: 'Server configuration error.' });
    }

    const decoded = jwt.verify(token, secret);

    const result = await pool.query(
      'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
      [decoded.userId]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        message: 'Account not found. Please log in again.',
      });
    }

    req.user = result.rows[0];
    return next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({
        message: 'Invalid or expired session. Please log in again.',
      });
    }
    return next(err);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        message: 'Authentication required. Please log in.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'You do not have permission to access this resource.',
      });
    }

    return next();
  };
}

module.exports = authMiddleware;
module.exports.requireRole = requireRole;
