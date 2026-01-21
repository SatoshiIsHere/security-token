"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, Keypair, Transaction } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  createInitializeMintInstruction,
  createInitializeTransferHookInstruction,
  createInitializePermanentDelegateInstruction,
  createInitializeDefaultAccountStateInstruction,
  createInitializeInterestBearingMintInstruction,
  getMintLen,
  ExtensionType,
  AccountState,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
} from "@solana/spl-token";
import { useSecurityTokenProgram, useComplianceProgram, useIdentityRegistryProgram } from "@/lib/useProgram";
import {
  getSecurityTokenConfigPDA,
  getExtraAccountMetaListPDA,
  getComplianceConfigPDA,
  getIdentityRegistryPDA,
  getIdentityPDA,
  getClaimPDA,
  getHolderRecordPDA,
} from "@/lib/pda";
import { PROGRAM_IDS, CLAIM_TOPICS } from "@/lib/constants";
import { BN } from "@coral-xyz/anchor";

export default function TokenPage() {
  const { publicKey, connected, signTransaction } = useWallet();
  const { connection } = useConnection();
  const securityTokenProgram = useSecurityTokenProgram();
  const complianceProgram = useComplianceProgram();
  const identityProgram = useIdentityRegistryProgram();

  const [mintAddress, setMintAddress] = useState("");
  const [recipientAddress, setRecipientAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [tokenInfo, setTokenInfo] = useState<{
    authority: string;
    mint: string;
    totalSupply: string;
    isControllable: boolean;
  } | null>(null);

  const showStatus = (type: "success" | "error", message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 5000);
  };

  const createSecurityToken = async () => {
    if (!securityTokenProgram || !complianceProgram || !identityProgram || !publicKey || !signTransaction) return;
    setLoading(true);
    try {
      const mintKeypair = Keypair.generate();
      const decimals = 6;

      const extensions = [
        ExtensionType.TransferHook,
        ExtensionType.PermanentDelegate,
        ExtensionType.DefaultAccountState,
        ExtensionType.InterestBearingConfig,
      ];
      const mintLen = getMintLen(extensions);
      const lamports = await connection.getMinimumBalanceForRentExemption(mintLen);

      const [tokenConfig] = getSecurityTokenConfigPDA(mintKeypair.publicKey);

      const createAccountIx = SystemProgram.createAccount({
        fromPubkey: publicKey,
        newAccountPubkey: mintKeypair.publicKey,
        space: mintLen,
        lamports,
        programId: TOKEN_2022_PROGRAM_ID,
      });

      const initTransferHookIx = createInitializeTransferHookInstruction(
        mintKeypair.publicKey,
        publicKey,
        PROGRAM_IDS.SECURITY_TOKEN,
        TOKEN_2022_PROGRAM_ID
      );

      const initPermanentDelegateIx = createInitializePermanentDelegateInstruction(
        mintKeypair.publicKey,
        tokenConfig,
        TOKEN_2022_PROGRAM_ID
      );

      const initDefaultStateIx = createInitializeDefaultAccountStateInstruction(
        mintKeypair.publicKey,
        AccountState.Frozen,
        TOKEN_2022_PROGRAM_ID
      );

      const initInterestBearingIx = createInitializeInterestBearingMintInstruction(
        mintKeypair.publicKey,
        tokenConfig,
        0,
        TOKEN_2022_PROGRAM_ID
      );

      const initMintIx = createInitializeMintInstruction(
        mintKeypair.publicKey,
        decimals,
        tokenConfig,
        tokenConfig,
        TOKEN_2022_PROGRAM_ID
      );

      const tx1 = new Transaction().add(
        createAccountIx,
        initTransferHookIx,
        initPermanentDelegateIx,
        initDefaultStateIx,
        initInterestBearingIx,
        initMintIx
      );

      const { blockhash } = await connection.getLatestBlockhash();
      tx1.recentBlockhash = blockhash;
      tx1.feePayer = publicKey;
      tx1.partialSign(mintKeypair);
      const signedTx1 = await signTransaction(tx1);
      const sig1 = await connection.sendRawTransaction(signedTx1.serialize());
      await connection.confirmTransaction(sig1, "confirmed");

      const [complianceConfig] = getComplianceConfigPDA(mintKeypair.publicKey);
      const complianceTx = await complianceProgram.methods
        .initializeCompliance(1000, new BN(0), 0, [])
        .accounts({
          authority: publicKey,
          tokenMint: mintKeypair.publicKey,
          complianceConfig,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const [registry] = getIdentityRegistryPDA(mintKeypair.publicKey);
      const registryTx = await identityProgram.methods
        .initializeRegistry([CLAIM_TOPICS.KYC])
        .accounts({
          authority: publicKey,
          tokenMint: mintKeypair.publicKey,
          registry,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const initTokenTx = await securityTokenProgram.methods
        .initializeSecurityToken()
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint: mintKeypair.publicKey,
          complianceConfig,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const [extraAccountMetaList] = getExtraAccountMetaListPDA(mintKeypair.publicKey);
      const extraMetaTx = await securityTokenProgram.methods
        .initializeExtraAccountMetaList()
        .accounts({
          payer: publicKey,
          extraAccountMetaList,
          mint: mintKeypair.publicKey,
          tokenConfig,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      setMintAddress(mintKeypair.publicKey.toBase58());
      showStatus("success", `Token created! Mint: ${mintKeypair.publicKey.toBase58().slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchTokenConfig = async () => {
    if (!securityTokenProgram || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const data = await (securityTokenProgram.account as any).securityTokenConfig.fetch(tokenConfig);

      setTokenInfo({
        authority: data.authority.toBase58(),
        mint: data.mint.toBase58(),
        totalSupply: data.totalSupply.toString(),
        isControllable: data.isControllable,
      });
      showStatus("success", "Token config fetched successfully");
    } catch (error: unknown) {
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const mintTokens = async () => {
    if (!securityTokenProgram || !publicKey || !mintAddress || !recipientAddress || !amount) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const recipient = new PublicKey(recipientAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);

      const destination = getAssociatedTokenAddressSync(mint, recipient, false, TOKEN_2022_PROGRAM_ID);
      const accountInfo = await connection.getAccountInfo(destination);

      if (!accountInfo) {
        const createAtaIx = createAssociatedTokenAccountInstruction(
          publicKey,
          destination,
          recipient,
          mint,
          TOKEN_2022_PROGRAM_ID
        );
        const tx = new Transaction().add(createAtaIx);
        const { blockhash } = await connection.getLatestBlockhash();
        tx.recentBlockhash = blockhash;
        tx.feePayer = publicKey;
        if (signTransaction) {
          const signedTx = await signTransaction(tx);
          const sig = await connection.sendRawTransaction(signedTx.serialize());
          await connection.confirmTransaction(sig, "confirmed");
        }
      }

      const mintTx = await securityTokenProgram.methods
        .mintSecurityToken(new BN(parseFloat(amount) * 1_000_000))
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          destination,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Minted ${amount} tokens! TX: ${mintTx.slice(0, 20)}...`);
      await fetchTokenConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const burnTokens = async () => {
    if (!securityTokenProgram || !publicKey || !mintAddress || !amount) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const source = getAssociatedTokenAddressSync(mint, publicKey, false, TOKEN_2022_PROGRAM_ID);

      const tx = await securityTokenProgram.methods
        .burnSecurityToken(new BN(parseFloat(amount) * 1_000_000))
        .accounts({
          holder: publicKey,
          tokenConfig,
          mint,
          source,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Burned ${amount} tokens! TX: ${tx.slice(0, 20)}...`);
      await fetchTokenConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const thawAccount = async () => {
    if (!securityTokenProgram || !publicKey || !mintAddress || !recipientAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const recipient = new PublicKey(recipientAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [registry] = getIdentityRegistryPDA(mint);
      const [identity] = getIdentityPDA(registry, recipient);
      const [claim] = getClaimPDA(identity, CLAIM_TOPICS.KYC);
      const [complianceConfig] = getComplianceConfigPDA(mint);
      const [holderRecord] = getHolderRecordPDA(complianceConfig, recipient);
      const tokenAccount = getAssociatedTokenAddressSync(mint, recipient, false, TOKEN_2022_PROGRAM_ID);

      const tx = await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          tokenAccount,
          identityRegistry: registry,
          identity,
          claim,
          complianceConfig,
          holderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Account thawed! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  if (!connected) {
    return (
      <div className="card text-center py-12">
        <p className="text-slate-400">Connect your wallet to manage tokens</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Token Operations</h1>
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
        <h2 className="text-lg font-semibold text-white mb-4">Create New Security Token</h2>
        <p className="text-slate-400 text-sm mb-4">
          Creates a new SPL Token-2022 with Transfer Hook, Permanent Delegate, Default Frozen State, and Interest Bearing extensions.
          Also initializes the compliance config and identity registry.
        </p>
        <button onClick={createSecurityToken} disabled={loading} className="btn-primary">
          {loading ? "Creating..." : "Create Security Token"}
        </button>
      </div>

      <div className="card">
        <h2 className="text-lg font-semibold text-white mb-4">Token Mint Address</h2>
        <div className="flex gap-2">
          <input
            type="text"
            placeholder="Token Mint Address (or create new above)"
            value={mintAddress}
            onChange={(e) => setMintAddress(e.target.value)}
            className="input flex-1"
          />
          <button onClick={fetchTokenConfig} disabled={loading || !mintAddress} className="btn-secondary">
            Fetch Info
          </button>
        </div>
        {tokenInfo && (
          <div className="mt-4 p-3 bg-dark-200 rounded-lg text-sm space-y-1">
            <p><span className="text-slate-400">Authority:</span> <code className="text-primary-400">{tokenInfo.authority.slice(0, 20)}...</code></p>
            <p><span className="text-slate-400">Mint:</span> <code className="text-primary-400">{tokenInfo.mint.slice(0, 20)}...</code></p>
            <p><span className="text-slate-400">Total Supply:</span> <span className="text-white">{(parseInt(tokenInfo.totalSupply) / 1_000_000).toLocaleString()}</span></p>
            <p><span className="text-slate-400">Controllable:</span> <span className={tokenInfo.isControllable ? "text-green-400" : "text-slate-400"}>{tokenInfo.isControllable ? "Yes" : "No"}</span></p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Mint Tokens</h2>
          <p className="text-slate-400 text-sm mb-4">
            Mint new tokens to a recipient (authority only)
          </p>
          <input
            type="text"
            placeholder="Recipient Wallet Address"
            value={recipientAddress}
            onChange={(e) => setRecipientAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <input
            type="number"
            placeholder="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input w-full mb-3"
          />
          <button
            onClick={mintTokens}
            disabled={loading || !mintAddress || !recipientAddress || !amount}
            className="btn-primary w-full"
          >
            {loading ? "Processing..." : "Mint Tokens"}
          </button>
        </div>

        <div className="card">
          <h2 className="text-lg font-semibold text-white mb-4">Burn Tokens</h2>
          <p className="text-slate-400 text-sm mb-4">
            Burn tokens from your own wallet
          </p>
          <input
            type="number"
            placeholder="Amount to Burn"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input w-full mb-3"
          />
          <button
            onClick={burnTokens}
            disabled={loading || !mintAddress || !amount}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50 transition-colors w-full"
          >
            {loading ? "Processing..." : "Burn Tokens"}
          </button>
        </div>

        <div className="card lg:col-span-2">
          <h2 className="text-lg font-semibold text-white mb-4">Thaw Token Account</h2>
          <p className="text-slate-400 text-sm mb-4">
            Unfreeze a token account after identity and compliance verification. Requires:
            registered identity, valid KYC claim, and holder record.
          </p>
          <div className="flex gap-3">
            <input
              type="text"
              placeholder="Account Owner Wallet Address"
              value={recipientAddress}
              onChange={(e) => setRecipientAddress(e.target.value)}
              className="input flex-1"
            />
            <button
              onClick={thawAccount}
              disabled={loading || !mintAddress || !recipientAddress}
              className="btn-primary"
            >
              {loading ? "Processing..." : "Thaw Account"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
