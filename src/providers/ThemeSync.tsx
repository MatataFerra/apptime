"use client";

import { useEffect, useLayoutEffect } from "react";

import { applyTheme, isThemePreference, readThemeCookie, showTheme } from "@/utils/theme";
import useUser from "@/hooks/useUser";

/**
 * Keeps the page in step with the theme saved in the account (so a new
 * device picks it up) and with the phone's setting when it's "system".
 */
function ThemeSync() {
  const { data: user } = useUser();
  const saved = user?.config?.theme;

  // Next draws the 404 page in the browser, where THEME_SCRIPT doesn't run.
  useLayoutEffect(() => showTheme(readThemeCookie()), []);

  useEffect(() => {
    if (isThemePreference(saved) && saved !== readThemeCookie()) applyTheme(saved);
  }, [saved]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function onChange() {
      if (readThemeCookie() === "system") applyTheme("system");
    }
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return null;
}

export default ThemeSync;
