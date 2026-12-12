// Creates an Error that carries an HTTP status code.
// The error handler in server/index.js sends it to the client as { error: message }.
export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}
