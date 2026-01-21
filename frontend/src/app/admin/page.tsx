"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { useSecurityTokenProgram } from "@/lib/useProgram";
import {
  getSecurityTokenConfigPDA,
  getComplianceConfigPDA,
  getHolderRecordPDA,
} from "@/lib/pda";
import { PERMISSIONS } from "@/lib/constants";
import { BN } from "@coral-xyz/anchor";

export default function AdminPage() {
  const { publicKey, connected } = useWallet();
  const { connection } = useConnection();
  const program = useSecurityTokenProgram();

  const [mintAddress, setMintAddress] = useState("");
  const [sourceAddress, setSourceAddress] = useState("");
  const [destinationAddress, setDestinationAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [lostWalletAddress, setLostWalletAddress] = useState("");
  const [newWalletAddress, setNewWalletAddress] = useState("");
  const [targetAccount, setTargetAccount] = useState("");
  const [interestRate, setInterestRate] = useState("0");
  const [adminWallet, setAdminWallet] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<bigint[]>([]);
  const [adminRoles, setAdminRoles] = useState<{ wallet: string; permissions: bigint; active: boolean }[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const showStatus = (type: "success" | "error", message: string) => {
    setStatus({ type, message });
    setTimeout(() => setStatus(null), 5000);
  };

  const forcedTransfer = async () => {
    if (!program || !publicKey || !mintAddress || !sourceAddress || !destinationAddress || !amount) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const sourceOwner = new PublicKey(sourceAddress);
      const destOwner = new PublicKey(destinationAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [complianceConfig] = getComplianceConfigPDA(mint);
      const [receiverHolderRecord] = getHolderRecordPDA(complianceConfig, destOwner);

      const source = getAssociatedTokenAddressSync(mint, sourceOwner, false, TOKEN_2022_PROGRAM_ID);
      const destination = getAssociatedTokenAddressSync(mint, destOwner, false, TOKEN_2022_PROGRAM_ID);

      const tx = await program.methods
        .forcedTransfer(new BN(parseFloat(amount) * 1_000_000))
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          source,
          destination,
          complianceConfig,
          receiverHolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Forced transfer complete! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const forcedBurn = async () => {
    if (!program || !publicKey || !mintAddress || !sourceAddress || !amount) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const sourceOwner = new PublicKey(sourceAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const source = getAssociatedTokenAddressSync(mint, sourceOwner, false, TOKEN_2022_PROGRAM_ID);

      const tx = await program.methods
        .forcedBurn(new BN(parseFloat(amount) * 1_000_000))
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          source,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Forced burn complete! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const recoveryAddress = async () => {
    if (!program || !publicKey || !mintAddress || !lostWalletAddress || !newWalletAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const lostWallet = new PublicKey(lostWalletAddress);
      const newWallet = new PublicKey(newWalletAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const [complianceConfig] = getComplianceConfigPDA(mint);
      const [newHolderRecord] = getHolderRecordPDA(complianceConfig, newWallet);

      const lostWalletTokenAccount = getAssociatedTokenAddressSync(mint, lostWallet, false, TOKEN_2022_PROGRAM_ID);
      const newWalletTokenAccount = getAssociatedTokenAddressSync(mint, newWallet, false, TOKEN_2022_PROGRAM_ID);

      const tx = await program.methods
        .recoveryAddress()
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          lostWalletTokenAccount,
          newWalletTokenAccount,
          complianceConfig,
          newHolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Recovery complete! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const freezeAccount = async () => {
    if (!program || !publicKey || !mintAddress || !targetAccount) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const target = new PublicKey(targetAccount);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const tokenAccount = getAssociatedTokenAddressSync(mint, target, false, TOKEN_2022_PROGRAM_ID);

      const tx = await program.methods
        .freezeTokenAccount()
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          tokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Account frozen! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const updateInterestRate = async () => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);

      const tx = await program.methods
        .updateInterestRate(parseInt(interestRate))
        .accounts({
          authority: publicKey,
          tokenConfig,
          mint,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      showStatus("success", `Interest rate updated! TX: ${tx.slice(0, 20)}...`);
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const togglePermission = (perm: bigint) => {
    setSelectedPermissions(prev =>
      prev.includes(perm)
        ? prev.filter(p => p !== perm)
        : [...prev, perm]
    );
  };

  const calculatePermissions = (): bigint => {
    return selectedPermissions.reduce((acc, p) => acc | p, BigInt(0));
  };

  const fetchAdminRoles = async () => {
    if (!program || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const data = await (program.account as any).securityTokenConfig.fetch(tokenConfig);

      if (data.adminRoles) {
        setAdminRoles(
          data.adminRoles.map((role: any) => ({
            wallet: role.wallet.toBase58(),
            permissions: BigInt(role.permissions.toString()),
            active: role.active,
          }))
        );
      }
      showStatus("success", "Admin roles fetched successfully");
    } catch (error: unknown) {
      showStatus("error", `Failed to fetch: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const addAdmin = async () => {
    if (!program || !publicKey || !mintAddress || !adminWallet) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const admin = new PublicKey(adminWallet);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const permissions = calculatePermissions();

      const tx = await program.methods
        .addAdmin(admin, new BN(permissions.toString()))
        .accounts({
          authority: publicKey,
          tokenConfig,
        })
        .rpc();

      showStatus("success", `Admin added! TX: ${tx.slice(0, 20)}...`);
      await fetchAdminRoles();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const removeAdmin = async (walletAddress: string) => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const admin = new PublicKey(walletAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);

      const tx = await program.methods
        .removeAdmin(admin)
        .accounts({
          authority: publicKey,
          tokenConfig,
        })
        .rpc();

      showStatus("success", `Admin removed! TX: ${tx.slice(0, 20)}...`);
      await fetchAdminRoles();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const updateAdminPermissions = async (walletAddress: string) => {
    if (!program || !publicKey || !mintAddress) return;
    setLoading(true);
    try {
      const mint = new PublicKey(mintAddress);
      const admin = new PublicKey(walletAddress);
      const [tokenConfig] = getSecurityTokenConfigPDA(mint);
      const permissions = calculatePermissions();

      const tx = await program.methods
        .updateAdminPermissions(admin, new BN(permissions.toString()))
        .accounts({
          authority: publicKey,
          tokenConfig,
        })
        .rpc();

      showStatus("success", `Permissions updated! TX: ${tx.slice(0, 20)}...`);
      await fetchAdminRoles();
    } catch (error: unknown) {
      showStatus("error", `Failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading(false);
    }
  };

  const getPermissionNames = (permissions: bigint): string[] => {
    const names: string[] = [];
    if (permissions & PERMISSIONS.MINT) names.push("Mint");
    if (permissions & PERMISSIONS.BURN) names.push("Burn");
    if (permissions & PERMISSIONS.FREEZE) names.push("Freeze");
    if (permissions & PERMISSIONS.THAW) names.push("Thaw");
    if (permissions & PERMISSIONS.FORCED_TRANSFER) names.push("Forced Transfer");
    if (permissions & PERMISSIONS.RECOVERY) names.push("Recovery");
    if (permissions & PERMISSIONS.UPDATE_INTEREST) names.push("Update Interest");
    if (permissions & PERMISSIONS.MANAGE_DOCUMENTS) names.push("Manage Documents");
    if (permissions & PERMISSIONS.MANAGE_ADMINS) names.push("Manage Admins");
    return names;
  };

  if (!connected) {
    return (
      <div className="card text-center py-12">
        <p className="text-slate-400">Connect your wallet to access admin controls</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Admin Controls</h1>
        <span className="px-3 py-1 bg-red-900/50 text-red-400 rounded-full text-sm">Authority Only</span>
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
        <div className="card border-red-900/50">
          <h2 className="text-lg font-semibold text-white mb-4">Forced Transfer</h2>
          <p className="text-slate-400 text-sm mb-4">
            Transfer tokens between accounts without owner signature. Uses Permanent Delegate.
          </p>
          <input
            type="text"
            placeholder="Source Owner Address"
            value={sourceAddress}
            onChange={(e) => setSourceAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <input
            type="text"
            placeholder="Destination Owner Address"
            value={destinationAddress}
            onChange={(e) => setDestinationAddress(e.target.value)}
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
            onClick={forcedTransfer}
            disabled={loading || !mintAddress || !sourceAddress || !destinationAddress || !amount}
            className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50 transition-colors"
          >
            {loading ? "Processing..." : "Execute Forced Transfer"}
          </button>
        </div>

        <div className="card border-red-900/50">
          <h2 className="text-lg font-semibold text-white mb-4">Forced Burn</h2>
          <p className="text-slate-400 text-sm mb-4">
            Burn tokens from any account without owner signature. Uses Permanent Delegate.
          </p>
          <input
            type="text"
            placeholder="Source Owner Address"
            value={sourceAddress}
            onChange={(e) => setSourceAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <input
            type="number"
            placeholder="Amount to Burn"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="input w-full mb-3"
          />
          <button
            onClick={forcedBurn}
            disabled={loading || !mintAddress || !sourceAddress || !amount}
            className="w-full px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg disabled:opacity-50 transition-colors"
          >
            {loading ? "Processing..." : "Execute Forced Burn"}
          </button>
        </div>

        <div className="card border-yellow-900/50">
          <h2 className="text-lg font-semibold text-white mb-4">Recovery Address</h2>
          <p className="text-slate-400 text-sm mb-4">
            Recover tokens from a lost wallet to a new wallet. Transfers all tokens.
          </p>
          <input
            type="text"
            placeholder="Lost Wallet Address"
            value={lostWalletAddress}
            onChange={(e) => setLostWalletAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <input
            type="text"
            placeholder="New Wallet Address"
            value={newWalletAddress}
            onChange={(e) => setNewWalletAddress(e.target.value)}
            className="input w-full mb-3"
          />
          <button
            onClick={recoveryAddress}
            disabled={loading || !mintAddress || !lostWalletAddress || !newWalletAddress}
            className="w-full px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg disabled:opacity-50 transition-colors"
          >
            {loading ? "Processing..." : "Recover Tokens"}
          </button>
        </div>

        <div className="card border-blue-900/50">
          <h2 className="text-lg font-semibold text-white mb-4">Freeze Account</h2>
          <p className="text-slate-400 text-sm mb-4">
            Freeze a token account, preventing all transfers.
          </p>
          <input
            type="text"
            placeholder="Account Owner Address"
            value={targetAccount}
            onChange={(e) => setTargetAccount(e.target.value)}
            className="input w-full mb-3"
          />
          <button
            onClick={freezeAccount}
            disabled={loading || !mintAddress || !targetAccount}
            className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 transition-colors"
          >
            {loading ? "Processing..." : "Freeze Account"}
          </button>
        </div>

        <div className="card border-purple-900/50 lg:col-span-2">
          <h2 className="text-lg font-semibold text-white mb-4">Update Interest Rate</h2>
          <p className="text-slate-400 text-sm mb-4">
            Update the interest bearing rate for the token. Rate is in basis points (e.g., 500 = 5%).
          </p>
          <div className="flex gap-3">
            <input
              type="number"
              placeholder="Interest Rate (basis points)"
              value={interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
              className="input flex-1"
            />
            <button
              onClick={updateInterestRate}
              disabled={loading || !mintAddress}
              className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg disabled:opacity-50 transition-colors"
            >
              {loading ? "Processing..." : "Update Rate"}
            </button>
          </div>
        </div>
      </div>

      <div className="card border-green-900/50">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Admin Role Management</h2>
          <button
            onClick={fetchAdminRoles}
            disabled={loading || !mintAddress}
            className="btn-secondary text-sm"
          >
            Refresh
          </button>
        </div>
        <p className="text-slate-400 text-sm mb-4">
          Manage admin roles and their permissions for this security token.
        </p>

        <div className="mb-6">
          <h3 className="text-sm font-medium text-white mb-2">Add New Admin</h3>
          <input
            type="text"
            placeholder="Admin Wallet Address"
            value={adminWallet}
            onChange={(e) => setAdminWallet(e.target.value)}
            className="input w-full mb-3"
          />
          <div className="mb-3">
            <label className="text-sm text-slate-400 block mb-2">Permissions</label>
            <div className="flex flex-wrap gap-2">
              {Object.entries(PERMISSIONS).filter(([key]) => key !== "ALL").map(([name, value]) => (
                <button
                  key={name}
                  onClick={() => togglePermission(value)}
                  className={`px-3 py-1 rounded text-sm ${
                    selectedPermissions.includes(value)
                      ? "bg-green-600 text-white"
                      : "bg-slate-700 text-slate-300"
                  }`}
                >
                  {name.replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={addAdmin}
            disabled={loading || !mintAddress || !adminWallet}
            className="btn-primary w-full"
          >
            {loading ? "Processing..." : "Add Admin"}
          </button>
        </div>

        {adminRoles.length > 0 && (
          <div>
            <h3 className="text-sm font-medium text-white mb-2">Current Admins</h3>
            <div className="space-y-3">
              {adminRoles.filter(role => role.active).map((role) => (
                <div key={role.wallet} className="p-3 bg-dark-200 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <code className="text-primary-400 text-sm">{role.wallet.slice(0, 20)}...</code>
                    <button
                      onClick={() => removeAdmin(role.wallet)}
                      disabled={loading}
                      className="text-xs px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {getPermissionNames(role.permissions).map((name) => (
                      <span key={name} className="px-2 py-0.5 bg-slate-700 text-slate-300 text-xs rounded">
                        {name}
                      </span>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      setAdminWallet(role.wallet);
                      updateAdminPermissions(role.wallet);
                    }}
                    disabled={loading}
                    className="mt-2 text-xs text-primary-400 hover:text-primary-300"
                  >
                    Update with selected permissions
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
