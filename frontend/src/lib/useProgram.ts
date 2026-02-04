"use client";

import { AnchorProvider, Program, Idl } from "@coral-xyz/anchor";
import { useWallet, useConnection } from "@/components/WalletProvider";
import { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";

import identityRegistryIdl from "./idl/identity_registry.json";
import complianceIdl from "./idl/compliance.json";
import securityTokenIdl from "./idl/security_token.json";

interface AnchorWallet {
  publicKey: PublicKey;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
}

export function useProvider() {
  const { connection } = useConnection();
  const { publicKey, signTransaction, signAllTransactions } = useWallet();

  if (!publicKey || !signTransaction || !signAllTransactions) {
    return null;
  }

  const wallet: AnchorWallet = {
    publicKey,
    signTransaction,
    signAllTransactions,
  };

  return new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    skipPreflight: true,
    preflightCommitment: "confirmed",
  });
}

export function useIdentityRegistryProgram(): Program | null {
  const provider = useProvider();
  if (!provider) return null;

  return new Program(identityRegistryIdl as Idl, provider);
}

export function useComplianceProgram(): Program | null {
  const provider = useProvider();
  if (!provider) return null;

  return new Program(complianceIdl as Idl, provider);
}

export function useSecurityTokenProgram(): Program | null {
  const provider = useProvider();
  if (!provider) return null;

  return new Program(securityTokenIdl as Idl, provider);
}

export function usePrograms() {
  const identityRegistry = useIdentityRegistryProgram();
  const compliance = useComplianceProgram();
  const securityToken = useSecurityTokenProgram();

  return {
    identityRegistry,
    compliance,
    securityToken,
    isReady: !!(identityRegistry && compliance && securityToken),
  };
}
