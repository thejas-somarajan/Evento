"use client";
import { useEffect, useState } from "react";
import { useStore } from "./store";

/** Pages render after the saved demo state has loaded, so the server and browser never disagree. */
export function useHydrated() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (useStore.persist.hasHydrated()) setReady(true);
    return useStore.persist.onFinishHydration(() => setReady(true));
  }, []);
  return ready;
}
