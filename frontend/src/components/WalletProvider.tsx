"use client";

import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import { Connection, Keypair, PublicKey, Transaction, VersionedTransaction, LAMPORTS_PER_SOL, clusterApiUrl } from "@solana/web3.js";
import { DEMO_KEYPAIR } from "@/lib/demoWallet";

const connection = new Connection(clusterApiUrl("devnet"), "confirmed");

type WalletMode = "demo" | "phantom" | null;

interface WalletContextType {
  publicKey: PublicKey | null;
  connected: boolean;
  connecting: boolean;
  connection: Connection;
  walletMode: WalletMode;
  connect: (mode?: "demo" | "phantom") => Promise<void>;
  disconnect: () => void;
  signTransaction: <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>;
  signAllTransactions: <T extends Transaction | VersionedTransaction>(txs: T[]) => Promise<T[]>;
  balance: number | null;
  requestAirdrop: () => Promise<void>;
  isPhantomAvailable: boolean;
}

const WalletContext = createContext<WalletContextType | null>(null);

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within WalletProvider");
  return ctx;
}

export function useConnection() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useConnection must be used within WalletProvider");
  return { connection: ctx.connection };
}

// Phantom wallet interface
declare global {
  interface Window {
    solana?: {
      isPhantom?: boolean;
      connect: () => Promise<{ publicKey: PublicKey }>;
      disconnect: () => Promise<void>;
      signTransaction: <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>;
      signAllTransactions: <T extends Transaction | VersionedTransaction>(txs: T[]) => Promise<T[]>;
      publicKey: PublicKey | null;
      on: (event: string, callback: () => void) => void;
      off: (event: string, callback: () => void) => void;
    };
  }
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [walletMode, setWalletMode] = useState<WalletMode>(null);
  const [keypair, setKeypair] = useState<Keypair | null>(null);
  const [phantomPublicKey, setPhantomPublicKey] = useState<PublicKey | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [isPhantomAvailable, setIsPhantomAvailable] = useState(false);

  // Check for Phantom
  useEffect(() => {
    const checkPhantom = () => {
      setIsPhantomAvailable(!!window.solana?.isPhantom);
    };
    checkPhantom();
    // Check again after a short delay (Phantom might load async)
    const timeout = setTimeout(checkPhantom, 1000);
    return () => clearTimeout(timeout);
  }, []);

  const publicKey = walletMode === "demo" ? keypair?.publicKey ?? null : phantomPublicKey;
  const connected = walletMode !== null && publicKey !== null;

  const fetchBalance = useCallback(async () => {
    if (!publicKey) {
      setBalance(null);
      return;
    }
    try {
      const bal = await connection.getBalance(publicKey);
      setBalance(bal / LAMPORTS_PER_SOL);
    } catch {
      setBalance(null);
    }
  }, [publicKey]);

  useEffect(() => {
    if (connected) {
      fetchBalance();
      const interval = setInterval(fetchBalance, 10000);
      return () => clearInterval(interval);
    }
  }, [connected, fetchBalance]);

  // Listen for Phantom disconnect
  useEffect(() => {
    if (walletMode === "phantom" && window.solana) {
      const handleDisconnect = () => {
        setWalletMode(null);
        setPhantomPublicKey(null);
        setBalance(null);
      };
      window.solana.on("disconnect", handleDisconnect);
      return () => {
        window.solana?.off("disconnect", handleDisconnect);
      };
    }
  }, [walletMode]);

  const connect = useCallback(async (mode: "demo" | "phantom" = "demo") => {
    setConnecting(true);
    try {
      if (mode === "demo") {
        setKeypair(DEMO_KEYPAIR);
        setWalletMode("demo");
        setPhantomPublicKey(null);
      } else if (mode === "phantom") {
        if (!window.solana?.isPhantom) {
          throw new Error("Phantom wallet not found. Please install Phantom.");
        }
        const response = await window.solana.connect();
        setPhantomPublicKey(response.publicKey);
        setWalletMode("phantom");
        setKeypair(null);
      }
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    if (walletMode === "phantom" && window.solana) {
      await window.solana.disconnect();
    }
    setWalletMode(null);
    setKeypair(null);
    setPhantomPublicKey(null);
    setBalance(null);
  }, [walletMode]);

  const signTransaction = useCallback(async <T extends Transaction | VersionedTransaction>(tx: T): Promise<T> => {
    console.log("[signTransaction] walletMode:", walletMode, "keypair:", keypair?.publicKey.toBase58());

    if (walletMode === "demo") {
      if (!keypair) throw new Error("Demo wallet not connected");
      if (tx instanceof Transaction) {
        console.log("[signTransaction] Before - feePayer:", tx.feePayer?.toBase58(), "blockhash:", tx.recentBlockhash);

        // Ensure feePayer is set before signing
        if (!tx.feePayer) {
          tx.feePayer = keypair.publicKey;
        }
        // Get recent blockhash if not set
        if (!tx.recentBlockhash) {
          const { blockhash } = await connection.getLatestBlockhash();
          tx.recentBlockhash = blockhash;
        }

        console.log("[signTransaction] After - feePayer:", tx.feePayer?.toBase58(), "blockhash:", tx.recentBlockhash);
        tx.partialSign(keypair);
        console.log("[signTransaction] Signed successfully");
      } else {
        tx.sign([keypair]);
      }
      return tx;
    } else if (walletMode === "phantom") {
      if (!window.solana) throw new Error("Phantom not available");
      return await window.solana.signTransaction(tx);
    }
    throw new Error("Wallet not connected");
  }, [walletMode, keypair]);

  const signAllTransactions = useCallback(async <T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]> => {
    if (walletMode === "demo") {
      return Promise.all(txs.map(tx => signTransaction(tx)));
    } else if (walletMode === "phantom") {
      if (!window.solana) throw new Error("Phantom not available");
      return await window.solana.signAllTransactions(txs);
    }
    throw new Error("Wallet not connected");
  }, [walletMode, signTransaction]);

  const requestAirdrop = useCallback(async () => {
    if (!publicKey) return;
    try {
      const sig = await connection.requestAirdrop(publicKey, 2 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      await fetchBalance();
    } catch (e: any) {
      console.error("Airdrop failed:", e);
      try {
        const sig = await connection.requestAirdrop(publicKey, 1 * LAMPORTS_PER_SOL);
        await connection.confirmTransaction(sig, "confirmed");
        await fetchBalance();
      } catch {
        throw new Error("Devnet airdrop unavailable. Please try again later or use https://faucet.solana.com");
      }
    }
  }, [publicKey, fetchBalance]);

  return (
    <WalletContext.Provider value={{
      publicKey,
      connected,
      connecting,
      connection,
      walletMode,
      connect,
      disconnect,
      signTransaction,
      signAllTransactions,
      balance,
      requestAirdrop,
      isPhantomAvailable,
    }}>
      {children}
    </WalletContext.Provider>
  );
}
