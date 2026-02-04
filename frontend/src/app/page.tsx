"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { useWallet, useConnection } from "@/components/WalletProvider";
import { SystemProgram, Keypair, Transaction, PublicKey } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createInitializeMintInstruction,
  createInitializeTransferHookInstruction,
  createInitializePermanentDelegateInstruction,
  getMintLen,
  ExtensionType,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  createMintToInstruction,
  createTransferInstruction,
  createTransferCheckedInstruction,
} from "@solana/spl-token";
import { useSecurityTokenProgram, useComplianceProgram, useIdentityRegistryProgram } from "@/lib/useProgram";
import {
  getSecurityTokenConfigPDA,
  getExtraAccountMetaListPDA,
  getComplianceConfigPDA,
  getIdentityRegistryPDA,
  getIdentityPDA,
  getClaimPDA,
  getTrustedIssuerPDA,
  getHolderRecordPDA,
  getDocumentPDA,
  getMultiSigConfigPDA,
  getPendingOperationPDA,
} from "@/lib/pda";
import { PROGRAM_IDS, CLAIM_TOPICS } from "@/lib/constants";
import { BN } from "@coral-xyz/anchor";
import {
  CreationAnimation,
  KYCAnimation,
  TransferAnimation,
  FreezeAnimation,
  ForcedTransferAnimation,
  PauseAnimation,
  LockupAnimation,
  DocumentAnimation,
  InterestAnimation,
  TimelockAnimation,
  MultisigAnimation,
} from "@/components/StepAnimations";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

const FEATURE_KEYS = ["kyc", "transfer", "freeze", "recovery", "pause", "lockup", "document", "interest", "timelock", "multisig"];

// ============ TYPES ============
interface TxRecord {
  sig: string;
  desc: string;
  type: "standard" | "sto" | "common";
  status: "success" | "error" | "pending";
  timestamp: string;
}

type DemoStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
type AnimationPhase = "idle" | "running" | "complete";

interface DemoData {
  standardMint: Keypair | null;
  stoMint: Keypair | null;
  standardAta: PublicKey | null;
  stoAta: PublicKey | null;
  receiverKeypair: Keypair | null;
  receiverStoAta: PublicKey | null;
}

// ============ HELPER ============
const explorerUrl = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const getTimestamp = () => new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
const shortenHash = (hash: string) => hash.length > 8 ? `${hash.slice(0, 4)}...${hash.slice(-4)}` : hash;


// ============ MAIN PAGE ============
export default function DemoPage() {
  const t = useTranslations("demo");
  const { publicKey, connected, connect, balance, signTransaction, walletMode, disconnect, isPhantomAvailable } = useWallet();
  const { connection } = useConnection();
  const securityTokenProgram = useSecurityTokenProgram();
  const complianceProgram = useComplianceProgram();
  const identityProgram = useIdentityRegistryProgram();

  const [currentStep, setCurrentStep] = useState<DemoStep>(2);
  const [animPhase, setAnimPhase] = useState<AnimationPhase>("idle");
  const [isRunning, setIsRunning] = useState(false);
  const [txRecords, setTxRecords] = useState<TxRecord[]>([]);
  const [demoData, setDemoData] = useState<DemoData>({
    standardMint: null,
    stoMint: null,
    standardAta: null,
    stoAta: null,
    receiverKeypair: null,
    receiverStoAta: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [simulationMode, setSimulationMode] = useState(false);
  const [logTab, setLogTab] = useState<"all" | "standard" | "sto">("all");
  const [isInitializing, setIsInitializing] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [initProgress, setInitProgress] = useState({ step: 0, total: 10, message: "" });
  const initRef = useRef(false);

  const addTx = (sig: string, desc: string, type: TxRecord["type"], status: TxRecord["status"] = "success") => {
    setTxRecords(prev => [...prev, { sig, desc, type, status, timestamp: getTimestamp() }]);
  };

  const resetDemo = () => {
    setCurrentStep(2);
    setAnimPhase("idle");
    setTxRecords([]);
    setDemoData({
      standardMint: null,
      stoMint: null,
      standardAta: null,
      stoAta: null,
      receiverKeypair: null,
      receiverStoAta: null,
    });
    setError(null);
    setCompletedSteps(new Set());
    setSimulationMode(false);
    setIsInitialized(false);
    initRef.current = false;
  };

  // Auto-initialize when wallet connects
  useEffect(() => {
    if (connected && publicKey && !isInitialized && !isInitializing && !initRef.current && securityTokenProgram && complianceProgram && identityProgram) {
      initRef.current = true;
      runStep1();
    }
  }, [connected, publicKey, isInitialized, isInitializing, securityTokenProgram, complianceProgram, identityProgram]);

  const completeStep = (stepNum: number) => {
    setCompletedSteps(prev => new Set(Array.from(prev).concat(stepNum)));
    setAnimPhase("complete");
  };

  // Filter transactions for tabs
  const filteredTxRecords = txRecords.filter(tx => {
    if (logTab === "all") return true;
    if (logTab === "standard") return tx.type === "standard";
    if (logTab === "sto") return tx.type === "sto" || tx.type === "common";
    return true;
  });

  // ============ SIMULATION HELPERS ============
  const simulateStep = async (stepNum: number) => {
    setIsRunning(true);
    setAnimPhase("running");
    await sleep(2500);

    const simTxs: Record<number, { desc: string; type: TxRecord["type"]; status: TxRecord["status"] }[]> = {
      1: [
        { desc: "Standard Token Mint Created", type: "standard", status: "success" },
        { desc: "Standard Token 1,000 Minted", type: "standard", status: "success" },
        { desc: "STO Mint Created (Transfer Hook)", type: "sto", status: "success" },
        { desc: "STO Token 1,000 Minted", type: "sto", status: "success" },
      ],
      2: [
        { desc: "Standard Token - No KYC System", type: "standard", status: "error" },
        { desc: "STO Identity Registered", type: "sto", status: "success" },
        { desc: "STO KYC Claim Issued", type: "sto", status: "success" },
      ],
      3: [
        { desc: "Standard Token Transfer 100 - No Verification", type: "standard", status: "success" },
        { desc: "STO Transfer 100 - Compliance Verified", type: "sto", status: "success" },
      ],
      4: [
        { desc: "Standard Token Freeze - Cannot Protect!", type: "standard", status: "error" },
        { desc: "STO Account Frozen", type: "sto", status: "success" },
      ],
      5: [
        { desc: "Standard Token - Assets Locked Forever!", type: "standard", status: "error" },
        { desc: "STO Forced Transfer to Heir", type: "sto", status: "success" },
      ],
      6: [
        { desc: "Standard Token - Cannot Stop Hack!", type: "standard", status: "error" },
        { desc: "STO All Transfers Paused", type: "sto", status: "success" },
      ],
      7: [
        { desc: "Standard Token - Dump Allowed!", type: "standard", status: "error" },
        { desc: "STO Lock-up Enforced", type: "sto", status: "success" },
      ],
      8: [
        { desc: "Standard Token - No Document Support", type: "standard", status: "error" },
        { desc: "STO Document Attached (Hash Verified)", type: "sto", status: "success" },
      ],
      9: [
        { desc: "Standard Token - No Yield Mechanism", type: "standard", status: "error" },
        { desc: "STO Interest Rate Configured (5% APY)", type: "sto", status: "success" },
      ],
      10: [
        { desc: "Standard Token - Instant Execution!", type: "standard", status: "error" },
        { desc: "STO Operation Cancelled (24h Timelock)", type: "sto", status: "success" },
      ],
      11: [
        { desc: "Standard Token - Single Owner Risk!", type: "standard", status: "error" },
        { desc: "STO Multi-Sig Governance (2/3 Approved)", type: "sto", status: "success" },
      ],
    };

    simTxs[stepNum]?.forEach(tx => addTx("SIM_" + Math.random().toString(36).slice(2, 10), tx.desc, tx.type, tx.status));
    completeStep(stepNum);
    setIsRunning(false);
  };

  // ============ STEP IMPLEMENTATIONS ============
  const runStep1 = async () => {
    if (simulationMode) {
      await simulateStep(1);
      setIsInitialized(true);
      setCurrentStep(2);
      setAnimPhase("idle");
      return;
    }
    if (!publicKey || !signTransaction || !securityTokenProgram || !complianceProgram || !identityProgram) return;

    setIsInitializing(true);
    setIsRunning(true);
    setError(null);
    setInitProgress({ step: 1, total: 10, message: "Creating Standard Token..." });

    try {
      const standardMint = Keypair.generate();
      const standardMintLen = 82;
      const standardLamports = await connection.getMinimumBalanceForRentExemption(standardMintLen);

      const standardTx = new Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: publicKey,
          newAccountPubkey: standardMint.publicKey,
          space: standardMintLen,
          lamports: standardLamports,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMintInstruction(standardMint.publicKey, 6, publicKey, publicKey, TOKEN_PROGRAM_ID)
      );

      const { blockhash: bh1 } = await connection.getLatestBlockhash();
      standardTx.recentBlockhash = bh1;
      standardTx.feePayer = publicKey;
      standardTx.partialSign(standardMint);
      const signedStandard = await signTransaction(standardTx);
      const sigStandard = await connection.sendRawTransaction(signedStandard.serialize(), { skipPreflight: true });
      addTx(sigStandard, "Standard Token Mint Created", "standard");

      const standardAta = getAssociatedTokenAddressSync(standardMint.publicKey, publicKey, false, TOKEN_PROGRAM_ID);
      const standardAtaTx = new Transaction().add(
        createAssociatedTokenAccountInstruction(publicKey, standardAta, publicKey, standardMint.publicKey, TOKEN_PROGRAM_ID),
        createMintToInstruction(standardMint.publicKey, standardAta, publicKey, 1000_000_000, [], TOKEN_PROGRAM_ID)
      );
      const { blockhash: bh2 } = await connection.getLatestBlockhash();
      standardAtaTx.recentBlockhash = bh2;
      standardAtaTx.feePayer = publicKey;
      const signedStandardAta = await signTransaction(standardAtaTx);
      const sigStandardAta = await connection.sendRawTransaction(signedStandardAta.serialize(), { skipPreflight: true });
      addTx(sigStandardAta, "Standard Token 1,000 Minted", "standard");
      setInitProgress({ step: 2, total: 10, message: "Creating STO Token..." });

      const stoMint = Keypair.generate();
      const extensions = [ExtensionType.TransferHook, ExtensionType.PermanentDelegate];
      const stoMintLen = getMintLen(extensions);
      const stoLamports = await connection.getMinimumBalanceForRentExemption(stoMintLen);
      const [tokenConfig] = getSecurityTokenConfigPDA(stoMint.publicKey);

      const stoTx = new Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: publicKey,
          newAccountPubkey: stoMint.publicKey,
          space: stoMintLen,
          lamports: stoLamports,
          programId: TOKEN_2022_PROGRAM_ID,
        }),
        createInitializeTransferHookInstruction(stoMint.publicKey, publicKey, PROGRAM_IDS.SECURITY_TOKEN, TOKEN_2022_PROGRAM_ID),
        createInitializePermanentDelegateInstruction(stoMint.publicKey, tokenConfig, TOKEN_2022_PROGRAM_ID),
        createInitializeMintInstruction(stoMint.publicKey, 6, tokenConfig, tokenConfig, TOKEN_2022_PROGRAM_ID)
      );

      const { blockhash: bh3 } = await connection.getLatestBlockhash();
      stoTx.recentBlockhash = bh3;
      stoTx.feePayer = publicKey;
      stoTx.partialSign(stoMint);
      const signedSto = await signTransaction(stoTx);
      const sigSto = await connection.sendRawTransaction(signedSto.serialize(), { skipPreflight: true });
      addTx(sigSto, "STO Mint Created (Transfer Hook)", "sto");
      setInitProgress({ step: 3, total: 10, message: "Initializing Compliance..." });

      const [complianceConfig] = getComplianceConfigPDA(stoMint.publicKey);
      await complianceProgram.methods.initializeCompliance(1000, new BN(0), 0, [])
        .accountsStrict({ authority: publicKey, tokenMint: stoMint.publicKey, complianceConfig: complianceConfig, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 4, total: 10, message: "Setting up Identity Registry..." });

      const [registry] = getIdentityRegistryPDA(stoMint.publicKey);
      await identityProgram.methods.initializeRegistry([CLAIM_TOPICS.KYC])
        .accountsStrict({ authority: publicKey, tokenMint: stoMint.publicKey, registry, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 5, total: 10, message: "Configuring Security Token..." });

      await securityTokenProgram.methods.initializeSecurityToken()
        .accountsStrict({ authority: publicKey, tokenConfig: tokenConfig, mint: stoMint.publicKey, complianceConfig: complianceConfig, tokenProgram: TOKEN_2022_PROGRAM_ID, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 6, total: 10, message: "Setting up Transfer Hook..." });

      const [extraMeta] = getExtraAccountMetaListPDA(stoMint.publicKey);
      await securityTokenProgram.methods.initializeExtraAccountMetaList()
        .accountsStrict({ payer: publicKey, extraAccountMetaList: extraMeta, mint: stoMint.publicKey, tokenConfig: tokenConfig, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 7, total: 10, message: "Registering as Holder..." });

      const [holderRecord] = getHolderRecordPDA(complianceConfig, publicKey);
      await complianceProgram.methods.registerHolder()
        .accountsStrict({ authority: publicKey, complianceConfig: complianceConfig, wallet: publicKey, holderRecord: holderRecord, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 8, total: 10, message: "Adding Trusted Issuer..." });

      const [issuerPda] = getTrustedIssuerPDA(registry, publicKey);
      await identityProgram.methods.addTrustedIssuer(publicKey, [CLAIM_TOPICS.KYC])
        .accountsStrict({ authority: publicKey, registry, trustedIssuer: issuerPda, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 9, total: 10, message: "Registering Identity & KYC..." });

      const [identity] = getIdentityPDA(registry, publicKey);
      await identityProgram.methods.registerIdentity(1, 1)
        .accountsStrict({ authority: publicKey, registry, wallet: publicKey, identity, systemProgram: SystemProgram.programId }).rpc();

      const [claim] = getClaimPDA(identity, CLAIM_TOPICS.KYC);
      const validUntil = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
      const dataHash = new Uint8Array(32);
      dataHash.set(Buffer.from("ISSUER_KYC"));
      await identityProgram.methods.addClaim(CLAIM_TOPICS.KYC, Array.from(dataHash), "", new BN(validUntil))
        .accountsStrict({ issuerSigner: publicKey, registry, trustedIssuer: issuerPda, identity, claim, systemProgram: SystemProgram.programId }).rpc();
      setInitProgress({ step: 10, total: 10, message: "Minting STO Tokens..." });

      const stoAta = getAssociatedTokenAddressSync(stoMint.publicKey, publicKey, false, TOKEN_2022_PROGRAM_ID);
      const stoAtaTx = new Transaction().add(
        createAssociatedTokenAccountInstruction(publicKey, stoAta, publicKey, stoMint.publicKey, TOKEN_2022_PROGRAM_ID)
      );
      const { blockhash: bh4 } = await connection.getLatestBlockhash();
      stoAtaTx.recentBlockhash = bh4;
      stoAtaTx.feePayer = publicKey;
      const signedStoAta = await signTransaction(stoAtaTx);
      const sigStoAta = await connection.sendRawTransaction(signedStoAta.serialize(), { skipPreflight: true });

      const sigMint = await securityTokenProgram.methods.mintSecurityToken(new BN(1000_000_000))
        .accountsStrict({ authority: publicKey, tokenConfig: tokenConfig, mint: stoMint.publicKey, destination: stoAta, tokenProgram: TOKEN_2022_PROGRAM_ID }).rpc();
      addTx(sigMint, "STO Token 1,000 Minted", "sto");

      setDemoData({
        standardMint, stoMint, standardAta, stoAta,
        receiverKeypair: Keypair.generate(),
        receiverStoAta: null,
      });

      setCompletedSteps(prev => new Set(Array.from(prev).concat(1)));
      setIsInitialized(true);
      setCurrentStep(2);
      setAnimPhase("idle");
    } catch (e: any) {
      console.error("Initialization error:", e);
      console.error("Initialization error logs:", e?.logs);
      let errorMsg = "Initialization failed";
      if (e?.message) {
        errorMsg = e.message;
      } else if (e?.logs && Array.isArray(e.logs)) {
        errorMsg = e.logs.join("\n");
      } else if (typeof e === "string") {
        errorMsg = e;
      } else {
        errorMsg = JSON.stringify(e, null, 2);
      }
      setError(errorMsg);
      // Keep initRef.current = true to prevent infinite retry loop
    } finally {
      setIsRunning(false);
      setIsInitializing(false);
    }
  };

  // Step 2: KYC Registration
  const runStep2 = async () => {
    if (simulationMode || !demoData.stoMint || !demoData.receiverKeypair) return simulateStep(2);
    if (!publicKey || !identityProgram || !complianceProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      // Standard Token: No KYC system available
      addTx("N/A", "Standard Token - No KYC System", "standard", "error");

      // STO: Register identity and issue KYC claim for receiver
      const receiver = demoData.receiverKeypair.publicKey;
      const [registry] = getIdentityRegistryPDA(demoData.stoMint.publicKey);
      const [complianceConfig] = getComplianceConfigPDA(demoData.stoMint.publicKey);
      const [issuerPda] = getTrustedIssuerPDA(registry, publicKey);

      const [receiverIdentity] = getIdentityPDA(registry, receiver);
      const sigIdentity = await identityProgram.methods.registerIdentity(1, 1)
        .accountsStrict({ authority: publicKey, registry, wallet: receiver, identity: receiverIdentity, systemProgram: SystemProgram.programId }).rpc();
      addTx(sigIdentity, "STO Identity Registered", "sto");

      const [receiverClaim] = getClaimPDA(receiverIdentity, CLAIM_TOPICS.KYC);
      const validUntil = Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60;
      const receiverDataHash = new Uint8Array(32);
      receiverDataHash.set(Buffer.from("RECEIVER_KYC"));
      const sigClaim = await identityProgram.methods.addClaim(CLAIM_TOPICS.KYC, Array.from(receiverDataHash), "", new BN(validUntil))
        .accountsStrict({ issuerSigner: publicKey, registry, trustedIssuer: issuerPda, identity: receiverIdentity, claim: receiverClaim, systemProgram: SystemProgram.programId }).rpc();
      addTx(sigClaim, "STO KYC Claim Issued", "sto");

      const [receiverHolder] = getHolderRecordPDA(complianceConfig, receiver);
      const sigHolder = await complianceProgram.methods.registerHolder()
        .accountsStrict({ authority: publicKey, complianceConfig: complianceConfig, wallet: receiver, holderRecord: receiverHolder, systemProgram: SystemProgram.programId }).rpc();
      addTx(sigHolder, "STO Holder Registered", "sto");

      // Create STO ATA for receiver
      const stoReceiverAta = getAssociatedTokenAddressSync(demoData.stoMint.publicKey, receiver, false, TOKEN_2022_PROGRAM_ID);
      const stoAtaTx = new Transaction().add(
        createAssociatedTokenAccountInstruction(publicKey, stoReceiverAta, receiver, demoData.stoMint.publicKey, TOKEN_2022_PROGRAM_ID)
      );
      const { blockhash } = await connection.getLatestBlockhash();
      stoAtaTx.recentBlockhash = blockhash;
      stoAtaTx.feePayer = publicKey;
      const signedStoAta = await signTransaction!(stoAtaTx);
      const sigAta = await connection.sendRawTransaction(signedStoAta.serialize(), { skipPreflight: true });
      addTx(sigAta, "STO Token Account Created", "sto");

      setDemoData(prev => ({ ...prev, receiverStoAta: stoReceiverAta }));
      completeStep(2);
    } catch (e: any) {
      setError(e.message);
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  // Step 3: Token Transfer
  const runStep3 = async () => {
    if (simulationMode || !demoData.standardMint || !demoData.stoMint || !demoData.receiverKeypair || !demoData.receiverStoAta) return simulateStep(3);
    if (!publicKey || !signTransaction || !securityTokenProgram || !complianceProgram) return;

    // Check dependency: Step 2 (KYC) must be completed first
    if (!completedSteps.has(2)) {
      setError("Please complete Step 2 (KYC) first before running Transfer");
      return;
    }

    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      const receiver = demoData.receiverKeypair.publicKey;

      // Check if Step 6 (Pause) was completed - if so, unpause first
      if (completedSteps.has(6)) {
        console.log("Step 3: Transfers were paused, unpausing first...");
        const [complianceConfigPda] = getComplianceConfigPDA(demoData.stoMint.publicKey);
        const sigUnpause = await complianceProgram.methods.unpauseTransfers()
          .accountsStrict({ authority: publicKey, complianceConfig: complianceConfigPda }).rpc();
        console.log("Step 3: Unpaused transfers:", sigUnpause);
        addTx(sigUnpause, "STO Transfers Unpaused (for demo)", "sto");
      }

      // Standard Token: Direct transfer (no compliance check)
      const standardReceiverAta = getAssociatedTokenAddressSync(demoData.standardMint.publicKey, receiver, false, TOKEN_PROGRAM_ID);
      const standardTransferTx = new Transaction().add(
        createAssociatedTokenAccountInstruction(publicKey, standardReceiverAta, receiver, demoData.standardMint.publicKey, TOKEN_PROGRAM_ID),
        createTransferInstruction(demoData.standardAta!, standardReceiverAta, publicKey, 100_000_000, [], TOKEN_PROGRAM_ID)
      );
      const { blockhash } = await connection.getLatestBlockhash();
      standardTransferTx.recentBlockhash = blockhash;
      standardTransferTx.feePayer = publicKey;
      const signedStandardTransfer = await signTransaction(standardTransferTx);
      const sigStandardTransfer = await connection.sendRawTransaction(signedStandardTransfer.serialize(), { skipPreflight: true });
      addTx(sigStandardTransfer, "Standard Token Transfer - No Verification", "standard");

      // STO: Transfer with compliance check via Transfer Hook
      const [registry] = getIdentityRegistryPDA(demoData.stoMint.publicKey);
      const [complianceConfig] = getComplianceConfigPDA(demoData.stoMint.publicKey);
      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);
      const [extraMeta] = getExtraAccountMetaListPDA(demoData.stoMint.publicKey);

      const [receiverIdentity] = getIdentityPDA(registry, receiver);
      const [receiverClaim] = getClaimPDA(receiverIdentity, CLAIM_TOPICS.KYC);
      const [receiverHolder] = getHolderRecordPDA(complianceConfig, receiver);

      const [senderIdentity] = getIdentityPDA(registry, publicKey);
      const [senderClaim] = getClaimPDA(senderIdentity, CLAIM_TOPICS.KYC);
      const [senderHolder] = getHolderRecordPDA(complianceConfig, publicKey);

      // Token-2022 transfer with Transfer Hook - extra accounts added as remaining accounts
      const stoTransferTx = new Transaction().add(
        createTransferCheckedInstruction(
          demoData.stoAta!,              // source
          demoData.stoMint.publicKey,    // mint
          demoData.receiverStoAta!,      // destination
          publicKey,                      // owner
          100_000_000,                    // amount
          6,                              // decimals
          [],                             // multiSigners
          TOKEN_2022_PROGRAM_ID,          // programId
        )
      );
      // Add extra accounts required by the transfer hook
      stoTransferTx.instructions[0].keys.push(
        { pubkey: extraMeta, isSigner: false, isWritable: false },
        { pubkey: PROGRAM_IDS.SECURITY_TOKEN, isSigner: false, isWritable: false },
        { pubkey: tokenConfig, isSigner: false, isWritable: false },
        { pubkey: PROGRAM_IDS.COMPLIANCE, isSigner: false, isWritable: false },
        { pubkey: complianceConfig, isSigner: false, isWritable: false },
        { pubkey: senderHolder, isSigner: false, isWritable: true },
        { pubkey: receiverHolder, isSigner: false, isWritable: true },
        { pubkey: PROGRAM_IDS.IDENTITY_REGISTRY, isSigner: false, isWritable: false },
        { pubkey: registry, isSigner: false, isWritable: false },
        { pubkey: senderIdentity, isSigner: false, isWritable: false },
        { pubkey: senderClaim, isSigner: false, isWritable: false },
        { pubkey: receiverIdentity, isSigner: false, isWritable: false },
        { pubkey: receiverClaim, isSigner: false, isWritable: false },
      );
      const { blockhash: bh2 } = await connection.getLatestBlockhash();
      stoTransferTx.recentBlockhash = bh2;
      stoTransferTx.feePayer = publicKey;
      const signedStoTransfer = await signTransaction(stoTransferTx);
      const sigTransfer = await connection.sendRawTransaction(signedStoTransfer.serialize(), { skipPreflight: true });
      addTx(sigTransfer, "STO Transfer - Compliance Verified", "sto");
      completeStep(3);
    } catch (e: any) {
      setError(e.message);
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep4 = async () => {
    if (simulationMode || !demoData.stoMint || !demoData.receiverStoAta) return simulateStep(4);
    if (!publicKey || !securityTokenProgram) return;

    // Check dependency: Step 3 (Transfer) must be completed first
    if (!completedSteps.has(3)) {
      setError("Please complete Step 3 (Transfer) first before running Freeze");
      return;
    }

    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);
      addTx("N/A", "Standard Token - Cannot Freeze!", "standard", "error");

      const sigFreeze = await securityTokenProgram.methods.freezeTokenAccount()
        .accountsStrict({ authority: publicKey, tokenConfig: tokenConfig, mint: demoData.stoMint.publicKey, tokenAccount: demoData.receiverStoAta, tokenProgram: TOKEN_2022_PROGRAM_ID }).rpc();
      addTx(sigFreeze, "STO Account Frozen", "sto");
      completeStep(4);
    } catch (e: any) {
      setError(e.message);
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep5 = async () => {
    if (simulationMode || !demoData.stoMint || !demoData.receiverStoAta || !demoData.stoAta || !demoData.receiverKeypair) return simulateStep(5);
    if (!publicKey || !securityTokenProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      // Check if Step 4 was completed (Freeze)
      if (!completedSteps.has(4)) {
        throw new Error("Please complete Step 4 (Freeze) first before running Recovery");
      }

      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);
      const [complianceConfig] = getComplianceConfigPDA(demoData.stoMint.publicKey);
      const [senderHolderRecord] = getHolderRecordPDA(complianceConfig, publicKey);

      addTx("N/A", "Standard Token - Assets Locked Forever!", "standard", "error");

      // Use recoveryAddress instead of forcedTransfer - it uses burn+mint which doesn't trigger Transfer Hook
      console.log("Step 5: Executing recovery (burn+mint approach)...");

      const accounts = {
        authority: publicKey,
        tokenConfig: tokenConfig,
        mint: demoData.stoMint.publicKey,
        lostWalletTokenAccount: demoData.receiverStoAta,
        newWalletTokenAccount: demoData.stoAta,
        complianceConfig: complianceConfig,
        newHolderRecord: senderHolderRecord,
        tokenProgram: TOKEN_2022_PROGRAM_ID,
      };

      try {
        const sigRecovery = await securityTokenProgram.methods.recoveryAddress()
          .accountsStrict(accounts)
          .rpc();
        console.log("Step 5: Recovery successful:", sigRecovery);
        addTx(sigRecovery, "STO Recovery Transfer (Inheritance)", "sto");
      } catch (recoveryError: any) {
        console.error("Step 5: Recovery failed:", recoveryError);
        console.error("Recovery error logs:", recoveryError?.logs);
        throw new Error(`Recovery failed: ${recoveryError?.message || recoveryError?.logs?.join(", ") || JSON.stringify(recoveryError)}`);
      }

      completeStep(5);
    } catch (e: any) {
      console.error("Step 5 error:", e);
      let errorMsg = e?.message || "Unknown error";
      setError(errorMsg);
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep6 = async () => {
    if (simulationMode || !demoData.stoMint) return simulateStep(6);
    if (!publicKey || !complianceProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      const [complianceConfig] = getComplianceConfigPDA(demoData.stoMint.publicKey);
      addTx("N/A", "Standard Token - Cannot Stop Hack!", "standard", "error");

      const sigPause = await complianceProgram.methods.pauseTransfers()
        .accountsStrict({ authority: publicKey, complianceConfig: complianceConfig }).rpc();
      addTx(sigPause, "STO All Transfers Paused", "sto");
      completeStep(6);
    } catch (e: any) {
      setError(e.message);
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep7 = async () => {
    if (simulationMode || !demoData.stoMint) return simulateStep(7);
    if (!publicKey || !complianceProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      addTx("N/A", "Standard Token - Dump Allowed!", "standard", "error");

      // Lockup is enforced at holder registration time based on compliance config's lock_up_period
      // Re-register a new holder with extended lockup to demonstrate the feature
      const [complianceConfig] = getComplianceConfigPDA(demoData.stoMint.publicKey);

      // Create a new test wallet to demonstrate lockup registration
      const lockupTestWallet = Keypair.generate();
      const [newHolderRecord] = getHolderRecordPDA(complianceConfig, lockupTestWallet.publicKey);

      // Register new holder - this will set locked_until based on compliance config's lock_up_period
      const sigLockup = await complianceProgram.methods.registerHolder()
        .accountsStrict({
          authority: publicKey,
          complianceConfig: complianceConfig,
          wallet: lockupTestWallet.publicKey,
          holderRecord: newHolderRecord,
          systemProgram: SystemProgram.programId,
        }).rpc();

      console.log("Step 7: New holder registered with lockup:", sigLockup);

      // Fetch the new holder record to show lockup info
      await sleep(1000); // Wait for confirmation
      const holderAccountInfo = await connection.getAccountInfo(newHolderRecord);
      if (holderAccountInfo) {
        const data = holderAccountInfo.data;
        const lockedUntil = Number(data.readBigInt64LE(80));
        addTx(sigLockup, `STO Lock-up Enforced (until ${new Date(lockedUntil * 1000).toLocaleDateString()})`, "sto");
      } else {
        addTx(sigLockup, "STO Holder Registered with Lock-up", "sto");
      }

      completeStep(7);
    } catch (e: any) {
      console.error("Step 7 error:", e);
      setError(e?.message || "Unknown error");
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep8 = async () => {
    if (simulationMode || !demoData.stoMint) return simulateStep(8);
    if (!publicKey || !securityTokenProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      addTx("N/A", "Standard Token - No Document Support", "standard", "error");

      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);

      // Create document name as 32-byte array
      const docName = new Uint8Array(32);
      docName.set(Buffer.from("Prospectus"));

      // Create document hash (simulated SHA-256)
      const docHash = new Uint8Array(32);
      docHash.set(Buffer.from("HASH_OF_PROSPECTUS_DOC_2024"));

      const [documentPda] = getDocumentPDA(tokenConfig, docName);

      const sigDoc = await securityTokenProgram.methods.addDocument(
        Array.from(docName),
        "https://example.com/prospectus.pdf",
        Array.from(docHash)
      ).accountsStrict({
        authority: publicKey,
        tokenConfig: tokenConfig,
        document: documentPda,
        systemProgram: SystemProgram.programId,
      }).rpc();

      console.log("Step 8: Document added:", sigDoc);
      addTx(sigDoc, "STO Document Attached (Prospectus)", "sto");
      completeStep(8);
    } catch (e: any) {
      console.error("Step 8 error:", e);
      setError(e?.message || "Unknown error");
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep9 = async () => {
    if (simulationMode || !demoData.stoMint) return simulateStep(9);
    if (!publicKey || !securityTokenProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      addTx("N/A", "Standard Token - No Yield Mechanism", "standard", "error");

      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);

      // Set 5% APY interest rate (stored as basis points: 500 = 5%)
      const interestRateBps = 500;

      const sigInterest = await securityTokenProgram.methods.updateInterestRate(interestRateBps)
        .accountsStrict({
          authority: publicKey,
          tokenConfig: tokenConfig,
          mint: demoData.stoMint.publicKey,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        }).rpc();

      console.log("Step 9: Interest rate updated:", sigInterest);
      addTx(sigInterest, "STO Interest Rate Set (5% APY)", "sto");
      completeStep(9);
    } catch (e: any) {
      console.error("Step 9 error:", e);
      setError(e?.message || "Unknown error");
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep10 = async () => {
    if (simulationMode || !demoData.stoMint) return simulateStep(10);
    if (!publicKey || !securityTokenProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      addTx("N/A", "Standard Token - Instant Execution!", "standard", "error");

      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);
      const [multisigConfig] = getMultiSigConfigPDA(tokenConfig);

      // Check if multisig is initialized - if not, initialize it first
      const multisigInfo = await connection.getAccountInfo(multisigConfig);
      if (!multisigInfo) {
        const sigMultisigInit = await securityTokenProgram.methods.initializeMultisig(
          [publicKey],
          1
        ).accountsStrict({
          authority: publicKey,
          tokenConfig: tokenConfig,
          multisigConfig: multisigConfig,
          systemProgram: SystemProgram.programId,
        }).rpc();
        console.log("Step 10: Multisig initialized:", sigMultisigInit);
        addTx(sigMultisigInit, "STO Multi-Sig Initialized (1/1)", "sto");
      }

      // Check if proposal already exists (in case step is run twice)
      const [pendingOp0] = getPendingOperationPDA(tokenConfig, BigInt(0));
      const existingProposal = await connection.getAccountInfo(pendingOp0);

      if (existingProposal) {
        // Proposal already exists - show existing timelock info
        console.log("Step 10: Timelock proposal already exists");
        addTx("EXISTS", "STO Timelock Already Active (24h)", "sto");
      } else {
        // Propose an operation with 24-hour timelock (86400 seconds)
        const sigPropose = await securityTokenProgram.methods.proposeOperation(
          1,             // operation_type: FORCED_TRANSFER
          new BN(86400), // timelock_seconds: 24 hours
          new BN(0),     // amount (not used for this demo)
          null,          // source
          null           // destination
        ).accountsStrict({
          proposer: publicKey,
          tokenConfig: tokenConfig,
          multisigConfig: multisigConfig,
          pendingOperation: pendingOp0,
          systemProgram: SystemProgram.programId,
        }).rpc();

        console.log("Step 10: Timelock operation proposed:", sigPropose);
        addTx(sigPropose, "STO Operation Queued (24h Timelock)", "sto");
      }
      completeStep(10);
    } catch (e: any) {
      console.error("Step 10 error:", e);
      setError(e?.message || "Unknown error");
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runStep11 = async () => {
    if (simulationMode || !demoData.stoMint) return simulateStep(11);
    if (!publicKey || !securityTokenProgram) return;
    setIsRunning(true);
    setError(null);
    setAnimPhase("running");

    try {
      addTx("N/A", "Standard Token - Single Owner Risk!", "standard", "error");

      const [tokenConfig] = getSecurityTokenConfigPDA(demoData.stoMint.publicKey);
      const [multisigConfig] = getMultiSigConfigPDA(tokenConfig);

      // Check if multisig is already initialized
      const multisigInfo = await connection.getAccountInfo(multisigConfig);

      if (multisigInfo) {
        // Multisig already exists - add a new signer to demonstrate governance
        const newSigner = Keypair.generate();
        const sigAddSigner = await securityTokenProgram.methods.addMultisigSigner(newSigner.publicKey)
          .accountsStrict({
            authority: publicKey,
            tokenConfig: tokenConfig,
            multisigConfig: multisigConfig,
          }).rpc();

        console.log("Step 11: Added new signer to multisig:", sigAddSigner);
        addTx(sigAddSigner, "STO Multi-Sig Signer Added (2 signers)", "sto");
      } else {
        // Initialize multisig with threshold 1, signers: [publicKey]
        const sigMultisig = await securityTokenProgram.methods.initializeMultisig(
          [publicKey],  // In real scenario: multiple different signers
          1             // Threshold
        ).accountsStrict({
          authority: publicKey,
          tokenConfig: tokenConfig,
          multisigConfig: multisigConfig,
          systemProgram: SystemProgram.programId,
        }).rpc();

        console.log("Step 11: Multisig governance initialized:", sigMultisig);
        addTx(sigMultisig, "STO Multi-Sig Governance Initialized (1/1)", "sto");
      }

      completeStep(11);
    } catch (e: any) {
      console.error("Step 11 error:", e);
      setError(e?.message || "Unknown error");
      setAnimPhase("idle");
    } finally {
      setIsRunning(false);
    }
  };

  const runCurrentStep = () => {
    const runners = { 1: runStep1, 2: runStep2, 3: runStep3, 4: runStep4, 5: runStep5, 6: runStep6, 7: runStep7, 8: runStep8, 9: runStep9, 10: runStep10, 11: runStep11 };
    runners[currentStep]?.();
  };

  const canRunStep = () => {
    if (!connected || isRunning) return false;
    return !completedSteps.has(currentStep);
  };

  const goToNextStep = () => {
    if (currentStep < 11 && completedSteps.has(currentStep)) {
      setCurrentStep((currentStep + 1) as DemoStep);
      setAnimPhase("idle");
    }
  };

  // Render animation based on current step
  const renderAnimation = (type: "standard" | "sto") => {
    const props = { phase: animPhase, type };

    switch (currentStep) {
      case 1:
        return <CreationAnimation {...props} />;
      case 2:
        return <KYCAnimation {...props} />;
      case 3:
        return <TransferAnimation {...props} />;
      case 4:
        return <FreezeAnimation {...props} />;
      case 5:
        return <ForcedTransferAnimation {...props} />;
      case 6:
        return <PauseAnimation {...props} />;
      case 7:
        return <LockupAnimation {...props} />;
      case 8:
        return <DocumentAnimation {...props} />;
      case 9:
        return <InterestAnimation {...props} />;
      case 10:
        return <TimelockAnimation {...props} />;
      case 11:
        return <MultisigAnimation {...props} />;
      default:
        return null;
    }
  };

  // Progress based on features 2-11 (10 features total), excluding auto-initialized step 1
  const featureProgress = Array.from(completedSteps).filter(s => s >= 2).length;
  const progressPercent = Math.round((featureProgress / 10) * 100);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-50 w-full bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-r from-[#9945FF] to-[#14F195] rounded-xl text-white shadow-lg">
              {/* SolR Logo */}
              <svg className="w-6 h-6" viewBox="0 0 32 32" fill="none">
                <path d="M8 6V26" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M8 6H18C22 6 25 9 25 13C25 17 22 20 18 20H8" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d="M16 20L25 26" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
              </svg>
            </div>
            <h1 className="text-xl font-bold">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#9945FF] to-[#14F195]">Sol</span>
              <span className="text-slate-900">RWA</span>
              <span className="text-slate-500 font-normal ml-2">Demo</span>
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <LanguageSwitcher />
            {simulationMode && (
              <span className="px-3 py-1 bg-amber-100 text-amber-700 rounded-full text-xs font-semibold">
                {t("simulation_mode")}
              </span>
            )}
            {connected ? (
              <div className="flex items-center gap-3">
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-xs font-medium">
                  {walletMode === "demo" ? "Demo" : "Phantom"}
                </span>
                <span className="text-sm text-slate-600">{balance?.toFixed(2)} SOL</span>
                <button
                  onClick={disconnect}
                  className="bg-gradient-to-r from-[#9945FF] to-[#14F195] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 transition"
                >
                  {publicKey?.toBase58().slice(0, 4)}...{publicKey?.toBase58().slice(-4)}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => connect("demo")}
                  className="bg-gradient-to-r from-[#9945FF] to-[#14F195] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 transition"
                >
                  Demo Wallet
                </button>
                {isPhantomAvailable && (
                  <button
                    onClick={() => connect("phantom")}
                    className="bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-700 transition flex items-center gap-2"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 128 128" fill="currentColor">
                      <circle cx="64" cy="64" r="64" fill="#AB9FF2"/>
                      <path d="M110.5 64c0-25.7-20.8-46.5-46.5-46.5S17.5 38.3 17.5 64c0 19.9 12.5 36.9 30.1 43.4-.1-4.3-.2-10.5-.2-10.5s-6.9 1.5-9.1-1.9c-2.7-4.2-4.5-7.6-7.7-7.6-5.3 0-2.1 5.3 0 6.7 3.8 2.6 6.9 7.9 8.8 10.9 3.2 5 10.2 7.9 17.8 7.9 4.3 0 8.3-.6 11.5-1.6.2-5.8 2-11.2 5-14.8-21.6-2.3-36.4-9.8-36.4-32.4 0-9.4 3.5-15.2 8.6-20.6-1.2-3-2.4-9.8.6-18 0 0 7.6-2.4 24.8 7.8 6.8-1.9 14.2-2.9 21.5-2.9s14.7 1 21.5 2.9c17.2-10.2 24.8-7.8 24.8-7.8 3 8.2 1.8 15 .6 18 5.1 5.4 8.6 11.2 8.6 20.6 0 22.7-14.9 30.1-36.5 32.4 3.6 4.1 5.9 11.6 5.9 20v19.8C98 100.9 110.5 83.9 110.5 64z" fill="white"/>
                    </svg>
                    Phantom
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {/* Title */}
        <div className="text-center mb-8">
          <h2 className="text-3xl font-extrabold text-slate-900 mb-2">
            {t("title").split("Security Token")[0]}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#9945FF] to-[#14F195]">Security Token</span>
          </h2>
          <p className="text-slate-600">{t("subtitle")}</p>
        </div>

        {!connected ? (
          <div className="backdrop-blur-md bg-white/80 p-12 rounded-2xl border border-slate-200/60 shadow-xl text-center">
            <div className="w-20 h-20 bg-gradient-to-br from-[#9945FF] to-[#14F195] rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg">
              {/* SolR Logo - Large */}
              <svg className="w-10 h-10" viewBox="0 0 32 32" fill="none">
                <path d="M8 6V26" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M8 6H18C22 6 25 9 25 13C25 17 22 20 18 20H8" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d="M16 20L25 26" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
              </svg>
            </div>
            <h3 className="text-2xl font-bold text-slate-900 mb-3">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#9945FF] to-[#14F195]">Sol</span>RWA Demo
            </h3>
            <p className="text-slate-500 mb-8">{t("connect_desc")}</p>
            <div className="flex flex-col items-center gap-4">
              <button
                onClick={() => connect("demo")}
                className="bg-gradient-to-r from-[#9945FF] to-[#14F195] text-white px-8 py-3.5 rounded-xl font-bold hover:shadow-lg hover:scale-[1.02] transition-all w-72 shadow-md"
              >
                {t("use_demo_wallet")}
              </button>
              <div className="flex items-center gap-4 w-full max-w-xs">
                <div className="flex-1 h-px bg-slate-200"></div>
                <span className="text-slate-400 text-xs font-medium">{t("or")}</span>
                <div className="flex-1 h-px bg-slate-200"></div>
              </div>
              {isPhantomAvailable ? (
                <button
                  onClick={() => connect("phantom")}
                  className="backdrop-blur-sm bg-slate-800/90 text-white px-8 py-3.5 rounded-xl font-bold hover:bg-slate-700 hover:shadow-lg transition-all w-72 flex items-center justify-center gap-3 shadow-md"
                >
                  <svg className="w-5 h-5" viewBox="0 0 128 128" fill="currentColor">
                    <circle cx="64" cy="64" r="64" fill="#AB9FF2"/>
                    <path d="M110.5 64c0-25.7-20.8-46.5-46.5-46.5S17.5 38.3 17.5 64c0 19.9 12.5 36.9 30.1 43.4-.1-4.3-.2-10.5-.2-10.5s-6.9 1.5-9.1-1.9c-2.7-4.2-4.5-7.6-7.7-7.6-5.3 0-2.1 5.3 0 6.7 3.8 2.6 6.9 7.9 8.8 10.9 3.2 5 10.2 7.9 17.8 7.9 4.3 0 8.3-.6 11.5-1.6.2-5.8 2-11.2 5-14.8-21.6-2.3-36.4-9.8-36.4-32.4 0-9.4 3.5-15.2 8.6-20.6-1.2-3-2.4-9.8.6-18 0 0 7.6-2.4 24.8 7.8 6.8-1.9 14.2-2.9 21.5-2.9s14.7 1 21.5 2.9c17.2-10.2 24.8-7.8 24.8-7.8 3 8.2 1.8 15 .6 18 5.1 5.4 8.6 11.2 8.6 20.6 0 22.7-14.9 30.1-36.5 32.4 3.6 4.1 5.9 11.6 5.9 20v19.8C98 100.9 110.5 83.9 110.5 64z" fill="white"/>
                  </svg>
                  {t("connect_phantom")}
                </button>
              ) : (
                <a
                  href="https://phantom.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#9945FF] text-sm font-medium hover:text-[#7C3AED] transition-colors"
                >
                  {t("install_phantom")}
                </a>
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Initializing State */}
            {isInitializing && (
              <div className="backdrop-blur-md bg-white/80 p-8 rounded-2xl border border-slate-200/60 shadow-lg mb-6 text-center">
                <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-[#9945FF]/20 to-[#14F195]/20 flex items-center justify-center">
                  <svg className="w-7 h-7 text-[#9945FF] animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-slate-900 mb-2">{t("initializing")}</h3>
                <p className="text-slate-600 text-sm font-medium mb-4">{initProgress.message || t("preparing")}</p>
                <div className="w-full max-w-sm mx-auto">
                  <div className="flex justify-between text-xs text-slate-500 mb-2">
                    <span className="font-medium">{t("step")} {initProgress.step}/{initProgress.total}</span>
                    <span className="font-bold text-[#9945FF]">{Math.round((initProgress.step / initProgress.total) * 100)}%</span>
                  </div>
                  <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-gradient-to-r from-[#9945FF] to-[#14F195] transition-all duration-300 rounded-full"
                      style={{ width: `${(initProgress.step / initProgress.total) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Feature Progress */}
            {!isInitializing && (
            <div className="backdrop-blur-md bg-white/80 p-6 rounded-2xl border border-slate-200/60 shadow-lg mb-6">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-semibold text-slate-500">{t("feature")} {currentStep - 1} / 10</span>
                <span className="text-sm font-bold text-[#9945FF]">{progressPercent}% {t("complete")}</span>
              </div>
              <div className="flex gap-2">
                {FEATURE_KEYS.map((key, i) => {
                  const stepNum = i + 2;
                  const isComplete = completedSteps.has(stepNum);
                  const isCurrent = stepNum === currentStep;
                  return (
                    <button
                      key={i}
                      onClick={() => { setCurrentStep(stepNum as DemoStep); setAnimPhase("idle"); }}
                      className={`flex-1 py-2.5 px-2 rounded-xl text-xs font-semibold transition-all shadow-sm ${
                        isComplete ? "bg-gradient-to-r from-[#9945FF] to-[#7C3AED] text-white shadow-md" :
                        isCurrent ? "bg-[#9945FF]/15 text-[#9945FF] ring-2 ring-[#9945FF]/50" :
                        "bg-slate-100/80 text-slate-400 hover:bg-slate-200/80 hover:text-slate-500"
                      }`}
                    >
                      {t(`features.${key}`)}
                    </button>
                  );
                })}
              </div>
            </div>
            )}

            {/* Scenario Box */}
            {!isInitializing && (
            <div className="backdrop-blur-md bg-gradient-to-r from-[#9945FF]/10 to-[#14F195]/10 p-6 rounded-2xl border border-[#9945FF]/30 shadow-lg mb-6">
              <div className="flex items-start gap-4">
                <div className="p-3 bg-gradient-to-br from-[#9945FF]/25 to-[#14F195]/25 rounded-xl shadow-inner">
                  <svg className="w-6 h-6 text-[#9945FF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-slate-900 mb-1.5">
                    {t("feature")} {currentStep - 1}: {t(`scenarios.${currentStep}.title`)} ({t(`scenarios.${currentStep}.titleEn`)})
                  </h3>
                  <p className="text-slate-700 text-sm mb-2 leading-relaxed">{t(`scenarios.${currentStep}.point`)}</p>
                  <p className="text-slate-500 text-sm leading-relaxed"><span className="font-semibold text-slate-600">{t("example")}:</span> {t(`scenarios.${currentStep}.scenario`)}</p>
                </div>
                <div>
                  {!completedSteps.has(currentStep) ? (
                    <button
                      onClick={runCurrentStep}
                      disabled={!canRunStep()}
                      className="bg-gradient-to-r from-[#9945FF] to-[#14F195] text-white font-bold py-3 px-6 rounded-xl shadow-lg hover:shadow-xl transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isRunning ? (
                        <>
                          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          {t("running")}
                        </>
                      ) : (
                        <>
                          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                          {t("run_demo")}
                        </>
                      )}
                    </button>
                  ) : currentStep < 11 ? (
                    <button onClick={goToNextStep} className="bg-gradient-to-r from-[#9945FF] to-[#14F195] text-white font-bold py-3 px-6 rounded-xl flex items-center gap-2">
                      {t("next_feature")}
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                    </button>
                  ) : (
                    <div className="px-6 py-3 bg-green-100 text-green-700 rounded-xl font-bold">
                      ✓ {t("complete_badge")}
                    </div>
                  )}
                </div>
              </div>
            </div>
            )}

            {error && (
              <div className="mb-6 p-4 backdrop-blur-md bg-red-50/90 border border-red-200/60 rounded-xl text-red-700 flex items-center justify-between shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-red-100 rounded-lg">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <span className="font-medium">{error}</span>
                </div>
                <button
                  onClick={() => { setError(null); initRef.current = false; }}
                  className="px-4 py-1.5 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 transition"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Animation Comparison - Side by Side */}
            {!isInitializing && (
            <div className="grid grid-cols-2 gap-6 mb-6">
              {/* Standard Token Animation */}
              <div className="backdrop-blur-md bg-white/80 rounded-2xl border-2 border-amber-300/60 overflow-hidden shadow-lg hover:shadow-xl transition-shadow">
                <div className="px-4 py-3 backdrop-blur-sm bg-amber-50/80 border-b border-amber-200/60 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-100 to-amber-200 flex items-center justify-center shadow-sm">
                    <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <span className="font-bold text-amber-800">{t("standard_token")}</span>
                  <span className="ml-auto px-2.5 py-1 bg-amber-200/80 text-amber-800 rounded-lg text-xs font-bold">{t("unregulated")}</span>
                </div>
                <div className="p-4 min-h-[250px] flex items-center justify-center bg-gradient-to-b from-amber-50/50 to-amber-100/30">
                  {renderAnimation("standard")}
                </div>
              </div>

              {/* STO Animation */}
              <div className="backdrop-blur-md bg-white/80 rounded-2xl border-2 border-[#9945FF]/50 overflow-hidden shadow-lg hover:shadow-xl transition-shadow">
                <div className="px-4 py-3 backdrop-blur-sm bg-[#9945FF]/10 border-b border-[#9945FF]/20 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#9945FF]/20 to-[#14F195]/20 flex items-center justify-center shadow-sm">
                    <svg className="w-5 h-5 text-[#9945FF]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </div>
                  <span className="font-bold text-[#9945FF]">{t("security_token")}</span>
                  <span className="ml-auto px-2.5 py-1 bg-[#9945FF]/20 text-[#9945FF] rounded-lg text-xs font-bold">{t("regulated")}</span>
                </div>
                <div className="p-4 min-h-[250px] flex items-center justify-center bg-gradient-to-b from-[#9945FF]/5 to-[#9945FF]/10">
                  {renderAnimation("sto")}
                </div>
              </div>
            </div>
            )}

            {/* Transaction Log with Tabs */}
            {txRecords.length > 0 && (
              <div className="backdrop-blur-md bg-white/80 rounded-2xl border border-slate-200/60 shadow-lg overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200/60 flex items-center justify-between backdrop-blur-sm bg-slate-50/50">
                  <div className="flex items-center gap-4">
                    <h3 className="font-bold text-slate-900">{t("tx_log")}</h3>
                    <div className="flex backdrop-blur-sm bg-slate-100/80 rounded-xl p-1 border border-slate-200/60">
                      {(["all", "standard", "sto"] as const).map(tab => (
                        <button
                          key={tab}
                          onClick={() => setLogTab(tab)}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            logTab === tab
                              ? tab === "standard" ? "bg-gradient-to-r from-amber-400 to-amber-500 text-white shadow-sm" :
                                tab === "sto" ? "bg-gradient-to-r from-[#9945FF] to-[#7C3AED] text-white shadow-sm" :
                                "bg-white text-slate-900 shadow-sm"
                              : "text-slate-500 hover:text-slate-700"
                          }`}
                        >
                          {tab === "all" ? t("tx_all") : tab === "standard" ? t("tx_standard") : t("tx_sto")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button onClick={resetDemo} className="text-xs text-[#9945FF] font-semibold hover:text-[#7C3AED] transition-colors">
                    {t("reset_demo")}
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500 font-medium sticky top-0">
                      <tr>
                        <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[11px]">{t("time")}</th>
                        <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[11px]">{t("type")}</th>
                        <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[11px]">{t("action")}</th>
                        <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[11px]">{t("status")}</th>
                        <th className="px-6 py-3 font-semibold uppercase tracking-wider text-[11px]">{t("tx")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTxRecords.map((tx, i) => (
                        <tr key={i} className={`hover:bg-slate-50/50 transition-colors ${
                          tx.type === "sto" ? "bg-[#9945FF]/5" : tx.type === "standard" ? "bg-amber-50/50" : ""
                        }`}>
                          <td className="px-6 py-3 text-slate-500 font-mono text-xs">{tx.timestamp}</td>
                          <td className="px-6 py-3">
                            <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                              tx.type === "sto" ? "bg-[#9945FF]/20 text-[#9945FF]" :
                              tx.type === "standard" ? "bg-amber-100 text-amber-700" :
                              "bg-slate-100 text-slate-600"
                            }`}>
                              {tx.type === "sto" ? "STO" : tx.type === "standard" ? "Standard" : "SYS"}
                            </span>
                          </td>
                          <td className="px-6 py-3 text-slate-700 text-xs">{tx.desc}</td>
                          <td className="px-6 py-3">
                            <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                              tx.status === "success" ? "bg-green-100 text-green-700" :
                              tx.status === "error" ? "bg-red-100 text-red-700" :
                              "bg-amber-100 text-amber-700"
                            }`}>
                              {tx.status === "success" ? "✓" : tx.status === "error" ? "✕" : "..."}
                            </span>
                          </td>
                          <td className="px-6 py-3 font-mono text-xs">
                            {tx.sig.startsWith("SIM_") || tx.sig === "BLOCKED" || tx.sig === "N/A" || tx.sig === "CONFIG" || tx.sig === "EXISTS" || tx.sig === "ACTIVE" || tx.sig === "LOCKUP" ? (
                              <span className="text-slate-400">--</span>
                            ) : (
                              <a href={explorerUrl(tx.sig)} target="_blank" rel="noopener noreferrer" className="text-[#9945FF] hover:underline">
                                {shortenHash(tx.sig)}
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
