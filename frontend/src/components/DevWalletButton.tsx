"use client";

import { useWallet } from "./WalletProvider";
import { Wallet, LogOut, Loader2, Coins, AlertCircle } from "lucide-react";
import { useState } from "react";

export function DevWalletButton() {
  const { publicKey, connected, connecting, connect, disconnect, balance, requestAirdrop, walletMode, isPhantomAvailable } = useWallet();
  const [airdropping, setAirdropping] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const handleConnect = async (mode: "demo" | "phantom") => {
    setConnectError(null);
    setShowOptions(false);
    try {
      await connect(mode);
    } catch (e: any) {
      setConnectError(e.message || "Connection failed");
      setTimeout(() => setConnectError(null), 5000);
    }
  };

  const handleAirdrop = async () => {
    setAirdropping(true);
    try {
      await requestAirdrop();
    } catch {}
    finally {
      setAirdropping(false);
    }
  };

  if (!connected) {
    return (
      <div className="relative">
        {connectError && (
          <div className="absolute bottom-full right-0 mb-2 w-64 px-3 py-2.5 backdrop-blur-md bg-red-50/90 border border-red-200/60 rounded-xl shadow-lg z-50 animate-in slide-in-from-top-2">
            <div className="flex items-start gap-2">
              <div className="p-1 rounded-lg bg-red-100">
                <AlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
              </div>
              <span className="text-xs text-red-600 font-medium">{connectError}</span>
            </div>
          </div>
        )}
        <button
          onClick={() => setShowOptions(!showOptions)}
          disabled={connecting}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#9945FF] to-[#7C3AED] hover:from-[#8B3DEF] hover:to-[#6D28D9] text-white rounded-xl text-sm font-semibold transition-all shadow-lg hover:shadow-xl"
        >
          {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
          Connect
        </button>
        {showOptions && (
          <div className="absolute top-full right-0 mt-2 w-52 backdrop-blur-xl bg-white/90 border border-slate-200/60 rounded-xl shadow-xl overflow-hidden z-50 animate-in slide-in-from-top-2">
            <button
              onClick={() => handleConnect("demo")}
              className="w-full px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100/80 transition-colors flex items-center gap-3"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#9945FF]/10 to-[#14F195]/10 flex items-center justify-center">
                <Wallet className="w-4 h-4 text-[#9945FF]" />
              </div>
              Demo Wallet
            </button>
            {isPhantomAvailable && (
              <button
                onClick={() => handleConnect("phantom")}
                className="w-full px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-100/80 transition-colors border-t border-slate-200/60 flex items-center gap-3"
              >
                <div className="w-8 h-8 rounded-lg bg-[#AB9FF2]/10 flex items-center justify-center">
                  <svg className="w-4 h-4" viewBox="0 0 128 128" fill="#AB9FF2">
                    <circle cx="64" cy="64" r="64"/>
                  </svg>
                </div>
                Phantom Wallet
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] px-2 py-1 backdrop-blur-sm bg-slate-100/80 border border-slate-200/60 rounded-lg text-slate-600 font-semibold">
        {walletMode === "demo" ? "Demo" : "Phantom"}
      </span>
      <span className="text-xs text-emerald-600 font-mono font-semibold">
        {balance?.toFixed(2) ?? "..."} SOL
      </span>
      <button
        onClick={handleAirdrop}
        disabled={airdropping}
        className="p-1.5 rounded-lg backdrop-blur-sm bg-amber-50/80 border border-amber-200/60 text-amber-600 hover:bg-amber-100/80 disabled:opacity-50 transition-colors"
        title="Airdrop 2 SOL"
      >
        {airdropping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Coins className="w-3.5 h-3.5" />}
      </button>
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 backdrop-blur-sm bg-slate-100/80 border border-slate-200/60 rounded-lg">
        <span className="text-xs text-slate-700 font-mono font-medium">
          {publicKey?.toBase58().slice(0, 4)}..{publicKey?.toBase58().slice(-4)}
        </span>
        <button onClick={disconnect} className="p-1 hover:bg-slate-200/80 rounded-md transition-colors" title="Disconnect">
          <LogOut className="w-3 h-3 text-slate-500" />
        </button>
      </div>
    </div>
  );
}
