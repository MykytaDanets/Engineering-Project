const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const SESSION_LENGTH = '7d';
const PASSWORD_MIN = 6;
const PASSWORD_MAX_BYTES = 72; //bcrypt ignores the rest

//the version goes up when the password changes, which signs out every older token
function signToken(user) {
  return jwt.sign({ userId: user._id, version: user.tokenVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: SESSION_LENGTH });
}

const isCurrentToken = (user, decoded) => Boolean(user) && (user.tokenVersion ?? 0) === (decoded.version ?? 0);

function passwordError(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN)
    return `The password needs at least ${PASSWORD_MIN} characters`;
  if (Buffer.byteLength(password) > PASSWORD_MAX_BYTES) return 'The password is too long';
  return null;
}

//only the hash is stored, the token itself exists only in the email
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

function newEmailToken() {
  const token = crypto.randomBytes(32).toString('hex');
  return { token, hash: hashToken(token) };
}

module.exports = { signToken, isCurrentToken, passwordError, hashToken, newEmailToken };
