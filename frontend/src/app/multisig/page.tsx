"use client";

import { useState, useEffect } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useSecurityTokenProgram } from "@/lib/useProgram";
import {
  getSecurityTokenConfigPDA,
  getComplianceConfigPDA,
  getHolderRecordPDA,
  getMultiSigConfigPDA,
  getPendingOperationPDA,
} from "@/lib/pda";
import { OPERATION_TYPES } from "@/lib/constants";
import { BN } from "@coral-xyz/anchor";

interface MultiSigSigner {
  pubkey: string;
  hasSigned: boolean;
}

interface MultiSigConfig {
  tokenConfig: string;
  signers: MultiSigSigner[];
  threshold: number;
  proposalCount: bigint;
}

interface PendingOperation {
  pda: string;
  operationType: number;
  proposer: string;
  createdAt: number;
  executeAfter: number;
  executed: boolean;
  cancelled: boolean;
  approvals: string[];
  amount: bigint;
  source: string;
  destination: string;
}

export default function MultiSigPage() {
  const { publicKey, connected } = useWallet();
  const { connection } = useConnection();
  const program = useSecurityTokenProgram();

  const [mintAddress, setMintAddress] = useState("");
  const [multiSigConfig, setMultiSigConfig] = useState<MultiSigConfig | null>(null);
  const [pendingOperations, setPendingOperations] = useState<PendingOperation[]>([]);

  // Initialize Multi-Sig
  const [newSigners, setNewSigners] = useState("");
  const [threshold, setThreshold] = useState("2");

  // Propose Operation
  const [operationType, setOperationType] = useState(OPERATION_TYPES.FORCED_TRANSFER);
  const [timelockSeconds, setTimelockSeconds] = useState("3600");
  const [amount, setAmount] = useState("");
  const [sourceAddress, setSourceAddress] = useState("");
  const [destinationAddress, setDestinationAddress] = useState("");

  // Manage Signers
  const [newSignerAddress, setNewSignerAddress] = useState("");
  const [signerToRemove, setSignerToRemove] = useState("");
  const [newThreshold, setNewThreshold] = useState("");

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showStatus = (type: "success" | "error", message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 5000);
  };

  const fetchMultiSigConfig = async () => {
    if (!program || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);

      const data = await (program.account as any).multiSigConfig.fetch(multisigConfigPda);
      setMultiSigConfig({
        tokenConfig: data.tokenConfig.toBase58(),
        signers: data.signers.map((s: any) => ({
          pubkey: s.pubkey.toBase58(),
          hasSigned: s.hasSigned,
        })),
        threshold: data.threshold,
        proposalCount: BigInt(data.proposalCount.toString()),
      });

      // Fetch pending operations
      const operations: PendingOperation[] = [];
      const proposalCount = BigInt(data.proposalCount.toString());
      for (let i = BigInt(0); i < proposalCount; i = i + BigInt(1)) {
        try {
          const [opPda] = getPendingOperationPDA(tokenConfig, i);
          const opData = await (program.account as any).pendingOperation.fetch(opPda);
          if (!opData.executed && !opData.cancelled) {
            operations.push({
              pda: opPda.toBase58(),
              operationType: opData.operationType,
              proposer: opData.proposer.toBase58(),
              createdAt: opData.createdAt.toNumber(),
              executeAfter: opData.executeAfter.toNumber(),
              executed: opData.executed,
              cancelled: opData.cancelled,
              approvals: opData.approvals.map((a: any) => a.toBase58()),
              amount: BigInt(opData.amount.toString()),
              source: opData.source.toBase58(),
              destination: opData.destination.toBase58(),
            });
          }
        } catch {
          // Operation doesn't exist or error fetching
        }
      }
      setPendingOperations(operations);
      showStatus("success", "Multi-sig config fetched successfully");
    } catch (error: unknown) {
      setMultiSigConfig(null);
      setPendingOperations([]);
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const initializeMultiSig = async () => {
    if (!program || !publicKey || !mintAddress || !newSigners) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);

      const signerAddresses = newSigners.split(",").map((s) => new PublicKey(s.trim()));
      const thresholdNum = parseInt(threshold);

      const tx = await program.methods
        .initializeMultisig(signerAddresses, thresholdNum)
        .accounts({
          authority: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Multi-sig initialized! TX: ${tx.slice(0, 20)}...`);
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const proposeOperation = async () => {
    if (!program || !publicKey || !mintAddress || !sourceAddress || !destinationAddress || !amount) return;
    if (!multiSigConfig) {
      showStatus("error", "Multi-sig not initialized");
      return;
    }
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);
      const [pendingOperationPda] = getPendingOperationPDA(tokenConfig, multiSigConfig.proposalCount);

      const sourceOwner = new PublicKey(sourceAddress);
      const destOwner = new PublicKey(destinationAddress);
      const source = getAssociatedTokenAddressSync(mint, sourceOwner, false, TOKEN_2022_PROGRAM_ID);
      const destination = getAssociatedTokenAddressSync(mint, destOwner, false, TOKEN_2022_PROGRAM_ID);

      const tx = await program.methods
        .proposeOperation(operationType, new BN(timelockSeconds), new BN(parseFloat(amount) * 1_000_000))
        .accounts({
          proposer: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
          pendingOperation: pendingOperationPda,
          source,
          destination,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      showStatus("success", `Operation proposed! TX: ${tx.slice(0, 20)}...`);
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const approveOperation = async (operationPda: string) => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);

      const tx = await program.methods
        .approveOperation()
        .accounts({
          signer: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
          pendingOperation: new PublicKey(operationPda),
        })
        .rpc();

      showStatus("success", `Operation approved! TX: ${tx.slice(0, 20)}...`);
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const executeOperation = async (operation: PendingOperation) => {
    if (!program || !publicKey || !mintAddress || !multiSigConfig) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);
      const [complianceConfig] = getComplianceConfigPDA(mint);

      const destOwner = await connection.getAccountInfo(new PublicKey(operation.destination));
      const destinationTokenAccount = new PublicKey(operation.destination);
      const destInfo = await connection.getParsedAccountInfo(destinationTokenAccount);
      const destOwnerKey = (destInfo.value?.data as any)?.parsed?.info?.owner;
      const [destinationHolderRecord] = getHolderRecordPDA(complianceConfig, new PublicKey(destOwnerKey));

      const tx = await program.methods
        .executeOperation()
        .accounts({
          executor: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
          pendingOperation: new PublicKey(operation.pda),
          mint,
          source: new PublicKey(operation.source),
          destination: destinationTokenAccount,
          complianceConfig,
          destinationHolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Operation executed! TX: ${tx.slice(0, 20)}...`);
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const cancelOperation = async (operationPda: string) => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);

      const tx = await program.methods
        .cancelOperation()
        .accounts({
          authority: publicKey,
          tokenConfig,
          pendingOperation: new PublicKey(operationPda),
        })
        .rpc();

      showStatus("success", `Operation cancelled! TX: ${tx.slice(0, 20)}...`);
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const addSigner = async () => {
    if (!program || !publicKey || !mintAddress || !newSignerAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);

      const tx = await program.methods
        .addMultisigSigner(new PublicKey(newSignerAddress))
        .accounts({
          authority: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
        })
        .rpc();

      showStatus("success", `Signer added! TX: ${tx.slice(0, 20)}...`);
      setNewSignerAddress("");
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const removeSigner = async () => {
    if (!program || !publicKey || !mintAddress || !signerToRemove) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);

      const tx = await program.methods
        .removeMultisigSigner(new PublicKey(signerToRemove))
        .accounts({
          authority: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
        })
        .rpc();

      showStatus("success", `Signer removed! TX: ${tx.slice(0, 20)}...`);
      setSignerToRemove("");
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const updateThreshold = async () => {
    if (!program || !publicKey || !mintAddress || !newThreshold) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [multisigConfigPda] = getMultiSigConfigPDA(tokenConfig);

      const tx = await program.methods
        .updateMultisigThreshold(parseInt(newThreshold))
        .accounts({
          authority: publicKey,
          tokenConfig,
          multisigConfig: multisigConfigPda,
        })
        .rpc();

      showStatus("success", `Threshold updated! TX: ${tx.slice(0, 20)}...`);
      setNewThreshold("");
      await fetchMultiSigConfig();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const getOperationTypeName = (type: number): string => {
    switch (type) {
      case OPERATION_TYPES.FORCED_TRANSFER:
        return "Forced Transfer";
      case OPERATION_TYPES.FORCED_BURN:
        return "Forced Burn";
      case OPERATION_TYPES.RECOVERY:
        return "Recovery";
      case OPERATION_TYPES.UPDATE_AUTHORITY:
        return "Update Authority";
      default:
        return "Unknown";
    }
  };

  const formatTimestamp = (ts: number): string => {
    return new Date(ts * 1000).toLocaleString();
  };

  const canExecute = (op: PendingOperation): boolean => {
    const now = Math.floor(Date.now() / 1000);
    return (
      !op.executed &&
      !op.cancelled &&
      now >= op.executeAfter &&
      multiSigConfig !== null &&
      op.approvals.length >= multiSigConfig.threshold
    );
  };

  if (!connected) {
    return (
      <div className="card text-center py-12">
        <p className="text-slate-400">Connect your wallet to access multi-sig controls</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Multi-Sig Management</h1>
        <span className="px-3 py-1 bg-purple-900/50 text-purple-400 rounded-full text-sm">
          N-of-M Threshold Signing
        </span>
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
        <div className="flex gap-3">
          <input
            type="text"
            placeholder="Token Mint Address"
            value={mintAddress}
            onChange={(e) => setMintAddress(e.target.value)}
            className="input flex-1"
          />
          <button
            onClick={fetchMultiSigConfig}
            disabled={loading || !mintAddress}
            className="btn-secondary"
          >
            Load
          </button>
        </div>
      </div>

      {!multiSigConfig && mintAddress && (
        <div className="card border-purple-900/50">
          <h2 className="text-lg font-semibold text-white mb-4">Initialize Multi-Sig</h2>
          <p className="text-slate-400 text-sm mb-4">
            Set up multi-signature control for sensitive operations. Enter signer addresses separated by commas.
          </p>
          <textarea
            placeholder="Signer addresses (comma separated)"
            value={newSigners}
            onChange={(e) => setNewSigners(e.target.value)}
            className="input w-full mb-3 h-24"
          />
          <div className="flex gap-3 mb-3">
            <input
              type="number"
              placeholder="Threshold"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              className="input w-32"
              min="1"
            />
            <span className="text-slate-400 self-center">
              of {newSigners.split(",").filter((s) => s.trim()).length || "N"} signers required
            </span>
          </div>
          <button
            onClick={initializeMultiSig}
            disabled={loading || !newSigners || !threshold}
            className="btn-primary w-full"
          >
            {loading ? "Processing..." : "Initialize Multi-Sig"}
          </button>
        </div>
      )}

      {multiSigConfig && (
        <>
          <div className="card border-blue-900/50">
            <h2 className="text-lg font-semibold text-white mb-4">Current Configuration</h2>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <span className="text-slate-400 text-sm">Threshold</span>
                <p className="text-white text-xl font-bold">
                  {multiSigConfig.threshold} of {multiSigConfig.signers.length}
                </p>
              </div>
              <div>
                <span className="text-slate-400 text-sm">Total Proposals</span>
                <p className="text-white text-xl font-bold">{multiSigConfig.proposalCount.toString()}</p>
              </div>
            </div>
            <div>
              <span className="text-slate-400 text-sm block mb-2">Signers</span>
              <div className="space-y-2">
                {multiSigConfig.signers.map((signer, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2 bg-dark-200 rounded"
                  >
                    <code className="text-primary-400 text-sm">{signer.pubkey.slice(0, 20)}...</code>
                    {signer.pubkey === publicKey?.toBase58() && (
                      <span className="text-xs px-2 py-0.5 bg-green-600 text-white rounded">You</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="card border-green-900/50">
              <h3 className="text-md font-semibold text-white mb-3">Add Signer</h3>
              <input
                type="text"
                placeholder="New signer address"
                value={newSignerAddress}
                onChange={(e) => setNewSignerAddress(e.target.value)}
                className="input w-full mb-3"
              />
              <button
                onClick={addSigner}
                disabled={loading || !newSignerAddress}
                className="btn-primary w-full text-sm"
              >
                Add Signer
              </button>
            </div>

            <div className="card border-red-900/50">
              <h3 className="text-md font-semibold text-white mb-3">Remove Signer</h3>
              <select
                value={signerToRemove}
                onChange={(e) => setSignerToRemove(e.target.value)}
                className="input w-full mb-3"
              >
                <option value="">Select signer to remove</option>
                {multiSigConfig.signers.map((s) => (
                  <option key={s.pubkey} value={s.pubkey}>
                    {s.pubkey.slice(0, 20)}...
                  </option>
                ))}
              </select>
              <button
                onClick={removeSigner}
                disabled={loading || !signerToRemove}
                className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50 transition-colors text-sm"
              >
                Remove Signer
              </button>
            </div>

            <div className="card border-yellow-900/50">
              <h3 className="text-md font-semibold text-white mb-3">Update Threshold</h3>
              <input
                type="number"
                placeholder="New threshold"
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
                className="input w-full mb-3"
                min="1"
                max={multiSigConfig.signers.length}
              />
              <button
                onClick={updateThreshold}
                disabled={loading || !newThreshold}
                className="w-full px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg disabled:opacity-50 transition-colors text-sm"
              >
                Update Threshold
              </button>
            </div>
          </div>

          <div className="card border-purple-900/50">
            <h2 className="text-lg font-semibold text-white mb-4">Propose New Operation</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="text-slate-400 text-sm block mb-1">Operation Type</label>
                <select
                  value={operationType}
                  onChange={(e) => setOperationType(parseInt(e.target.value))}
                  className="input w-full"
                >
                  <option value={OPERATION_TYPES.FORCED_TRANSFER}>Forced Transfer</option>
                  <option value={OPERATION_TYPES.FORCED_BURN}>Forced Burn</option>
                  <option value={OPERATION_TYPES.RECOVERY}>Recovery</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 text-sm block mb-1">Time-Lock (seconds)</label>
                <input
                  type="number"
                  value={timelockSeconds}
                  onChange={(e) => setTimelockSeconds(e.target.value)}
                  className="input w-full"
                  min="0"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <input
                type="text"
                placeholder="Source Owner Address"
                value={sourceAddress}
                onChange={(e) => setSourceAddress(e.target.value)}
                className="input w-full"
              />
              <input
                type="text"
                placeholder="Destination Owner Address"
                value={destinationAddress}
                onChange={(e) => setDestinationAddress(e.target.value)}
                className="input w-full"
              />
              <input
                type="number"
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="input w-full"
              />
            </div>
            <button
              onClick={proposeOperation}
              disabled={loading || !sourceAddress || !destinationAddress || !amount}
              className="btn-primary w-full"
            >
              {loading ? "Processing..." : "Propose Operation"}
            </button>
          </div>

          {pendingOperations.length > 0 && (
            <div className="card">
              <h2 className="text-lg font-semibold text-white mb-4">Pending Operations</h2>
              <div className="space-y-4">
                {pendingOperations.map((op) => (
                  <div key={op.pda} className="p-4 bg-dark-200 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-white font-medium">{getOperationTypeName(op.operationType)}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 text-sm">
                          {op.approvals.length}/{multiSigConfig.threshold} approvals
                        </span>
                        {canExecute(op) && (
                          <span className="px-2 py-0.5 bg-green-600 text-white text-xs rounded">Ready</span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-sm mb-3">
                      <div>
                        <span className="text-slate-400">Amount:</span>
                        <span className="text-white ml-2">{(Number(op.amount) / 1_000_000).toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Execute After:</span>
                        <span className="text-white ml-2">{formatTimestamp(op.executeAfter)}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400">Source:</span>
                        <code className="text-primary-400 ml-2 text-xs">{op.source.slice(0, 30)}...</code>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-400">Destination:</span>
                        <code className="text-primary-400 ml-2 text-xs">{op.destination.slice(0, 30)}...</code>
                      </div>
                    </div>
                    <div className="mb-3">
                      <span className="text-slate-400 text-sm block mb-1">Approvers:</span>
                      <div className="flex flex-wrap gap-1">
                        {op.approvals.map((a) => (
                          <span
                            key={a}
                            className={`px-2 py-0.5 text-xs rounded ${
                              a === publicKey?.toBase58()
                                ? "bg-green-600 text-white"
                                : "bg-slate-700 text-slate-300"
                            }`}
                          >
                            {a.slice(0, 8)}...
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {!op.approvals.includes(publicKey?.toBase58() || "") &&
                        multiSigConfig.signers.some((s) => s.pubkey === publicKey?.toBase58()) && (
                          <button
                            onClick={() => approveOperation(op.pda)}
                            disabled={loading}
                            className="flex-1 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm"
                          >
                            Approve
                          </button>
                        )}
                      {canExecute(op) && (
                        <button
                          onClick={() => executeOperation(op)}
                          disabled={loading}
                          className="flex-1 px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded text-sm"
                        >
                          Execute
                        </button>
                      )}
                      <button
                        onClick={() => cancelOperation(op.pda)}
                        disabled={loading}
                        className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
