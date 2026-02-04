"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useTranslations } from "next-intl";
import { ReactNode } from "react";

interface RequireWalletProps {
  children: ReactNode;
}

export function RequireWallet({ children }: RequireWalletProps) {
  const { connected } = useWallet();
  const te = useTranslations("errors");

  if (!connected) {
    return (
      <div className="backdrop-blur-md bg-white/70 border border-slate-200/60 rounded-2xl shadow-lg text-center py-12 px-6">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-[#9945FF]/10 to-[#14F195]/10 flex items-center justify-center">
          <svg className="w-8 h-8 text-[#9945FF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
        </div>
        <p className="text-slate-500 font-medium">{te("wallet_not_connected")}</p>
      </div>
    );
  }

  return <>{children}</>;
}
