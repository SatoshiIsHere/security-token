"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useComplianceProgram } from "@/lib/useProgram";
import { getComplianceConfigPDA, getHolderRecordPDA } from "@/lib/pda";
import { INVESTOR_CLASSES, JURISDICTIONS } from "@/lib/constants";
import { BN } from "@coral-xyz/anchor";

export default function CompliancePage() {
  const { publicKey, connected } = useWallet();
  const { connection } = useConnection();
  const program = useComplianceProgram();

  const [mintAddress, setMintAddress] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [maxInvestors, setMaxInvestors] = useState("100");
  const [lockUpPeriod, setLockUpPeriod] = useState("0");
  const [minInvestorClass, setMinInvestorClass] = useState<number>(0);
  const [selectedJurisdictions, setSelectedJurisdictions] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [configInfo, setConfigInfo] = useState<{
    authority: string;
    tokenMint: string;
    maxInvestors: number;
    currentInvestors: number;
    lockUpPeriod: string;
    minInvestorClass: number;
    allowedJurisdictions: number[];
    paused: boolean;
  } | null>(null);

  const [holderInfo, setHolderInfo] = useState<{
    wallet: string;
    acquisitionDate: string;
    lockedUntil: string;
  } | null>(null);

  const showStatus = (type: "success" | "error", message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 5000);
  };

  const initializeCompliance = async () => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [complianceConfig] = getComplianceConfigPDA(mint);

      const lockUpSeconds = new BN(parseInt(lockUpPeriod) * 24 * 60 * 60);

      const tx = await program.methods
        .initializeCompliance(
          parseInt(maxInvestors),
          lockUpSeconds,
          minInvestorClass,
          selectedJurisdictions
        )
        .accounts({
          authority: publicKey,
          tokenMint: mint,
          complianceConfig,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Compliance initialized! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchConfig = async () => {
    if (!program || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [complianceConfig] = getComplianceConfigPDA(mint);
      const data = await (program.account as any).complianceConfig.fetch(complianceConfig);

      const lockUpDays = data.lockUpPeriod.toNumber() / (24 * 60 * 60);
      setConfigInfo({
        authority: data.authority.toBase58(),
        tokenMint: data.tokenMint.toBase58(),
        maxInvestors: data.maxInvestors,
        currentInvestors: data.currentInvestors,
        lockUpPeriod: `${lockUpDays} days`,
        minInvestorClass: data.minInvestorClass,
        allowedJurisdictions: data.allowedJurisdictions,
        paused: data.paused,
      });
      showStatus("success", "Config fetched successfully");
    } catch (error: unknown) {
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const registerHolder = async () => {
    if (!program || !publicKey || !mintAddress || !walletAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const wallet = new PublicKey(walletAddress);
      const [complianceConfig] = getComplianceConfigPDA(mint);
      const [holderRecord] = getHolderRecordPDA(complianceConfig, wallet);

      const tx = await program.methods
        .registerHolder()
        .accounts({
          authority: publicKey,
          complianceConfig,
          wallet,
          holderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Holder registered! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchHolder = async () => {
    if (!program || !mintAddress || !walletAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const wallet = new PublicKey(walletAddress);
      const [complianceConfig] = getComplianceConfigPDA(mint);
      const [holderRecord] = getHolderRecordPDA(complianceConfig, wallet);
      const data = await (program.account as any).holderRecord.fetch(holderRecord);

      setHolderInfo({
        wallet: data.wallet.toBase58(),
        acquisitionDate: new Date(data.acquisitionDate.toNumber() * 1000).toLocaleString(),
        lockedUntil: new Date(data.lockedUntil.toNumber() * 1000).toLocaleString(),
      });
      showStatus("success", "Holder fetched successfully");
    } catch (error: unknown) {
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const pauseTransfers = async () => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [complianceConfig] = getComplianceConfigPDA(mint);

      const tx = await program.methods
        .pauseTransfers()
        .accounts({
          authority: publicKey,
          complianceConfig,
        })
        .rpc();

      showStatus("success", `Transfers paused! TX: ${tx.slice(0, 20)}...`);
      await fetchConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const unpauseTransfers = async () => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [complianceConfig] = getComplianceConfigPDA(mint);

      const tx = await program.methods
        .unpauseTransfers()
        .accounts({
          authority: publicKey,
          complianceConfig,
        })
        .rpc();

      showStatus("success", `Transfers unpaused! TX: ${tx.slice(0, 20)}...`);
      await fetchConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const toggleJurisdiction = (code: number) => {
    setSelectedJurisdictions(prev =>
      prev.includes(code)
        ? prev.filter(j => j !== code)
        : [...prev, code]
    );
  };

  const getInvestorClassName = (classNum: number) => {
    const names: Record<number, string> = {
      0: "Retail",
      1: "Accredited",
      2: "Qualified Purchaser",
      3: "Institutional",
    };
    return names[classNum] || `Class ${classNum}`;
  };

  const getJurisdictionName = (code: number) => {
    const names: Record<number, string> = {
      0: "Global",
      840: "US",
      410: "KR",
      702: "SG",
      999: "EU",
      392: "JP",
      344: "HK",
      756: "CH",
    };
    return names[code] || `${code}`;
  };

  if (!connected) {
    return (
      <div className="card text-center py-12">
        <p className="text-slate-400">Connect your wallet to manage compliance</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Compliance Configuration</h1>
      </div>

      {status && (
        <div
          className={`p-4 rounded-lg ${
            status.type === "success" ? "bg-green-900/50 text-green-400" : "bg-red-900/50 text-red-400"
          }`}
        >
          {status.message}
        </div>
      )}

      <div className="card">
        <h2 className="text-lg font-semibold text-white mb-4">Token Mint</h2>
        <input
          type="text"
          placeholder="Token Mint Address"
          value={mintAddress}
          onChange={(e) => setMintAddress(e.target.value)}
          className="input w-full"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Initialize Compliance</h2>
          <p className="text-slate-400 text-sm mb-4">
            Create compliance configuration for a token
          </p>
          <div className="space-y-3">
            <div>
              <label className="text-sm text-slate-400 block mb-1">Max Investors</label>
              <input
                type="number"
                placeholder="100"
                value={maxInvestors}
                onChange={(e) => setMaxInvestors(e.target.value)}
                className="input w-full"
              />
            </div>
            <div>
              <label className="text-sm text-slate-400 block mb-1">Lock-up Period (days)</label>
              <input
                type="number"
                placeholder="0"
                value={lockUpPeriod}
                onChange={(e) => setLockUpPeriod(e.target.value)}
                className="input w-full"
              />
            </div>
            <div>
              <label className="text-sm text-slate-400 block mb-1">Minimum Investor Class</label>
              <select
                value={minInvestorClass}
                onChange={(e) => setMinInvestorClass(Number(e.target.value))}
                className="input w-full"
              >
                {Object.entries(INVESTOR_CLASSES).map(([name, value]) => (
                  <option key={value} value={value}>{name} (Class {value})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-slate-400 block mb-1">Allowed Jurisdictions (empty = all)</label>
              <div className="flex flex-wrap gap-2">
                {Object.entries(JURISDICTIONS).map(([name, code]) => (
                  <button
                    key={code}
                    onClick={() => toggleJurisdiction(code)}
                    className={`px-3 py-1 rounded text-sm ${
                      selectedJurisdictions.includes(code)
                        ? "bg-primary-600 text-white"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={initializeCompliance} disabled={loading || !mintAddress} className="btn-primary flex-1">
              {loading ? "Processing..." : "Initialize Compliance"}
            </button>
            <button onClick={fetchConfig} disabled={loading || !mintAddress} className="btn-secondary">
              Fetch
            </button>
          </div>
          {configInfo && (
            <div className="mt-4 p-3 bg-dark-200 rounded-lg text-sm space-y-1">
              <p><span className="text-slate-400">Authority:</span> <code className="text-primary-400">{configInfo.authority.slice(0, 20)}...</code></p>
              <p><span className="text-slate-400">Investors:</span> <span className="text-white">{configInfo.currentInvestors} / {configInfo.maxInvestors}</span></p>
              <p><span className="text-slate-400">Lock-up:</span> <span className="text-white">{configInfo.lockUpPeriod}</span></p>
              <p><span className="text-slate-400">Min Class:</span> <span className="text-white">{getInvestorClassName(configInfo.minInvestorClass)}</span></p>
              <p><span className="text-slate-400">Jurisdictions:</span> <span className="text-white">
                {configInfo.allowedJurisdictions.length === 0
                  ? "All allowed"
                  : configInfo.allowedJurisdictions.map(j => getJurisdictionName(j)).join(", ")}
              </span></p>
              <p><span className="text-slate-400">Status:</span> <span className={configInfo.paused ? "text-red-400" : "text-green-400"}>{configInfo.paused ? "PAUSED" : "ACTIVE"}</span></p>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Transfer Controls</h2>
          <p className="text-slate-400 text-sm mb-4">
            Pause or unpause all transfers for this token
          </p>
          <div className="flex gap-2">
            <button
              onClick={pauseTransfers}
              disabled={loading || !mintAddress}
              className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50 transition-colors"
            >
              Pause Transfers
            </button>
            <button
              onClick={unpauseTransfers}
              disabled={loading || !mintAddress}
              className="flex-1 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg disabled:opacity-50 transition-colors"
            >
              Unpause Transfers
            </button>
          </div>
        </div>

        <div className="card lg:col-span-2">
          <h2 className="text-lg font-semibold text-white mb-4">Register Holder</h2>
          <p className="text-slate-400 text-sm mb-4">
            Register a wallet as an approved token holder (whitelist)
          </p>
          <div className="flex gap-3">
            <input
              type="text"
              placeholder="Holder Wallet Address"
              value={walletAddress}
              onChange={(e) => setWalletAddress(e.target.value)}
              className="input flex-1"
            />
            <button onClick={registerHolder} disabled={loading || !mintAddress || !walletAddress} className="btn-primary">
              {loading ? "Processing..." : "Register Holder"}
            </button>
            <button onClick={fetchHolder} disabled={loading || !mintAddress || !walletAddress} className="btn-secondary">
              Fetch
            </button>
          </div>
          {holderInfo && (
            <div className="mt-4 p-3 bg-dark-200 rounded-lg text-sm space-y-1">
              <p><span className="text-slate-400">Wallet:</span> <code className="text-primary-400">{holderInfo.wallet.slice(0, 20)}...</code></p>
              <p><span className="text-slate-400">Acquisition Date:</span> <span className="text-white">{holderInfo.acquisitionDate}</span></p>
              <p><span className="text-slate-400">Locked Until:</span> <span className="text-white">{holderInfo.lockedUntil}</span></p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
