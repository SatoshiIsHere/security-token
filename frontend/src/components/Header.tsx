"use client";

import Link from "next/link";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { DevWalletButton } from "./DevWalletButton";

export function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/60 bg-white/70 backdrop-blur-xl shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative">
              <div className="w-10 h-10 bg-gradient-to-br from-[#9945FF] to-[#14F195] rounded-xl flex items-center justify-center shadow-lg group-hover:shadow-xl group-hover:scale-105 transition-all">
                {/* SolR Logo - l과 R이 연결된 형태 */}
                <svg className="w-6 h-6" viewBox="0 0 32 32" fill="none">
                  {/* l 세로선 */}
                  <path
                    d="M8 6V26"
                    stroke="white"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  {/* R의 상단 곡선 (l과 연결) */}
                  <path
                    d="M8 6H18C22 6 25 9 25 13C25 17 22 20 18 20H8"
                    stroke="white"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                  {/* R의 대각선 다리 */}
                  <path
                    d="M16 20L25 26"
                    stroke="white"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <div className="absolute -inset-1 bg-gradient-to-br from-[#9945FF]/30 to-[#14F195]/30 rounded-xl blur-lg opacity-0 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#9945FF] to-[#14F195] font-extrabold text-xl tracking-tight">Sol</span>
              <span className="text-slate-900 font-extrabold text-xl tracking-tight">RWA</span>
            </div>
          </Link>

          {/* Right side */}
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg backdrop-blur-sm bg-emerald-50/80 border border-emerald-200/60">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
              <span className="text-xs font-semibold text-emerald-600">Devnet</span>
            </div>
            <DevWalletButton />
          </div>
        </div>
      </div>
    </header>
  );
}
