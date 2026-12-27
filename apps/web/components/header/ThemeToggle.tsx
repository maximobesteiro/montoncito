"use client";

import { useState, useRef, useEffect } from "react";
import { useTheme } from "../ThemeProvider";
import { headerButton, HeaderIcon } from "./HeaderControl";

type Theme = "light" | "dark" | "system";

const modes: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

export function ThemeToggle() {
  const { theme, setTheme, mounted } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () =>
        document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [isOpen]);

  // Close on escape key
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [isOpen]);

  // Don't render until mounted to prevent hydration mismatch
  if (!mounted) {
    return null; // or return a placeholder/skeleton
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`${headerButton} w-11 aria-expanded:bg-current/10`}
        title={`Display mode: ${modes[theme]}`}
        aria-label="Toggle theme"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <HeaderIcon name={theme} />
      </button>

      {isOpen && (
        <ul
          role="listbox"
          aria-label="Display mode"
          className="absolute right-0 top-full z-50 mt-1 rounded border border-current bg-card p-1"
        >
          {(Object.keys(modes) as Theme[]).map((mode) => (
            <li key={mode}>
              <button
                type="button"
                role="option"
                aria-selected={theme === mode}
                onClick={() => {
                  setTheme(mode);
                  setIsOpen(false);
                }}
                className="flex h-10 w-full cursor-pointer items-center gap-2 rounded px-2 text-sm font-normal hover:bg-current/10 focus-visible:outline-2"
              >
                <HeaderIcon name={mode} />
                <span className="flex-1 text-left">{modes[mode]}</span>
                <span className="w-5">
                  {theme === mode && <HeaderIcon name="check" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
