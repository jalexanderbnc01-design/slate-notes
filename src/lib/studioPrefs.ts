/**
 * Slate Notes — Studio Visual & Workspace Preferences (Phase 2)
 * Manages interface density (Compact 26px / Standard 30px / Comfortable 36px),
 * frosted glass materials, and deep-linked Settings navigation.
 */

import { useEffect, useState } from "react";

export type UIDensity = "compact" | "standard" | "comfortable";

export const DENSITY_ROW_HEIGHTS: Record<UIDensity, number> = {
  compact: 26,
  standard: 30,
  comfortable: 36,
};

export const UI_DENSITY_KEY = "slate_notes_ui_density_v1";
export const GLASS_BLUR_KEY = "slate_notes_glass_blur_v1";

function readDensity(): UIDensity {
  try {
    const raw = window.localStorage.getItem(UI_DENSITY_KEY);
    if (raw === "compact" || raw === "standard" || raw === "comfortable") {
      return raw;
    }
  } catch {
    /* storage unavailable */
  }
  return "standard";
}

function readGlassBlur(): boolean {
  try {
    return window.localStorage.getItem(GLASS_BLUR_KEY) !== "false";
  } catch {
    return true;
  }
}

export function applyStudioPrefsToDocument(
  density: UIDensity = readDensity(),
  glassBlur: boolean = readGlassBlur()
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-sn-density", density);
  root.style.setProperty("--sn-row-height", `${DENSITY_ROW_HEIGHTS[density]}px`);
  root.setAttribute("data-sn-glass", glassBlur ? "on" : "off");
}

export function getUIDensity(): UIDensity {
  return readDensity();
}

export function setUIDensity(density: UIDensity): void {
  try {
    window.localStorage.setItem(UI_DENSITY_KEY, density);
  } catch {
    /* storage unavailable */
  }
  applyStudioPrefsToDocument(density, readGlassBlur());
  window.dispatchEvent(new CustomEvent("slate-notes:studio-prefs-changed"));
}

export function getGlassBlurEnabled(): boolean {
  return readGlassBlur();
}

export function setGlassBlurEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(GLASS_BLUR_KEY, enabled ? "true" : "false");
  } catch {
    /* storage unavailable */
  }
  applyStudioPrefsToDocument(readDensity(), enabled);
  window.dispatchEvent(new CustomEvent("slate-notes:studio-prefs-changed"));
}

export function openUnifiedSettings(category: string, section?: string): void {
  window.dispatchEvent(
    new CustomEvent("slate-notes:open-settings", {
      detail: { category, section },
    })
  );
}

export function useStudioPrefs() {
  const [density, setDensityState] = useState<UIDensity>(() => readDensity());
  const [glassBlur, setGlassBlurState] = useState<boolean>(() => readGlassBlur());

  useEffect(() => {
    applyStudioPrefsToDocument(density, glassBlur);
    const sync = () => {
      setDensityState(readDensity());
      setGlassBlurState(readGlassBlur());
    };
    window.addEventListener("slate-notes:studio-prefs-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("slate-notes:studio-prefs-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, [density, glassBlur]);

  return {
    density,
    setDensity: setUIDensity,
    glassBlur,
    setGlassBlur: setGlassBlurEnabled,
    rowHeightPx: DENSITY_ROW_HEIGHTS[density],
  };
}
