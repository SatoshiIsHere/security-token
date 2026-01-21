import { PublicKey } from "@solana/web3.js";
import { PROGRAM_IDS, SEEDS } from "./constants";
import { BN } from "@coral-xyz/anchor";

export function getIdentityRegistryPDA(tokenMint: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.IDENTITY_REGISTRY), tokenMint.toBuffer()],
    PROGRAM_IDS.IDENTITY_REGISTRY
  );
}

export function getTrustedIssuerPDA(registry: PublicKey, issuer: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.TRUSTED_ISSUER), registry.toBuffer(), issuer.toBuffer()],
    PROGRAM_IDS.IDENTITY_REGISTRY
  );
}

export function getIdentityPDA(registry: PublicKey, wallet: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.IDENTITY), registry.toBuffer(), wallet.toBuffer()],
    PROGRAM_IDS.IDENTITY_REGISTRY
  );
}

export function getClaimPDA(identity: PublicKey, topic: number): [PublicKey, number] {
  const topicBuffer = Buffer.alloc(4);
  topicBuffer.writeUInt32LE(topic);
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.CLAIM), identity.toBuffer(), topicBuffer],
    PROGRAM_IDS.IDENTITY_REGISTRY
  );
}

export function getComplianceConfigPDA(tokenMint: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.COMPLIANCE_CONFIG), tokenMint.toBuffer()],
    PROGRAM_IDS.COMPLIANCE
  );
}

export function getHolderRecordPDA(complianceConfig: PublicKey, wallet: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.HOLDER_RECORD), complianceConfig.toBuffer(), wallet.toBuffer()],
    PROGRAM_IDS.COMPLIANCE
  );
}

export function getSecurityTokenConfigPDA(tokenMint: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.SECURITY_TOKEN_CONFIG), tokenMint.toBuffer()],
    PROGRAM_IDS.SECURITY_TOKEN
  );
}

export function getExtraAccountMetaListPDA(tokenMint: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.EXTRA_ACCOUNT_METAS), tokenMint.toBuffer()],
    PROGRAM_IDS.SECURITY_TOKEN
  );
}

export function getDocumentPDA(tokenConfig: PublicKey, name: Uint8Array): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.DOCUMENT), tokenConfig.toBuffer(), Buffer.from(name)],
    PROGRAM_IDS.SECURITY_TOKEN
  );
}

export function getMultiSigConfigPDA(tokenConfig: PublicKey): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.MULTISIG_CONFIG), tokenConfig.toBuffer()],
    PROGRAM_IDS.SECURITY_TOKEN
  );
}

export function getPendingOperationPDA(tokenConfig: PublicKey, proposalCount: bigint): [PublicKey, number] {
  const countBuffer = Buffer.alloc(8);
  countBuffer.writeBigUInt64LE(proposalCount);
  return PublicKey.findProgramAddressSync(
    [Buffer.from(SEEDS.PENDING_OPERATION), tokenConfig.toBuffer(), countBuffer],
    PROGRAM_IDS.SECURITY_TOKEN
  );
}
