"use client";

import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

export function ThemeAccountSync({ theme }: { theme: "LIGHT" | "DARK" | "SYSTEM" }) {
  const { setTheme } = useTheme();
  const applied = useRef(false);

  useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    setTheme(theme.toLowerCase());
  }, [setTheme, theme]);

  return null;
}
