"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const MenuContext = createContext<{ open: boolean; setOpen: (open: boolean) => void } | null>(null);

/** Mobile navigation drawer state, shared by the menu button and the sidebar. */
export function MenuProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <MenuContext.Provider value={{ open, setOpen }}>{children}</MenuContext.Provider>;
}

export function useMenu() {
  const value = useContext(MenuContext);
  if (!value) throw new Error("useMenu must be used inside <MenuProvider>");
  return value;
}
