import { useSyncExternalStore } from "react";

function subscribeToNothing() {
  return () => {};
}

/** False on the server and while hydrating, true after. */
function useHydrated() {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  );
}

export default useHydrated;
