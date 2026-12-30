import { useEffect, useRef, useState } from "react";

/**
 * What to do, once, when a shift form opens: `restore` puts the draft left
 * in the store back into the fields; without a draft, `startFresh` drops
 * what's left of an earlier prefill (a rate that has changed in Settings).
 */
function useDraft(hasDraft: () => boolean, restore: () => void, startFresh: () => void) {
  const [restored, setRestored] = useState(hasDraft);
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    if (restored) restore();
    else startFresh();
  });

  return { restored, dismiss: () => setRestored(false) };
}

export default useDraft;
