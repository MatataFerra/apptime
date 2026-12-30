/** Longest greeting name; anything longer isn't a name. */
const MAX_GREETING = 40;

/**
 * A name as it may appear in an email: letters, digits, spaces, hyphens and
 * apostrophes. Mail clients turn "evil.com" or "https://…" into a link even
 * in plain text, so dots, slashes and the rest become spaces.
 */
export function safeName(name: string) {
  return name
    .normalize("NFKC")
    .replace(/[^\p{L}\p{M}\p{N} '’-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_GREETING)
    .trim();
}

/**
 * How to greet the person behind `email`. Whoever creates an account picks
 * its name, and the address may be someone else's: until it's confirmed the
 * greeting comes from the address itself, never from what was typed. What
 * follows a "+" is left out: it reaches the same inbox whatever it says.
 */
export function greetingName(user: {
  email: string;
  name?: string | null;
  emailVerified?: boolean | null;
}) {
  const own = user.emailVerified ? safeName(user.name ?? "") : "";
  return own || safeName(user.email.split(/[+@]/)[0]);
}
