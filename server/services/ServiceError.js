// Only messages explicitly written for clients may cross the API boundary.
module.exports = class ServiceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
