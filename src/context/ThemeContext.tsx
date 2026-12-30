import React, { createContext, useContext, useState, useEffect } from "react";
import { ColorTheme, ThemeMode, ThemeOption } from "../types";

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "keedohub-red",
    name: "Signal Red",
    tagline: "Obsidian & Signal Red",
    primaryColor: "#D91616",
    secondaryColor: "#B81010",
    badgeBg: "rgba(217, 22, 22, 0.14)",
    badgeText: "#FF4040",
    glowColor: "rgba(255, 30, 30, 0.24)",
  },
  {
    id: "flame-gold",
    name: "Amber",
    tagline: "Warm Studio Amber",
    primaryColor: "#B45309",
    secondaryColor: "#92400E",
    badgeBg: "rgba(180, 83, 9, 0.18)",
    badgeText: "#D97706",
    glowColor: "rgba(180, 83, 9, 0.34)",
  },
  {
    id: "neon-emerald",
    name: "Emerald",
    tagline: "Deep Forest Emerald",
    primaryColor: "#047857",
    secondaryColor: "#065F46",
    badgeBg: "rgba(4, 120, 87, 0.18)",
    badgeText: "#10B981",
    glowColor: "rgba(4, 120, 87, 0.34)",
  },
  {
    id: "royal-amethyst",
    name: "Amethyst",
    tagline: "Deep Velvet Amethyst",
    primaryColor: "#7E22CE",
    secondaryColor: "#6B21A8",
    badgeBg: "rgba(126, 34, 206, 0.18)",
    badgeText: "#A855F7",
    glowColor: "rgba(126, 34, 206, 0.34)",
  },
];

interface ThemeContextType {
  colorTheme: ColorTheme;
  themeMode: ThemeMode;
  setColorTheme: (theme: ColorTheme) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  currentThemeConfig: ThemeOption;
  themeOptions: ThemeOption[];
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [colorTheme, setColorThemeState] = useState<ColorTheme>(() => {
    try {
      const saved = localStorage.getItem("keedohub_color_theme") as ColorTheme;
      if (saved && THEME_OPTIONS.some((t) => t.id === saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return "keedohub-red"; // Default brand accent is Signal Red
  });

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("keedohub_theme_mode") as ThemeMode;
      if (saved === "light" || saved === "dark") {
        return saved;
      }
    } catch {
      // ignore
    }
    return "dark"; // Default is Obsidian dark mode
  });

  const setColorTheme = (theme: ColorTheme) => {
    setColorThemeState(theme);
    try {
      localStorage.setItem("keedohub_color_theme", theme);
    } catch {
      // ignore
    }
  };

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      localStorage.setItem("keedohub_theme_mode", mode);
    } catch {
      // ignore
    }
  };

  const toggleThemeMode = () => {
    const nextMode: ThemeMode = themeMode === "dark" ? "light" : "dark";
    setThemeMode(nextMode);
  };

  // Sync with HTML root classes, data attributes, native color-scheme, favicon & theme-color
  useEffect(() => {
    const root = document.documentElement;
    const activeConfig = THEME_OPTIONS.find((t) => t.id === colorTheme) || THEME_OPTIONS[0];

    root.setAttribute("data-theme", colorTheme);
    root.style.colorScheme = themeMode;

    if (themeMode === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", themeMode === "dark" ? "#080808" : "#F1EEE7");
    }

    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) {
      const accentHex = encodeURIComponent(activeConfig.primaryColor);
      const monoHex = encodeURIComponent(themeMode === "dark" ? "#F1EEE7" : "#080808");
      favicon.setAttribute(
        "href",
        `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='110 115 295 220'%3E%3Cpath d='M 120 126 H 226 L 126 226 L 226 326 H 120 Z' fill='${accentHex}'/%3E%3Cpath d='M 180 226 L 286 126 V 202 H 346 V 126 H 396 V 326 H 346 V 250 H 286 V 326 Z' fill='${monoHex}'/%3E%3C/svg%3E`
      );
    }
  }, [colorTheme, themeMode]);

  // Respect runtime OS theme changes when user has not explicitly saved a preference
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (e: MediaQueryListEvent) => {
      try {
        const saved = localStorage.getItem("keedohub_theme_mode");
        if (saved !== "light" && saved !== "dark") {
          setThemeModeState(e.matches ? "dark" : "light");
        }
      } catch {
        // ignore
      }
    };
    mq.addEventListener?.("change", handleChange);
    return () => mq.removeEventListener?.("change", handleChange);
  }, []);

  // Keep theme palette & mode synchronized across open tabs
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "keedohub_color_theme" && e.newValue && THEME_OPTIONS.some((t) => t.id === e.newValue)) {
        setColorThemeState(e.newValue as ColorTheme);
      } else if (e.key === "keedohub_theme_mode" && (e.newValue === "light" || e.newValue === "dark")) {
        setThemeModeState(e.newValue);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const currentThemeConfig = THEME_OPTIONS.find((t) => t.id === colorTheme) || THEME_OPTIONS[0];

  return (
    <ThemeContext.Provider
      value={{
        colorTheme,
        themeMode,
        setColorTheme,
        setThemeMode,
        toggleThemeMode,
        currentThemeConfig,
        themeOptions: THEME_OPTIONS,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
