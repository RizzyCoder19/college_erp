"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getCurrentUserAction } from "@/lib/actions/auth";
import type { AuthenticatedUser } from "@/lib/auth/session";

const WorkspaceIdentityContext = createContext<AuthenticatedUser | null>(null);
const WorkspaceIdentityLoadingContext = createContext<boolean>(true);

export function WorkspaceIdentityProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  useEffect(() => {
    let active = true;
    getCurrentUserAction()
      .then((result) => {
        if (active && result.success) setUser(result.data ?? null);
      })
      .catch(() => { /* Keep the existing unavailable-user presentation. */ })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);
  return (
    <WorkspaceIdentityLoadingContext.Provider value={isLoading}>
      <WorkspaceIdentityContext.Provider value={user}>{children}</WorkspaceIdentityContext.Provider>
    </WorkspaceIdentityLoadingContext.Provider>
  );
}

export function useWorkspaceIdentity() {
  return useContext(WorkspaceIdentityContext);
}

export function useWorkspaceIdentityLoading() {
  return useContext(WorkspaceIdentityLoadingContext);
}
