const crypto = require('crypto');

// Generate random verification token
const generateVerificationToken = () => {
  return crypto.randomBytes(32).toString('hex');
};

// Hash token untuk storage di database
const hashToken = (token) => {
  return crypto.createHash('sha256').update(token).digest('hex');
};

// Generate expiration time untuk token
const generateExpirationTime = (type) => {
  const now = new Date();
  
  switch (type) {
    case 'verification':
      // Email verification token expires in 24 hours
      return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    case 'reset':
      // Password reset token expires in 1 hour
      return new Date(now.getTime() + 60 * 60 * 1000);
    default:
      // Default expiration in 1 hour
      return new Date(now.getTime() + 60 * 60 * 1000);
  }
};

// Verify token hash
const verifyTokenHash = (token, hash) => {
  const tokenHash = hashToken(token);
  return tokenHash === hash;
};

// Check if token is expired
const isTokenExpired = (expiresAt) => {
  const now = new Date();
  const expirationTime = new Date(expiresAt);
  return now > expirationTime;
};

module.exports = {
  generateVerificationToken,
  hashToken,
  generateExpirationTime,
  verifyTokenHash,
  isTokenExpired
};
