"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { useIdentityRegistryProgram } from "@/lib/useProgram";
import {
  getIdentityRegistryPDA,
  getTrustedIssuerPDA,
  getIdentityPDA,
  getClaimPDA,
} from "@/lib/pda";
import { CLAIM_TOPICS, INVESTOR_CLASSES, JURISDICTIONS } from "@/lib/constants";
import { BN } from "@coral-xyz/anchor";

export default function IdentityPage() {
  const { publicKey, connected } = useWallet();
  const { connection } = useConnection();
  const program = useIdentityRegistryProgram();

  const [mintAddress, setMintAddress] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [issuerAddress, setIssuerAddress] = useState("");
  const [investorClass, setInvestorClass] = useState<number>(INVESTOR_CLASSES.ACCREDITED);
  const [jurisdiction, setJurisdiction] = useState<number>(JURISDICTIONS.US);
  const [claimTopic, setClaimTopic] = useState<number>(CLAIM_TOPICS.KYC);
  const [claimUri, setClaimUri] = useState("https://kyc.example.com/verification");
  const [claimValidUntil, setClaimValidUntil] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [registryInfo, setRegistryInfo] = useState<{
    authority: string;
    tokenMint: string;
    identityCount: string;
    requiredClaimTopics: number[];
  } | null>(null);

  const [identityInfo, setIdentityInfo] = useState<{
    wallet: string;
    investorClass: number;
    jurisdiction: number;
    isVerified: boolean;
    createdAt: string;
  } | null>(null);

  const showStatus = (type: "success" | "error", message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 5000);
  };

  const initializeRegistry = async () => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [registry] = getIdentityRegistryPDA(mint);

      const tx = await program.methods
        .initializeRegistry([CLAIM_TOPICS.KYC])
        .accounts({
          authority: publicKey,
          tokenMint: mint,
          registry,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Registry initialized! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchRegistry = async () => {
    if (!program || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [registry] = getIdentityRegistryPDA(mint);
      const data = await (program.account as any).identityRegistry.fetch(registry);
      setRegistryInfo({
        authority: data.authority.toBase58(),
        tokenMint: data.tokenMint.toBase58(),
        identityCount: data.identityCount.toString(),
        requiredClaimTopics: data.requiredClaimTopics,
      });
      showStatus("success", "Registry fetched successfully");
    } catch (error: unknown) {
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const addTrustedIssuer = async () => {
    if (!program || !publicKey || !mintAddress || !issuerAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const issuer = new PublicKey(issuerAddress);
      const [registry] = getIdentityRegistryPDA(mint);
      const [trustedIssuer] = getTrustedIssuerPDA(registry, issuer);

      const tx = await program.methods
        .addTrustedIssuer(issuer, [CLAIM_TOPICS.KYC, CLAIM_TOPICS.ACCREDITATION])
        .accounts({
          authority: publicKey,
          registry,
          trustedIssuer,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Trusted issuer added! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const registerIdentity = async () => {
    if (!program || !publicKey || !mintAddress || !walletAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const wallet = new PublicKey(walletAddress);
      const [registry] = getIdentityRegistryPDA(mint);
      const [identity] = getIdentityPDA(registry, wallet);

      const tx = await program.methods
        .registerIdentity(investorClass, jurisdiction)
        .accounts({
          authority: publicKey,
          registry,
          wallet,
          identity,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Identity registered! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchIdentity = async () => {
    if (!program || !mintAddress || !walletAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const wallet = new PublicKey(walletAddress);
      const [registry] = getIdentityRegistryPDA(mint);
      const [identity] = getIdentityPDA(registry, wallet);
      const data = await (program.account as any).identity.fetch(identity);

      setIdentityInfo({
        wallet: data.wallet.toBase58(),
        investorClass: data.investorClass,
        jurisdiction: data.jurisdiction,
        isVerified: data.isVerified,
        createdAt: new Date(data.createdAt.toNumber() * 1000).toLocaleString(),
      });
      showStatus("success", "Identity fetched successfully");
    } catch (error: unknown) {
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const addClaim = async () => {
    if (!program || !publicKey || !mintAddress || !walletAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const wallet = new PublicKey(walletAddress);
      const [registry] = getIdentityRegistryPDA(mint);
      const [trustedIssuer] = getTrustedIssuerPDA(registry, publicKey);
      const [identity] = getIdentityPDA(registry, wallet);
      const [claim] = getClaimPDA(identity, claimTopic);

      const dataHash = new Uint8Array(32);
      crypto.getRandomValues(dataHash);

      const validUntil = claimValidUntil
        ? new BN(Math.floor(new Date(claimValidUntil).getTime() / 1000))
        : new BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60);

      const tx = await program.methods
        .addClaim(claimTopic, Array.from(dataHash), claimUri, validUntil)
        .accounts({
          issuerSigner: publicKey,
          registry,
          trustedIssuer,
          identity,
          claim,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Claim added! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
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
      840: "United States",
      410: "South Korea",
      702: "Singapore",
      999: "European Union",
      392: "Japan",
      344: "Hong Kong",
      756: "Switzerland",
    };
    return names[code] || `Code ${code}`;
  };

  if (!connected) {
    return (
      <div className="card text-center py-12">
        <p className="text-slate-400">Connect your wallet to manage identities</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Identity Registry</h1>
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
          <h2 className="text-lg font-semibold text-white mb-4">Initialize Registry</h2>
          <p className="text-slate-400 text-sm mb-4">
            Create a new identity registry for a token mint. Required claim topics: KYC
          </p>
          <div className="flex gap-2">
            <button onClick={initializeRegistry} disabled={loading || !mintAddress} className="btn-primary flex-1">
              {loading ? "Processing..." : "Initialize Registry"}
            </button>
            <button onClick={fetchRegistry} disabled={loading || !mintAddress} className="btn-secondary">
              Fetch
            </button>
          </div>
          {registryInfo && (
            <div className="mt-4 p-3 bg-dark-200 rounded-lg text-sm space-y-1">
              <p><span className="text-slate-400">Authority:</span> <code className="text-primary-400">{registryInfo.authority.slice(0, 20)}...</code></p>
              <p><span className="text-slate-400">Identity Count:</span> <span className="text-white">{registryInfo.identityCount}</span></p>
              <p><span className="text-slate-400">Required Topics:</span> <span className="text-white">{registryInfo.requiredClaimTopics.join(", ")}</span></p>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Add Trusted Issuer</h2>
          <p className="text-slate-400 text-sm mb-4">
            Register a trusted KYC/claim issuer for this registry
          </p>
          <input
            type="text"
            placeholder="Issuer Wallet Address"
            value={issuerAddress}
            onChange={(e) => setIssuerAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <button onClick={addTrustedIssuer} disabled={loading || !mintAddress || !issuerAddress} className="btn-primary w-full">
            {loading ? "Processing..." : "Add Trusted Issuer"}
          </button>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Register Identity</h2>
          <p className="text-slate-400 text-sm mb-4">
            Register a new investor identity
          </p>
          <input
            type="text"
            placeholder="Investor Wallet Address"
            value={walletAddress}
            onChange={(e) => setWalletAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label className="text-sm text-slate-400 block mb-1">Investor Class</label>
              <select
                value={investorClass}
                onChange={(e) => setInvestorClass(Number(e.target.value))}
                className="input w-full"
              >
                {Object.entries(INVESTOR_CLASSES).map(([name, value]) => (
                  <option key={value} value={value}>{name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm text-slate-400 block mb-1">Jurisdiction</label>
              <select
                value={jurisdiction}
                onChange={(e) => setJurisdiction(Number(e.target.value))}
                className="input w-full"
              >
                {Object.entries(JURISDICTIONS).map(([name, value]) => (
                  <option key={value} value={value}>{name} ({value})</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={registerIdentity} disabled={loading || !mintAddress || !walletAddress} className="btn-primary flex-1">
              {loading ? "Processing..." : "Register Identity"}
            </button>
            <button onClick={fetchIdentity} disabled={loading || !mintAddress || !walletAddress} className="btn-secondary">
              Fetch
            </button>
          </div>
          {identityInfo && (
            <div className="mt-4 p-3 bg-dark-200 rounded-lg text-sm space-y-1">
              <p><span className="text-slate-400">Wallet:</span> <code className="text-primary-400">{identityInfo.wallet.slice(0, 20)}...</code></p>
              <p><span className="text-slate-400">Class:</span> <span className="text-white">{getInvestorClassName(identityInfo.investorClass)}</span></p>
              <p><span className="text-slate-400">Jurisdiction:</span> <span className="text-white">{getJurisdictionName(identityInfo.jurisdiction)}</span></p>
              <p><span className="text-slate-400">Verified:</span> <span className={identityInfo.isVerified ? "text-green-400" : "text-yellow-400"}>{identityInfo.isVerified ? "Yes" : "No"}</span></p>
              <p><span className="text-slate-400">Created:</span> <span className="text-white">{identityInfo.createdAt}</span></p>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Add Claim</h2>
          <p className="text-slate-400 text-sm mb-4">
            Issue a claim to an identity (requires trusted issuer)
          </p>
          <input
            type="text"
            placeholder="Identity Wallet Address"
            value={walletAddress}
            onChange={(e) => setWalletAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <select
            value={claimTopic}
            onChange={(e) => setClaimTopic(Number(e.target.value))}
            className="input w-full mb-3"
          >
            {Object.entries(CLAIM_TOPICS).map(([name, value]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Claim URI (e.g., https://kyc.example.com/proof)"
            value={claimUri}
            onChange={(e) => setClaimUri(e.target.value)}
            className="input w-full mb-3"
          />
          <input
            type="datetime-local"
            placeholder="Valid Until"
            value={claimValidUntil}
            onChange={(e) => setClaimValidUntil(e.target.value)}
            className="input w-full mb-3"
          />
          <button onClick={addClaim} disabled={loading || !mintAddress || !walletAddress} className="btn-primary w-full">
            {loading ? "Processing..." : "Add Claim"}
          </button>
        </div>
      </div>
    </div>
  );
}
