import { PublicKey } from "@solana/web3.js";

export const PROGRAM_IDS = {
  IDENTITY_REGISTRY: new PublicKey("3NFqC9EwARg9DkXQwkhsRcztpsxCgNAAGCpDTNgUsUjH"),
  COMPLIANCE: new PublicKey("5y96P6o2zUcfgcAxKfZtu4n94bbHtBqPrvWoGBYnF2Qu"),
  SECURITY_TOKEN: new PublicKey("DszKwoJfQc4ewco5JhozmGPttffnfjGsxNwSutbMjWGT"),
  TOKEN_2022: new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"),
};

export const SEEDS = {
  IDENTITY_REGISTRY: "identity_registry",
  TRUSTED_ISSUER: "trusted_issuer",
  IDENTITY: "identity",
  CLAIM: "claim",
  COMPLIANCE_CONFIG: "compliance_config",
  HOLDER_RECORD: "holder_record",
  SECURITY_TOKEN_CONFIG: "security_token_config",
  EXTRA_ACCOUNT_METAS: "extra-account-metas",
  DOCUMENT: "document",
  MULTISIG_CONFIG: "multisig_config",
  PENDING_OPERATION: "pending_operation",
};

export const CLAIM_TOPICS = {
  KYC: 1,
  ACCREDITATION: 2,
  AML: 3,
};

export const INVESTOR_CLASSES = {
  RETAIL: 0,
  ACCREDITED: 1,
  QUALIFIED_PURCHASER: 2,
  INSTITUTIONAL: 3,
};

export const JURISDICTIONS = {
  GLOBAL: 0,
  US: 840,
  KR: 410,
  SG: 702,
  EU: 999,
  JP: 392,
  HK: 344,
  CH: 756,
};

export const PERMISSIONS = {
  MINT: BigInt(1) << BigInt(0),
  BURN: BigInt(1) << BigInt(1),
  FREEZE: BigInt(1) << BigInt(2),
  THAW: BigInt(1) << BigInt(3),
  FORCED_TRANSFER: BigInt(1) << BigInt(4),
  RECOVERY: BigInt(1) << BigInt(5),
  UPDATE_INTEREST: BigInt(1) << BigInt(6),
  MANAGE_DOCUMENTS: BigInt(1) << BigInt(7),
  MANAGE_ADMINS: BigInt(1) << BigInt(8),
  MANAGE_MULTISIG: BigInt(1) << BigInt(9),
  ALL: BigInt("0xFFFFFFFFFFFFFFFF"),
};

export const OPERATION_TYPES = {
  FORCED_TRANSFER: 1,
  FORCED_BURN: 2,
  RECOVERY: 3,
  UPDATE_AUTHORITY: 4,
};
