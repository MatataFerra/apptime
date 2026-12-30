/**
 * Brings a field to the middle of the screen (clear of the sticky header and
 * button) and focuses it. By id, so it also reaches inputs that aren't
 * registered in react-hook-form, where setFocus does nothing.
 */
export function showField(id: string) {
  const field = document.getElementById(id);
  field?.scrollIntoView?.({ block: "center" });
  field?.focus({ preventScroll: true });
}
