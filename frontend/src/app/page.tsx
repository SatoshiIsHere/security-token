"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";

const features = [
  {
    title: "Identity Registry",
    description: "Register investors, manage KYC claims, trusted issuers",
    href: "/identity",
    icon: "👤",
    color: "from-blue-500 to-blue-600",
  },
  {
    title: "Compliance",
    description: "Configure transfer rules, lock-up periods, holder limits",
    href: "/compliance",
    icon: "⚖️",
    color: "from-purple-500 to-purple-600",
  },
  {
    title: "Token Operations",
    description: "Mint, burn, transfer security tokens",
    href: "/token",
    icon: "🪙",
    color: "from-green-500 to-green-600",
  },
  {
    title: "Admin Controls",
    description: "Forced transfers, recovery, freeze/thaw accounts",
    href: "/admin",
    icon: "🔐",
    color: "from-red-500 to-red-600",
  },
];

const flowSteps = [
  { step: 1, title: "Setup Token", description: "Create mint with Transfer Hook" },
  { step: 2, title: "Register Identity", description: "KYC verification on-chain" },
  { step: 3, title: "Issue Claim", description: "Trusted issuer adds claim" },
  { step: 4, title: "Register Holder", description: "Add to compliance whitelist" },
  { step: 5, title: "Thaw Account", description: "Activate after verification" },
  { step: 6, title: "Mint Tokens", description: "Issue security tokens" },
  { step: 7, title: "Transfer", description: "Compliant peer-to-peer transfers" },
];

export default function Dashboard() {
  const { connected } = useWallet();

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold text-white">
          Security Token Standard
        </h1>
        <p className="text-xl text-slate-400 max-w-2xl mx-auto">
          Compliant security tokens on Solana with Transfer Hook enforcement.
          Inspired by T-REX (ERC-3643).
        </p>
        {!connected && (
          <p className="text-primary-400 text-sm">
            Connect your wallet to get started
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {features.map((feature) => (
          <Link
            key={feature.href}
            href={feature.href}
            className="card hover:border-slate-600 transition-all group"
          >
            <div
              className={`w-12 h-12 rounded-lg bg-gradient-to-br ${feature.color} flex items-center justify-center text-2xl mb-4 group-hover:scale-110 transition-transform`}
            >
              {feature.icon}
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">
              {feature.title}
            </h3>
            <p className="text-slate-400 text-sm">{feature.description}</p>
          </Link>
        ))}
      </div>

      <div className="card">
        <h2 className="text-xl font-semibold text-white mb-6">
          Token Lifecycle Flow
        </h2>
        <div className="flex flex-wrap gap-2 items-center justify-center">
          {flowSteps.map((item, index) => (
            <div key={item.step} className="flex items-center">
              <div className="flex flex-col items-center p-3 bg-dark-200 rounded-lg min-w-[120px]">
                <div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-white font-bold text-sm mb-2">
                  {item.step}
                </div>
                <span className="text-white text-sm font-medium text-center">
                  {item.title}
                </span>
                <span className="text-slate-500 text-xs text-center mt-1">
                  {item.description}
                </span>
              </div>
              {index < flowSteps.length - 1 && (
                <span className="text-slate-600 mx-2 text-xl">→</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <h3 className="text-lg font-semibold text-white mb-2">Programs</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Identity Registry</span>
              <code className="text-primary-400 text-xs">3NFq...sUjH</code>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Compliance</span>
              <code className="text-primary-400 text-xs">5y96...jWGT</code>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Security Token</span>
              <code className="text-primary-400 text-xs">Dszk...MWGT</code>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 className="text-lg font-semibold text-white mb-2">Token Extensions</h3>
          <ul className="space-y-1 text-sm text-slate-400">
            <li>✓ Transfer Hook</li>
            <li>✓ Permanent Delegate</li>
            <li>✓ Default Account State (Frozen)</li>
            <li>✓ Interest Bearing</li>
          </ul>
        </div>

        <div className="card">
          <h3 className="text-lg font-semibold text-white mb-2">Network</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Cluster</span>
              <span className="text-green-400">Devnet</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Status</span>
              <span className="text-green-400">Deployed</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
