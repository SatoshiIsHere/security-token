import { Keypair } from "@solana/web3.js";

// Pre-generated demo wallet for testing
// This wallet can be pre-funded on devnet to avoid faucet rate limits
// To fund: solana airdrop 5 <PUBLIC_KEY> --url devnet

// New demo wallet - BQ7if18wML5GR76bvY4pPMapE849Lqw17ZAUxFuwsUUf
const DEMO_WALLET_SECRET = [
  28, 43, 103, 118, 112, 47, 50, 105, 217, 183, 194, 32, 88, 148, 254, 85,
  187, 180, 143, 48, 131, 85, 24, 156, 161, 15, 206, 186, 86, 175, 191, 28,
  154, 128, 210, 251, 255, 39, 64, 117, 247, 6, 190, 105, 208, 44, 137, 127,
  129, 119, 210, 27, 84, 120, 195, 114, 67, 234, 235, 69, 240, 12, 88, 192,
];

export const DEMO_KEYPAIR = Keypair.fromSecretKey(Uint8Array.from(DEMO_WALLET_SECRET));
export const DEMO_PUBLIC_KEY = DEMO_KEYPAIR.publicKey;

// Log the public key for reference (can be used to pre-fund)
if (typeof window !== "undefined") {
  console.log("Demo Wallet Public Key:", DEMO_PUBLIC_KEY.toBase58());
}
