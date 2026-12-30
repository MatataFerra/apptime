import { createHash, randomBytes } from "node:crypto";

import { THEME_SCRIPT } from "@/utils/theme";

/** The one inline script of ours (app/layout.tsx), allowed by its content. */
const THEME_SCRIPT_HASH = createHash("sha256").update(THEME_SCRIPT).digest("base64");

/**
 * Same as in next.config.js, which covers what the proxy doesn't (API routes,
 * files). A page gets the proxy's header instead of that one, not both.
 */
const BASE = "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";

/**
 * The Content-Security-Policy of a page. Which scripts it may run: Next's
 * own, marked with this request's nonce, whatever those load
 * ('strict-dynamic': the page's chunks, Vercel's analytics), and the theme
 * script. Anything injected into the page is none of these, so the browser
 * refuses it. Browsers without 'strict-dynamic' use 'self' instead.
 *
 * Next reads the nonce from this header on the request and puts it on its
 * scripts, which only works on pages rendered per request: a static page would
 * be left without scripts.
 */
export function pagePolicy() {
  const nonce = randomBytes(16).toString("base64");
  // React uses eval in development only, for its error stacks.
  const dev = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return `${BASE}; script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'sha256-${THEME_SCRIPT_HASH}'${dev}`;
}
