/** Import first in every worker: loads .env.local before modules read process.env. */
try {
  process.loadEnvFile(".env.local");
} catch {
  // use the real environment (VPS)
}
