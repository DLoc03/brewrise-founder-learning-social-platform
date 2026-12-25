"use client";

import { useEffect, useState } from "react";
import { parseSource, type NavigationSource } from "./navigation-source";

export * from "./navigation-source";

/** Reads ?from= after mount so static first paint never mismatches. */
export function useNavigationSource(): NavigationSource | null {
  const [source, setSource] = useState<NavigationSource | null>(null);
  useEffect(() => {
    setSource(parseSource(new URLSearchParams(window.location.search).get("from")));
  }, []);
  return source;
}
