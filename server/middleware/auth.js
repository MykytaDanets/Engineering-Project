const jwt = require('jsonwebtoken');
const User = require('../models/User');
const limits = require('./limits');
const { ApiError } = require('../utils/apiError');
const { isCurrentToken } = require('../utils/session');

function readToken(req) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) throw new ApiError(401, 'No token, authorisation denied');
  try {
    return jwt.verify(header.split(' ')[1], process.env.JWT_SECRET);
  } catch {
    throw new ApiError(401, 'Token is not valid');
  }
}

async function authenticate(req, _res, next) {
  const decoded = readToken(req);
  const user = await User.findById(decoded.userId);
  if (!isCurrentToken(user, decoded)) throw new ApiError(401, 'You have been signed out');
  req.userId = decoded.userId;
  req.account = user;
  next();
}

module.exports = [authenticate, limits.signedIn];
