/**
 * Create a lightweight CLI logger with optional quiet suppression.
 */
export function createLogger({ quiet = false, stdout = process.stdout, stderr = process.stderr } = {}) {
  return {
    info(message) {
      if (!quiet) stdout.write(`${message}\n`);
    },
    step(message) {
      if (!quiet) stdout.write(`-> ${message}\n`);
    },
    success(message) {
      if (!quiet) stdout.write(`[OK] ${message}\n`);
    },
    warn(message) {
      stderr.write(`[WARN] ${message}\n`);
    },
    error(message) {
      stderr.write(`[ERROR] ${message}\n`);
    },
  };
}
