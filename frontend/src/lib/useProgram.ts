"use client";

import { AnchorProvider, Program, Idl } from "@coral-xyz/anchor";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";

import identityRegistryIdl from "./idl/identity_registry.json";
import complianceIdl from "./idl/compliance.json";
import securityTokenIdl from "./idl/security_token.json";

export function useProvider() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();

  if (!wallet) {
    return null;
  }

  return new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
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
