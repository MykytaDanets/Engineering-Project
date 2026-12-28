//an error the user should see, middleware/errors.js turns it into the answer
class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

//throws when a check returned a message
function assertValid(error) {
  if (error) throw new ApiError(400, error);
}

module.exports = { ApiError, assertValid };
