"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { StudioData } from "@/lib/studio/types";

const StudioContext = createContext<StudioData | null>(null);

export function StudioProvider({ data, children }: { data: StudioData; children: ReactNode }) {
  return <StudioContext value={data}>{children}</StudioContext>;
}

/** Nageur affiché, ses courses et ses grilles : chargés une fois pour toutes les pages */
export function useStudio(): StudioData {
  const data = useContext(StudioContext);
  if (!data) throw new Error("useStudio hors du studio");
  return data;
}
