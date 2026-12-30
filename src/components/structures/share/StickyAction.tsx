import type { ReactNode } from "react";

/**
 * Keeps a long form's main button in reach at the bottom of the screen.
 * Toasts look for `data-sticky-action` and sit above it.
 */
function StickyAction({ children }: { children: ReactNode }) {
  return (
    <div
      data-sticky-action
      className="sticky bottom-0 z-10 -mx-4 w-[calc(100%+2rem)] border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
    >
      {children}
    </div>
  );
}

export default StickyAction;
