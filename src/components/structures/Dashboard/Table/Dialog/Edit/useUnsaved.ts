import { useEffect } from "react";

import { useTableStore } from "@/store/useTableStore";

/** Tells the dialog whether closing it now would lose something. */
function useUnsaved(unsaved: boolean) {
  const setUnsaved = useTableStore((state) => state.setUnsaved);

  useEffect(() => {
    setUnsaved(unsaved);
    return () => setUnsaved(false);
  }, [unsaved, setUnsaved]);
}

export default useUnsaved;
