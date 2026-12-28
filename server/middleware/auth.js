const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isCurrentToken } = require('../utils/session');

module.exports = async function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token, authorisation denied' });
  }

  let decoded;
  try {
    decoded = jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Token is not valid' });
  }

  try {
    const user = await User.findById(decoded.userId);
    if (!isCurrentToken(user, decoded)) return res.status(401).json({ message: 'You have been signed out' });
    req.userId = decoded.userId;
    req.account = user;
    next();
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
