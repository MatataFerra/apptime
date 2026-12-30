import { notFound } from "next/navigation";

/** Any other address: shows ../not-found.tsx, which needs the locale layout. */
export default function Missing() {
  notFound();
}
