"use client";

import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/", label: "Dashboard" },
  { href: "/identity", label: "Identity" },
  { href: "/compliance", label: "Compliance" },
  { href: "/token", label: "Token" },
  { href: "/admin", label: "Admin" },
  { href: "/multisig", label: "Multi-Sig" },
];

export function Header() {
  const pathname = usePathname();

  return (
    <header className="border-b border-slate-700/50 bg-dark-200/80 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2">
              <div className="w-8 h-8 bg-gradient-to-br from-primary-400 to-primary-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">ST</span>
              </div>
              <span className="text-white font-semibold text-lg">Security Token</span>
            </Link>
            <nav className="hidden md:flex items-center gap-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    pathname === item.href
                      ? "bg-primary-600/20 text-primary-400"
                      : "text-slate-300 hover:text-white hover:bg-slate-700/50"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs text-slate-400 bg-slate-700/50 px-2 py-1 rounded">
              Devnet
            </span>
            <WalletMultiButton />
          </div>
        </div>
      </div>
    </header>
  );
}
