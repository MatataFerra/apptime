/** How long what's above may take to load, in ms. */
const SETTLE_TIME = 3000;

/** Anything that says the user is moving the page themselves. */
const USER_INPUT = ["touchstart", "wheel", "keydown", "pointerdown"] as const;

/**
 * Brings `element` to the top and keeps it there while what's above it
 * loads and grows (the dashboard's charts), until the user touches the page.
 * Returns how to stop.
 */
export function scrollToSettled(element: HTMLElement) {
  function scroll() {
    element.scrollIntoView?.({ block: "start" });
  }
  scroll();
  if (typeof ResizeObserver === "undefined") return () => {};

  const observer = new ResizeObserver(scroll);
  observer.observe(document.body);
  const timer = setTimeout(stop, SETTLE_TIME);
  USER_INPUT.forEach((event) => window.addEventListener(event, stop, { passive: true }));

  function stop() {
    observer.disconnect();
    clearTimeout(timer);
    USER_INPUT.forEach((event) => window.removeEventListener(event, stop));
  }
  return stop;
}
