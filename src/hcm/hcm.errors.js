class HcmError extends Error {
  constructor(code, message, statusCode = 502) {
    super(message);
    this.name = 'HcmError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

module.exports = {
  HcmError
};
