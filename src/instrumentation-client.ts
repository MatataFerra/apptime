import { config } from "zod/v4/core";

// Runs before the rest of the app. Zod tries eval to validate faster, which the
// Content-Security-Policy refuses (utils/security/csp.ts): it works the same
// without it, but every page would log a violation.
config({ jitless: true });
