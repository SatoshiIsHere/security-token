"use client";

import { useTransition } from "react";
import { useLocale } from "next-intl";

export function LanguageSwitcher() {
  const locale = useLocale();
  const [isPending, startTransition] = useTransition();

  const switchLocale = (newLocale: string) => {
    startTransition(() => {
      document.cookie = `locale=${newLocale};path=/;max-age=31536000`;
      window.location.reload();
    });
  };

  return (
    <div className="flex items-center gap-0.5 backdrop-blur-sm bg-slate-200/50 border border-slate-300/50 rounded-lg p-0.5 shadow-sm">
      <button
        onClick={() => switchLocale("ko")}
        disabled={isPending}
        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all duration-200 ${
          locale === "ko"
            ? "bg-gradient-to-r from-[#9945FF] to-[#7C3AED] text-white shadow-sm"
            : "text-slate-600 hover:text-slate-800 hover:bg-slate-300/50"
        }`}
      >
        한국어
      </button>
      <button
        onClick={() => switchLocale("en")}
        disabled={isPending}
        className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all duration-200 ${
          locale === "en"
            ? "bg-gradient-to-r from-[#9945FF] to-[#7C3AED] text-white shadow-sm"
            : "text-slate-600 hover:text-slate-800 hover:bg-slate-300/50"
        }`}
      >
        EN
      </button>
    </div>
  );
}
