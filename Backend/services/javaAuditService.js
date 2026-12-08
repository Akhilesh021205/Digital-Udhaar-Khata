const { execFile } = require('child_process');
const path = require('path');

const JAVA_SERVICE_DIR = path.resolve(__dirname, '../../java-audit-service');

/**
 * Invokes the plain Core Java LedgerAuditVerifier (no Spring Boot) to verify SHA-256 integrity.
 * Returns null gracefully if Java runtime is not installed/compiled.
 */
const verifyLedgerWithJava = (payload, expectedHash = '') =>
  new Promise((resolve) => {
    const args = ['-cp', JAVA_SERVICE_DIR, 'LedgerAuditVerifier', String(payload || '')];
    if (expectedHash) args.push(String(expectedHash));

    execFile('java', args, { timeout: 3000 }, (err, stdout) => {
      if (err || !stdout) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        resolve(null);
      }
    });
  });

module.exports = { verifyLedgerWithJava };
