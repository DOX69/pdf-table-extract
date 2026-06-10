"use client";

import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

import { useTheme } from "@/components/providers/ThemeProvider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`relative flex h-8 w-16 cursor-pointer items-center rounded-full border border-slate-300 bg-slate-200 p-1 transition-colors duration-300 dark:border-slate-700 dark:bg-slate-800 ${className}`}
      aria-label={theme === "light" ? "Activer le mode sombre" : "Activer le mode clair"}
    >
      <div className="absolute left-1.5 flex items-center justify-center text-slate-500 transition-colors duration-300 dark:text-slate-400">
        <Moon className="h-4.5 w-4.5" />
      </div>
      <div className="absolute right-1.5 flex items-center justify-center text-slate-400 transition-colors duration-300 dark:text-slate-200">
        <Sun className="h-4.5 w-4.5" />
      </div>
      <motion.div
        className="z-10 h-6 w-6 rounded-full bg-white shadow-md dark:bg-slate-900"
        layout
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        animate={{
          x: theme === "light" ? 30 : 0,
        }}
      />
    </button>
  );
}
