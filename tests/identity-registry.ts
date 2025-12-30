import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { IdentityRegistry } from "../target/types/identity_registry";
import { expect } from "chai";
import { Keypair, PublicKey, SystemProgram, LAMPORTS_PER_SOL } from "@solana/web3.js";

describe("identity-registry", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.IdentityRegistry as Program<IdentityRegistry>;

  const authority = provider.wallet;
  const tokenMint = Keypair.generate();
  const investor = Keypair.generate();
  const trustedIssuer = Keypair.generate();

  let registryPda: PublicKey;
  let registryBump: number;
  let identityPda: PublicKey;
  let trustedIssuerPda: PublicKey;
  let claimPda: PublicKey;

  const KYC_CLAIM_TOPIC = 1;
  const ACCREDITED_INVESTOR_TOPIC = 2;

  before(async () => {
    // Airdrop to trusted issuer for transaction fees
    await provider.connection.requestAirdrop(trustedIssuer.publicKey, 2 * LAMPORTS_PER_SOL);
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Derive PDAs
    [registryPda, registryBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("identity_registry"), tokenMint.publicKey.toBuffer()],
      program.programId
    );

    [identityPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("identity"), registryPda.toBuffer(), investor.publicKey.toBuffer()],
      program.programId
    );

    [trustedIssuerPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("trusted_issuer"), registryPda.toBuffer(), trustedIssuer.publicKey.toBuffer()],
      program.programId
    );

    const topicBytes = Buffer.alloc(4);
    topicBytes.writeUInt32LE(KYC_CLAIM_TOPIC);
    [claimPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim"), identityPda.toBuffer(), topicBytes],
      program.programId
    );
  });

  // === Initialize Registry Tests ===
  describe("initialize_registry", () => {
    it("should initialize identity registry", async () => {
      const requiredClaimTopics = [KYC_CLAIM_TOPIC, ACCREDITED_INVESTOR_TOPIC];

      await program.methods
        .initializeRegistry(requiredClaimTopics)
        .accounts({
          authority: authority.publicKey,
          tokenMint: tokenMint.publicKey,
          registry: registryPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const registry = await program.account.identityRegistry.fetch(registryPda);
      expect(registry.authority.toString()).to.equal(authority.publicKey.toString());
      expect(registry.tokenMint.toString()).to.equal(tokenMint.publicKey.toString());
      expect(registry.requiredClaimTopics).to.deep.equal(requiredClaimTopics);
      expect(registry.identityCount.toNumber()).to.equal(0);
    });
  });

  // === Trusted Issuer Tests ===
  describe("trusted_issuer", () => {
    it("should add trusted issuer", async () => {
      const claimTopics = [KYC_CLAIM_TOPIC, ACCREDITED_INVESTOR_TOPIC];

      await program.methods
        .addTrustedIssuer(trustedIssuer.publicKey, claimTopics)
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          trustedIssuer: trustedIssuerPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const issuer = await program.account.trustedIssuer.fetch(trustedIssuerPda);
      expect(issuer.issuer.toString()).to.equal(trustedIssuer.publicKey.toString());
      expect(issuer.claimTopics).to.deep.equal(claimTopics);
    });

    it("should fail to add trusted issuer with non-authority", async () => {
      const fakeAuthority = Keypair.generate();
      const newIssuer = Keypair.generate();

      const [newIssuerPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("trusted_issuer"), registryPda.toBuffer(), newIssuer.publicKey.toBuffer()],
        program.programId
      );

      try {
        await program.methods
          .addTrustedIssuer(newIssuer.publicKey, [KYC_CLAIM_TOPIC])
          .accounts({
            authority: fakeAuthority.publicKey,
            registry: registryPda,
            trustedIssuer: newIssuerPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([fakeAuthority])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should remove trusted issuer", async () => {
      const tempIssuer = Keypair.generate();
      const [tempIssuerPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("trusted_issuer"), registryPda.toBuffer(), tempIssuer.publicKey.toBuffer()],
        program.programId
      );

      await program.methods
        .addTrustedIssuer(tempIssuer.publicKey, [KYC_CLAIM_TOPIC])
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          trustedIssuer: tempIssuerPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await program.methods
        .removeTrustedIssuer()
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          trustedIssuer: tempIssuerPda,
        })
        .rpc();

      try {
        await program.account.trustedIssuer.fetch(tempIssuerPda);
        expect.fail("Trusted issuer should be closed");
      } catch (err) {
        expect(err.message).to.include("Account does not exist");
      }
    });
  });

  // === Identity Registration Tests ===
  describe("register_identity", () => {
    it("should register investor identity", async () => {
      await program.methods
        .registerIdentity({ accredited: {} })
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          wallet: investor.publicKey,
          identity: identityPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const identity = await program.account.identity.fetch(identityPda);
      expect(identity.wallet.toString()).to.equal(investor.publicKey.toString());

      const registry = await program.account.identityRegistry.fetch(registryPda);
      expect(registry.identityCount.toNumber()).to.equal(1);
    });

    it("should fail to register duplicate identity", async () => {
      const [duplicateIdentityPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), registryPda.toBuffer(), investor.publicKey.toBuffer()],
        program.programId
      );

      try {
        await program.methods
          .registerIdentity({ accredited: {} })
          .accounts({
            authority: authority.publicKey,
            registry: registryPda,
            wallet: investor.publicKey,
            identity: duplicateIdentityPda,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });
  });

  // === Claim Tests ===
  describe("claims", () => {
    it("should add KYC claim from trusted issuer", async () => {
      const dataHash = Buffer.alloc(32).fill(1);
      const uri = "https://kyc.example.com/claims/12345";
      const validUntil = new anchor.BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60); // 1 year

      await program.methods
        .addClaim(KYC_CLAIM_TOPIC, Array.from(dataHash), uri, validUntil)
        .accounts({
          issuerSigner: trustedIssuer.publicKey,
          registry: registryPda,
          trustedIssuer: trustedIssuerPda,
          identity: identityPda,
          claim: claimPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([trustedIssuer])
        .rpc();

      const claim = await program.account.claim.fetch(claimPda);
      expect(claim.topic).to.equal(KYC_CLAIM_TOPIC);
      expect(claim.issuer.toString()).to.equal(trustedIssuer.publicKey.toString());
      expect(claim.uri).to.equal(uri);
      expect(claim.revoked).to.be.false;
    });

    it("should fail to add claim from untrusted issuer", async () => {
      const untrustedIssuer = Keypair.generate();
      const dataHash = Buffer.alloc(32).fill(2);
      const validUntil = new anchor.BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60);

      const topicBytes = Buffer.alloc(4);
      topicBytes.writeUInt32LE(ACCREDITED_INVESTOR_TOPIC);
      const [newClaimPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("claim"), identityPda.toBuffer(), topicBytes],
        program.programId
      );

      const [untrustedIssuerPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("trusted_issuer"), registryPda.toBuffer(), untrustedIssuer.publicKey.toBuffer()],
        program.programId
      );

      try {
        await program.methods
          .addClaim(ACCREDITED_INVESTOR_TOPIC, Array.from(dataHash), "https://fake.com", validUntil)
          .accounts({
            issuerSigner: untrustedIssuer.publicKey,
            registry: registryPda,
            trustedIssuer: untrustedIssuerPda,
            identity: identityPda,
            claim: newClaimPda,
            systemProgram: SystemProgram.programId,
          })
          .signers([untrustedIssuer])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        // Untrusted issuer PDA doesn't exist
        expect(err).to.exist;
      }
    });

    it("should revoke claim", async () => {
      await program.methods
        .revokeClaim()
        .accounts({
          issuerSigner: trustedIssuer.publicKey,
          identity: identityPda,
          claim: claimPda,
        })
        .signers([trustedIssuer])
        .rpc();

      const claim = await program.account.claim.fetch(claimPda);
      expect(claim.revoked).to.be.true;

      const identity = await program.account.identity.fetch(identityPda);
      expect(identity.isVerified).to.be.false;
    });
  });

  // === Registry Management Tests ===
  describe("registry_management", () => {
    it("should add new claim topic", async () => {
      const AML_TOPIC = 3;

      await program.methods
        .addClaimTopic(AML_TOPIC)
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
        })
        .rpc();

      const registry = await program.account.identityRegistry.fetch(registryPda);
      expect(registry.requiredClaimTopics).to.include(AML_TOPIC);
    });

    it("should remove claim topic", async () => {
      await program.methods
        .removeClaimTopic(ACCREDITED_INVESTOR_TOPIC)
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
        })
        .rpc();

      const registry = await program.account.identityRegistry.fetch(registryPda);
      expect(registry.requiredClaimTopics).to.not.include(ACCREDITED_INVESTOR_TOPIC);
    });

    it("should update investor type", async () => {
      // First verify current investor type is accredited
      let identity = await program.account.identity.fetch(identityPda);
      expect(identity.investorType).to.deep.equal({ accredited: {} });

      // Update to nonAccredited investor type
      await program.methods
        .updateInvestorType({ nonAccredited: {} })
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          identity: identityPda,
        })
        .rpc();

      identity = await program.account.identity.fetch(identityPda);
      expect(identity.investorType).to.deep.equal({ nonAccredited: {} });

      // Update to qualifiedPurchaser
      await program.methods
        .updateInvestorType({ qualifiedPurchaser: {} })
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          identity: identityPda,
        })
        .rpc();

      identity = await program.account.identity.fetch(identityPda);
      expect(identity.investorType).to.deep.equal({ qualifiedPurchaser: {} });
    });
  });

  // === Remove Identity Test ===
  describe("remove_identity", () => {
    it("should remove identity", async () => {
      const tempInvestor = Keypair.generate();
      const [tempIdentityPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), registryPda.toBuffer(), tempInvestor.publicKey.toBuffer()],
        program.programId
      );

      await program.methods
        .registerIdentity({ accredited: {} })
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          wallet: tempInvestor.publicKey,
          identity: tempIdentityPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const registryBefore = await program.account.identityRegistry.fetch(registryPda);
      const countBefore = registryBefore.identityCount.toNumber();

      await program.methods
        .removeIdentity()
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          identity: tempIdentityPda,
        })
        .rpc();

      const registryAfter = await program.account.identityRegistry.fetch(registryPda);
      expect(registryAfter.identityCount.toNumber()).to.equal(countBefore - 1);

      try {
        await program.account.identity.fetch(tempIdentityPda);
        expect.fail("Identity account should be closed");
      } catch (err) {
        expect(err.message).to.include("Account does not exist");
      }
    });
  });

  // === Boundary Condition Tests ===
  describe("boundary_conditions", () => {
    it("should handle maximum claim topics (20)", async () => {
      const maxTopicsMint = Keypair.generate();
      const [maxTopicsRegistry] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity_registry"), maxTopicsMint.publicKey.toBuffer()],
        program.programId
      );

      const maxTopics = Array.from({ length: 20 }, (_, i) => i + 1);

      await program.methods
        .initializeRegistry(maxTopics)
        .accounts({
          authority: authority.publicKey,
          tokenMint: maxTopicsMint.publicKey,
          registry: maxTopicsRegistry,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const registry = await program.account.identityRegistry.fetch(maxTopicsRegistry);
      expect(registry.requiredClaimTopics.length).to.equal(20);
    });

    it("should reject adding claim topic when at max", async () => {
      const maxTopicsMint = Keypair.generate();
      const [maxTopicsRegistry] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity_registry"), maxTopicsMint.publicKey.toBuffer()],
        program.programId
      );

      const maxTopics = Array.from({ length: 20 }, (_, i) => i + 1);

      await program.methods
        .initializeRegistry(maxTopics)
        .accounts({
          authority: authority.publicKey,
          tokenMint: maxTopicsMint.publicKey,
          registry: maxTopicsRegistry,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      try {
        await program.methods
          .addClaimTopic(21)
          .accounts({
            authority: authority.publicKey,
            registry: maxTopicsRegistry,
          })
          .rpc();
        expect.fail("Should have thrown MaxClaimTopicsReached error");
      } catch (err) {
        expect(err.message).to.include("MaxClaimTopicsReached");
      }
    });
  });

  // === Edge Case Tests ===
  describe("edge_cases", () => {
    it("should reject adding duplicate claim topic", async () => {
      try {
        await program.methods
          .addClaimTopic(KYC_CLAIM_TOPIC)
          .accounts({
            authority: authority.publicKey,
            registry: registryPda,
          })
          .rpc();
        expect.fail("Should have thrown ClaimTopicAlreadyRequired error");
      } catch (err) {
        expect(err.message).to.include("ClaimTopicAlreadyRequired");
      }
    });

    it("should reject removing non-existent claim topic", async () => {
      const NON_EXISTENT_TOPIC = 999;

      try {
        await program.methods
          .removeClaimTopic(NON_EXISTENT_TOPIC)
          .accounts({
            authority: authority.publicKey,
            registry: registryPda,
          })
          .rpc();
        expect.fail("Should have thrown ClaimTopicNotRequired error");
      } catch (err) {
        expect(err.message).to.include("ClaimTopicNotRequired");
      }
    });

    it("should handle claim with zero valid_until (no expiration)", async () => {
      const noExpiryClaim = Keypair.generate();
      const [noExpiryIdentity] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), registryPda.toBuffer(), noExpiryClaim.publicKey.toBuffer()],
        program.programId
      );

      await program.methods
        .registerIdentity({ accredited: {} })
        .accounts({
          authority: authority.publicKey,
          registry: registryPda,
          wallet: noExpiryClaim.publicKey,
          identity: noExpiryIdentity,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const topicBytes = Buffer.alloc(4);
      topicBytes.writeUInt32LE(KYC_CLAIM_TOPIC);
      const [noExpiryClaimPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("claim"), noExpiryIdentity.toBuffer(), topicBytes],
        program.programId
      );

      const dataHash = Buffer.alloc(32).fill(99);
      const validUntil = new anchor.BN(0); // No expiration

      await program.methods
        .addClaim(KYC_CLAIM_TOPIC, Array.from(dataHash), "https://noexpiry.example.com", validUntil)
        .accounts({
          issuerSigner: trustedIssuer.publicKey,
          registry: registryPda,
          trustedIssuer: trustedIssuerPda,
          identity: noExpiryIdentity,
          claim: noExpiryClaimPda,
          systemProgram: SystemProgram.programId,
        })
        .signers([trustedIssuer])
        .rpc();

      const claim = await program.account.claim.fetch(noExpiryClaimPda);
      expect(claim.validUntil.toNumber()).to.equal(0);
    });
  });
});
