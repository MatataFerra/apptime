/**
 * Addresses outside every language (the proxy adds one to the rest, which
 * get [locale]/not-found.tsx). No translations here: there's no locale.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-3">
        <h1 className="display-title text-5xl text-ink">Page not found</h1>
        <p className="text-ink-muted">This address doesn&apos;t exist or has moved.</p>
      </div>
      {/* A full load, so the proxy picks the language. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="font-medium text-accent underline underline-offset-4">
        Go to the home page
      </a>
    </main>
  );
}
