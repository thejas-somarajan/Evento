"use client";
import { createContext, useContext } from "react";
import { can, type AccessUser } from "@/lib/permissions";
export const AccessContext = createContext<AccessUser | undefined>(undefined);
/** Legacy UI visibility is retained until the backend advertises enforcement. */
export function usePermission(key?: string) {
  const user = useContext(AccessContext);
  return !key || can(user, key, true);
}
