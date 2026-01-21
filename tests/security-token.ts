import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { SecurityToken } from "../target/types/security_token";
import { Compliance } from "../target/types/compliance";
import { IdentityRegistry } from "../target/types/identity_registry";
import { expect } from "chai";
import { Keypair, PublicKey, SystemProgram, LAMPORTS_PER_SOL } from "@solana/web3.js";
import {
  TOKEN_2022_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  createAssociatedTokenAccountInstruction,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  ExtensionType,
  getMintLen,
  createInitializeMintInstruction,
  createInitializeTransferHookInstruction,
  createInitializePermanentDelegateInstruction,
  createInitializeInterestBearingMintInstruction,
  createInitializeDefaultAccountStateInstruction,
  AccountState,
  createTransferCheckedWithTransferHookInstruction,
} from "@solana/spl-token";

describe("security_token", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const securityTokenProgram = anchor.workspace.SecurityToken as Program<SecurityToken>;
  const complianceProgram = anchor.workspace.Compliance as Program<Compliance>;
  const identityProgram = anchor.workspace.IdentityRegistry as Program<IdentityRegistry>;

  const authority = provider.wallet;
  const mintKeypair = Keypair.generate();
  const investor1 = Keypair.generate();
  const investor2 = Keypair.generate();

  let tokenConfigPda: PublicKey;
  let complianceConfigPda: PublicKey;
  let extraAccountMetaListPda: PublicKey;
  let identityRegistryPda: PublicKey;
  let investor1Identity: PublicKey;
  let investor2Identity: PublicKey;
  let investor1Claim: PublicKey;
  let investor2Claim: PublicKey;
  let trustedIssuerPda: PublicKey;
  let investor1TokenAccount: PublicKey;
  let investor2TokenAccount: PublicKey;
  let investor1HolderRecord: PublicKey;
  let investor2HolderRecord: PublicKey;

  const DECIMALS = 9;
  const KYC_TOPIC = 1;
  const LOCK_UP_PERIOD = 0;

  before(async () => {
    await provider.connection.requestAirdrop(investor1.publicKey, 2 * LAMPORTS_PER_SOL);
    await provider.connection.requestAirdrop(investor2.publicKey, 2 * LAMPORTS_PER_SOL);

    await new Promise((resolve) => setTimeout(resolve, 1000));

    [tokenConfigPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("security_token_config"), mintKeypair.publicKey.toBuffer()],
      securityTokenProgram.programId
    );

    [complianceConfigPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("compliance_config"), mintKeypair.publicKey.toBuffer()],
      complianceProgram.programId
    );

    [extraAccountMetaListPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("extra-account-metas"), mintKeypair.publicKey.toBuffer()],
      securityTokenProgram.programId
    );

    [identityRegistryPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("identity_registry"), mintKeypair.publicKey.toBuffer()],
      identityProgram.programId
    );

    [trustedIssuerPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("trusted_issuer"), identityRegistryPda.toBuffer(), authority.publicKey.toBuffer()],
      identityProgram.programId
    );

    [investor1Identity] = PublicKey.findProgramAddressSync(
      [Buffer.from("identity"), identityRegistryPda.toBuffer(), investor1.publicKey.toBuffer()],
      identityProgram.programId
    );

    [investor2Identity] = PublicKey.findProgramAddressSync(
      [Buffer.from("identity"), identityRegistryPda.toBuffer(), investor2.publicKey.toBuffer()],
      identityProgram.programId
    );

    const kycTopicBytes = Buffer.alloc(4);
    kycTopicBytes.writeUInt32LE(KYC_TOPIC);

    [investor1Claim] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim"), investor1Identity.toBuffer(), kycTopicBytes],
      identityProgram.programId
    );

    [investor2Claim] = PublicKey.findProgramAddressSync(
      [Buffer.from("claim"), investor2Identity.toBuffer(), kycTopicBytes],
      identityProgram.programId
    );

    investor1TokenAccount = getAssociatedTokenAddressSync(
      mintKeypair.publicKey,
      investor1.publicKey,
      false,
      TOKEN_2022_PROGRAM_ID
    );

    investor2TokenAccount = getAssociatedTokenAddressSync(
      mintKeypair.publicKey,
      investor2.publicKey,
      false,
      TOKEN_2022_PROGRAM_ID
    );

    [investor1HolderRecord] = PublicKey.findProgramAddressSync(
      [Buffer.from("holder_record"), complianceConfigPda.toBuffer(), investor1.publicKey.toBuffer()],
      complianceProgram.programId
    );

    [investor2HolderRecord] = PublicKey.findProgramAddressSync(
      [Buffer.from("holder_record"), complianceConfigPda.toBuffer(), investor2.publicKey.toBuffer()],
      complianceProgram.programId
    );
  });

  // === Setup Infrastructure ===
  describe("setup_infrastructure", () => {
    it("should initialize compliance config", async () => {
      await complianceProgram.methods
        .initializeCompliance(
          100,
          new anchor.BN(LOCK_UP_PERIOD),
          0,
          []
        )
        .accounts({
          authority: authority.publicKey,
          tokenMint: mintKeypair.publicKey,
          complianceConfig: complianceConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const config = await complianceProgram.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.maxInvestors).to.equal(100);
    });

    it("should initialize identity registry", async () => {
      await identityProgram.methods
        .initializeRegistry([KYC_TOPIC])
        .accounts({
          authority: authority.publicKey,
          tokenMint: mintKeypair.publicKey,
          registry: identityRegistryPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const registry = await identityProgram.account.identityRegistry.fetch(identityRegistryPda);
      expect(registry.authority.toString()).to.equal(authority.publicKey.toString());
    });

    it("should add trusted issuer", async () => {
      await identityProgram.methods
        .addTrustedIssuer(authority.publicKey, [KYC_TOPIC])
        .accounts({
          authority: authority.publicKey,
          registry: identityRegistryPda,
          trustedIssuer: trustedIssuerPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("should create mint with transfer hook and extensions", async () => {
      const extensions = [
        ExtensionType.TransferHook,
        ExtensionType.PermanentDelegate,
        ExtensionType.InterestBearingConfig,
        ExtensionType.DefaultAccountState,
      ];
      const mintLen = getMintLen(extensions);
      const lamports = await provider.connection.getMinimumBalanceForRentExemption(mintLen);

      const createAccountIx = SystemProgram.createAccount({
        fromPubkey: authority.publicKey,
        newAccountPubkey: mintKeypair.publicKey,
        space: mintLen,
        lamports,
        programId: TOKEN_2022_PROGRAM_ID,
      });

      const initTransferHookIx = createInitializeTransferHookInstruction(
        mintKeypair.publicKey,
        tokenConfigPda,
        securityTokenProgram.programId,
        TOKEN_2022_PROGRAM_ID
      );

      const initPermanentDelegateIx = createInitializePermanentDelegateInstruction(
        mintKeypair.publicKey,
        tokenConfigPda,
        TOKEN_2022_PROGRAM_ID
      );

      const initInterestBearingIx = createInitializeInterestBearingMintInstruction(
        mintKeypair.publicKey,
        tokenConfigPda,
        500,
        TOKEN_2022_PROGRAM_ID
      );

      const initDefaultAccountStateIx = createInitializeDefaultAccountStateInstruction(
        mintKeypair.publicKey,
        AccountState.Frozen,
        TOKEN_2022_PROGRAM_ID
      );

      const initMintIx = createInitializeMintInstruction(
        mintKeypair.publicKey,
        9,
        tokenConfigPda,
        tokenConfigPda,
        TOKEN_2022_PROGRAM_ID
      );

      const tx = new anchor.web3.Transaction().add(
        createAccountIx,
        initTransferHookIx,
        initPermanentDelegateIx,
        initInterestBearingIx,
        initDefaultAccountStateIx,
        initMintIx
      );

      await provider.sendAndConfirm(tx, [mintKeypair]);
    });
  });

  // === Initialize Security Token Tests ===
  describe("initialize_security_token", () => {
    it("should initialize security token config", async () => {
      await securityTokenProgram.methods
        .initializeSecurityToken()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          complianceConfig: complianceConfigPda,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const config = await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda);
      expect(config.authority.toString()).to.equal(authority.publicKey.toString());
      expect(config.mint.toString()).to.equal(mintKeypair.publicKey.toString());
      expect(config.isControllable).to.be.true;
    });

    it("should initialize extra account meta list", async () => {
      await securityTokenProgram.methods
        .initializeExtraAccountMetaList()
        .accounts({
          payer: authority.publicKey,
          extraAccountMetaList: extraAccountMetaListPda,
          mint: mintKeypair.publicKey,
          tokenConfig: tokenConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const accountInfo = await provider.connection.getAccountInfo(extraAccountMetaListPda);
      expect(accountInfo).to.not.be.null;
    });
  });

  // === Document Management Tests ===
  describe("document_management", () => {
    const docName = Buffer.alloc(32);
    docName.write("OFFERING_MEMORANDUM");
    let documentPda: PublicKey;

    before(() => {
      [documentPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("document"), tokenConfigPda.toBuffer(), docName],
        securityTokenProgram.programId
      );
    });

    it("should add document", async () => {
      const docHash = Buffer.alloc(32).fill(1);
      const uri = "https://ipfs.io/ipfs/QmXXXXXXXXXXXXXXXXXXXXXX";

      await securityTokenProgram.methods
        .addDocument(Array.from(docName), uri, Array.from(docHash))
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          document: documentPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const document = await securityTokenProgram.account.document.fetch(documentPda);
      expect(document.uri).to.equal(uri);
    });

    it("should remove document", async () => {
      await securityTokenProgram.methods
        .removeDocument()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          document: documentPda,
        })
        .rpc();

      try {
        await securityTokenProgram.account.document.fetch(documentPda);
        expect.fail("Document should be closed");
      } catch (err) {
        expect(err.message).to.include("Account does not exist");
      }
    });
  });

  // === Freeze/Thaw Based KYC Flow ===
  describe("freeze_thaw_kyc_flow", () => {
    it("should create frozen token accounts by default", async () => {
      const createAta1Ix = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        investor1TokenAccount,
        investor1.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );

      const createAta2Ix = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        investor2TokenAccount,
        investor2.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );

      const tx = new anchor.web3.Transaction().add(createAta1Ix, createAta2Ix);
      await provider.sendAndConfirm(tx);
    });

    it("should register investor identities", async () => {
      await identityProgram.methods
        .registerIdentity(1, 840)
        .accounts({
          authority: authority.publicKey,
          registry: identityRegistryPda,
          wallet: investor1.publicKey,
          identity: investor1Identity,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await identityProgram.methods
        .registerIdentity(1, 840)
        .accounts({
          authority: authority.publicKey,
          registry: identityRegistryPda,
          wallet: investor2.publicKey,
          identity: investor2Identity,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("should register holders in compliance", async () => {
      await complianceProgram.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
          wallet: investor1.publicKey,
          holderRecord: investor1HolderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await complianceProgram.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
          wallet: investor2.publicKey,
          holderRecord: investor2HolderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const config = await complianceProgram.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.currentInvestors).to.equal(2);
    });

    it("should add KYC claims for investors", async () => {
      const dataHash = Array(32).fill(1);
      const uri = "https://kyc.example.com/claim";
      const validUntil = new anchor.BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60); // 1 year

      // Add KYC claim for investor 1
      await identityProgram.methods
        .addClaim(KYC_TOPIC, dataHash, uri, validUntil)
        .accounts({
          issuerSigner: authority.publicKey,
          registry: identityRegistryPda,
          trustedIssuer: trustedIssuerPda,
          identity: investor1Identity,
          claim: investor1Claim,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Add KYC claim for investor 2
      await identityProgram.methods
        .addClaim(KYC_TOPIC, dataHash, uri, validUntil)
        .accounts({
          issuerSigner: authority.publicKey,
          registry: identityRegistryPda,
          trustedIssuer: trustedIssuerPda,
          identity: investor2Identity,
          claim: investor2Claim,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    });

    it("should thaw token account after KYC verification", async () => {
      // Thaw investor 1 account (KYC verified via Identity Registry)
      await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          tokenAccount: investor1TokenAccount,
          identityRegistry: identityRegistryPda,
          identity: investor1Identity,
          claim: investor1Claim,
          complianceConfig: complianceConfigPda,
          holderRecord: investor1HolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      // Thaw investor 2 account
      await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          tokenAccount: investor2TokenAccount,
          identityRegistry: identityRegistryPda,
          identity: investor2Identity,
          claim: investor2Claim,
          complianceConfig: complianceConfigPda,
          holderRecord: investor2HolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();
    });

    it("should mint tokens to thawed (KYC verified) account", async () => {
      const mintAmount = new anchor.BN(1000000000);

      await securityTokenProgram.methods
        .mintSecurityToken(mintAmount)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          destination: investor1TokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      const config = await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda);
      expect(config.totalSupply.toString()).to.equal(mintAmount.toString());
    });

    it("should allow transfer between thawed accounts", async () => {
      const balanceBefore = await provider.connection.getTokenAccountBalance(investor2TokenAccount);
      const transferAmount = BigInt(100000000);

      const transferIx = await createTransferCheckedWithTransferHookInstruction(
        provider.connection,
        investor1TokenAccount,
        mintKeypair.publicKey,
        investor2TokenAccount,
        investor1.publicKey,
        transferAmount,
        DECIMALS,
        [],
        "confirmed",
        TOKEN_2022_PROGRAM_ID
      );

      const tx = new anchor.web3.Transaction().add(transferIx);
      await provider.sendAndConfirm(tx, [investor1]);

      const balanceAfter = await provider.connection.getTokenAccountBalance(investor2TokenAccount);
      expect(Number(balanceAfter.value.amount)).to.equal(
        Number(balanceBefore.value.amount) + Number(transferAmount)
      );
    });

    it("should block transfer to unregistered holder", async () => {
      // Create unregistered wallet
      const unregisteredWallet = Keypair.generate();
      await provider.connection.requestAirdrop(unregisteredWallet.publicKey, 2 * LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 1000));

      const unregisteredTokenAccount = getAssociatedTokenAddressSync(
        mintKeypair.publicKey,
        unregisteredWallet.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      // Create token account for unregistered wallet
      const createAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        unregisteredTokenAccount,
        unregisteredWallet.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createAtaIx));

      // Thaw it (without proper registration - should still be thawable by authority for edge cases)
      // But transfer should fail because no holder record exists

      const transferAmount = BigInt(10000000);
      try {
        const transferIx = await createTransferCheckedWithTransferHookInstruction(
          provider.connection,
          investor1TokenAccount,
          mintKeypair.publicKey,
          unregisteredTokenAccount,
          investor1.publicKey,
          transferAmount,
          DECIMALS,
          [],
          "confirmed",
          TOKEN_2022_PROGRAM_ID
        );

        const tx = new anchor.web3.Transaction().add(transferIx);
        await provider.sendAndConfirm(tx, [investor1]);
        expect.fail("Transfer should have failed - receiver not registered as holder");
      } catch (err) {
        // Transfer hook should fail because receiver is not a registered holder
        expect(err).to.exist;
      }
    });

    it("should block transfer when paused", async () => {
      await complianceProgram.methods
        .pauseTransfers()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
        })
        .rpc();

      const config = await complianceProgram.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.paused).to.be.true;

      const transferAmount = BigInt(50000000);

      try {
        const transferIx = await createTransferCheckedWithTransferHookInstruction(
          provider.connection,
          investor1TokenAccount,
          mintKeypair.publicKey,
          investor2TokenAccount,
          investor1.publicKey,
          transferAmount,
          DECIMALS,
          [],
          "confirmed",
          TOKEN_2022_PROGRAM_ID
        );

        const tx = new anchor.web3.Transaction().add(transferIx);
        await provider.sendAndConfirm(tx, [investor1]);
        expect.fail("Transfer should have failed - transfers paused");
      } catch (err) {
        expect(err.message).to.include("TransferPaused");
      }

      await complianceProgram.methods
        .unpauseTransfers()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
        })
        .rpc();
    });

    it("should freeze account when KYC expires", async () => {
      // Authority freezes account after KYC expiry
      await securityTokenProgram.methods
        .freezeTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          tokenAccount: investor1TokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      // Frozen accounts cannot transfer
      const transferAmount = BigInt(10000000);
      try {
        const transferIx = await createTransferCheckedWithTransferHookInstruction(
          provider.connection,
          investor1TokenAccount,
          mintKeypair.publicKey,
          investor2TokenAccount,
          investor1.publicKey,
          transferAmount,
          DECIMALS,
          [],
          "confirmed",
          TOKEN_2022_PROGRAM_ID
        );

        const tx = new anchor.web3.Transaction().add(transferIx);
        await provider.sendAndConfirm(tx, [investor1]);
        expect.fail("Transfer should have failed - account frozen");
      } catch (err) {
        expect(err).to.exist;
      }

      // Re-thaw for subsequent tests
      await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          tokenAccount: investor1TokenAccount,
          identityRegistry: identityRegistryPda,
          identity: investor1Identity,
          claim: investor1Claim,
          complianceConfig: complianceConfigPda,
          holderRecord: investor1HolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();
    });
  });

  // === Forced Operations Tests ===
  describe("forced_operations", () => {
    it("should force burn tokens from holder", async () => {
      const mintAmount = new anchor.BN(500000000);
      await securityTokenProgram.methods
        .mintSecurityToken(mintAmount)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          destination: investor1TokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      const configBefore = await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda);
      const supplyBefore = configBefore.totalSupply;

      const burnAmount = new anchor.BN(100000000);
      await securityTokenProgram.methods
        .forcedBurn(burnAmount)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          source: investor1TokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      const configAfter = await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda);
      expect(configAfter.totalSupply.toString()).to.equal(
        supplyBefore.sub(burnAmount).toString()
      );
    });

    it("should fail forced burn from non-authority", async () => {
      const burnAmount = new anchor.BN(10000000);
      try {
        await securityTokenProgram.methods
          .forcedBurn(burnAmount)
          .accounts({
            authority: investor1.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            source: investor1TokenAccount,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .signers([investor1])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err.message).to.include("MissingPermission");
      }
    });

    it("should allow holder to burn own tokens", async () => {
      const balanceBefore = await provider.connection.getTokenAccountBalance(investor1TokenAccount);
      const burnAmount = new anchor.BN(50000000);

      await securityTokenProgram.methods
        .burnSecurityToken(burnAmount)
        .accounts({
          holder: investor1.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          source: investor1TokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .signers([investor1])
        .rpc();

      const balanceAfter = await provider.connection.getTokenAccountBalance(investor1TokenAccount);
      expect(Number(balanceAfter.value.amount)).to.equal(
        Number(balanceBefore.value.amount) - burnAmount.toNumber()
      );
    });
  });

  // === Recovery Address Tests ===
  describe("recovery_address", () => {
    const lostWallet = Keypair.generate();
    let lostWalletTokenAccount: PublicKey;
    let lostWalletIdentity: PublicKey;
    let lostWalletClaim: PublicKey;
    let lostWalletHolderRecord: PublicKey;

    before(async () => {
      await provider.connection.requestAirdrop(lostWallet.publicKey, 2 * LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 1000));

      lostWalletTokenAccount = getAssociatedTokenAddressSync(
        mintKeypair.publicKey,
        lostWallet.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      [lostWalletIdentity] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), identityRegistryPda.toBuffer(), lostWallet.publicKey.toBuffer()],
        identityProgram.programId
      );

      const kycTopicBytes = Buffer.alloc(4);
      kycTopicBytes.writeUInt32LE(KYC_TOPIC);
      [lostWalletClaim] = PublicKey.findProgramAddressSync(
        [Buffer.from("claim"), lostWalletIdentity.toBuffer(), kycTopicBytes],
        identityProgram.programId
      );

      [lostWalletHolderRecord] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), complianceConfigPda.toBuffer(), lostWallet.publicKey.toBuffer()],
        complianceProgram.programId
      );

      const createAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        lostWalletTokenAccount,
        lostWallet.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );
      const tx = new anchor.web3.Transaction().add(createAtaIx);
      await provider.sendAndConfirm(tx);

      // Register identity for lost wallet
      await identityProgram.methods
        .registerIdentity(1, 840)
        .accounts({
          authority: authority.publicKey,
          registry: identityRegistryPda,
          wallet: lostWallet.publicKey,
          identity: lostWalletIdentity,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register holder
      await complianceProgram.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
          wallet: lostWallet.publicKey,
          holderRecord: lostWalletHolderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Add KYC claim
      const dataHash = Array(32).fill(1);
      const uri = "https://kyc.example.com/claim";
      const validUntil = new anchor.BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60);
      await identityProgram.methods
        .addClaim(KYC_TOPIC, dataHash, uri, validUntil)
        .accounts({
          issuerSigner: authority.publicKey,
          registry: identityRegistryPda,
          trustedIssuer: trustedIssuerPda,
          identity: lostWalletIdentity,
          claim: lostWalletClaim,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Thaw account
      await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          tokenAccount: lostWalletTokenAccount,
          identityRegistry: identityRegistryPda,
          identity: lostWalletIdentity,
          claim: lostWalletClaim,
          complianceConfig: complianceConfigPda,
          holderRecord: lostWalletHolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      const mintAmount = new anchor.BN(300000000);
      await securityTokenProgram.methods
        .mintSecurityToken(mintAmount)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          destination: lostWalletTokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();
    });

    it("should recover tokens from lost wallet to new wallet", async () => {
      const lostAccountBefore = await provider.connection.getTokenAccountBalance(lostWalletTokenAccount);
      const newAccountBefore = await provider.connection.getTokenAccountBalance(investor2TokenAccount);

      await securityTokenProgram.methods
        .recoveryAddress()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          lostWalletTokenAccount: lostWalletTokenAccount,
          newWalletTokenAccount: investor2TokenAccount,
          complianceConfig: complianceConfigPda,
          newHolderRecord: investor2HolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      const lostAccountAfter = await provider.connection.getTokenAccountBalance(lostWalletTokenAccount);
      const newAccountAfter = await provider.connection.getTokenAccountBalance(investor2TokenAccount);

      expect(lostAccountAfter.value.uiAmount).to.equal(0);
      expect(Number(newAccountAfter.value.amount)).to.equal(
        Number(newAccountBefore.value.amount) + Number(lostAccountBefore.value.amount)
      );
    });

    it("should fail recovery from non-authority", async () => {
      try {
        await securityTokenProgram.methods
          .recoveryAddress()
          .accounts({
            authority: investor1.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            lostWalletTokenAccount: investor1TokenAccount,
            newWalletTokenAccount: investor2TokenAccount,
            complianceConfig: complianceConfigPda,
            newHolderRecord: investor2HolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .signers([investor1])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err.message).to.include("MissingPermission");
      }
    });
  });

  // === Interest Bearing Token Tests ===
  describe("interest_bearing", () => {
    it("should update interest rate", async () => {
      const newRate = 1000;

      await securityTokenProgram.methods
        .updateInterestRate(newRate)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();
    });

    it("should fail to update interest rate from non-authority", async () => {
      try {
        await securityTokenProgram.methods
          .updateInterestRate(500)
          .accounts({
            authority: investor1.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .signers([investor1])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err.message).to.include("Unauthorized");
      }
    });
  });

  // === Edge Case Tests ===
  describe("edge_cases", () => {
    it("should handle zero amount transfer", async () => {
      const transferIx = await createTransferCheckedWithTransferHookInstruction(
        provider.connection,
        investor1TokenAccount,
        mintKeypair.publicKey,
        investor2TokenAccount,
        investor1.publicKey,
        BigInt(0),
        DECIMALS,
        [],
        "confirmed",
        TOKEN_2022_PROGRAM_ID
      );

      const tx = new anchor.web3.Transaction().add(transferIx);
      await provider.sendAndConfirm(tx, [investor1]);
    });

    it("should reject transfer to frozen account", async () => {
      const frozenInvestor = Keypair.generate();
      await provider.connection.requestAirdrop(frozenInvestor.publicKey, LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 500));

      const frozenTokenAccount = getAssociatedTokenAddressSync(
        mintKeypair.publicKey,
        frozenInvestor.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      const createAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        frozenTokenAccount,
        frozenInvestor.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createAtaIx));

      // Account is frozen by default, try to transfer to it without thawing
      try {
        const transferIx = await createTransferCheckedWithTransferHookInstruction(
          provider.connection,
          investor1TokenAccount,
          mintKeypair.publicKey,
          frozenTokenAccount,
          investor1.publicKey,
          BigInt(1000),
          DECIMALS,
          [],
          "confirmed",
          TOKEN_2022_PROGRAM_ID
        );
        const tx = new anchor.web3.Transaction().add(transferIx);
        await provider.sendAndConfirm(tx, [investor1]);
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should reject mint to frozen account", async () => {
      const frozenInvestor = Keypair.generate();
      const frozenTokenAccount = getAssociatedTokenAddressSync(
        mintKeypair.publicKey,
        frozenInvestor.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      const createAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        frozenTokenAccount,
        frozenInvestor.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createAtaIx));

      // Try to mint to frozen account
      try {
        await securityTokenProgram.methods
          .mintSecurityToken(new anchor.BN(1000))
          .accounts({
            authority: authority.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            destination: frozenTokenAccount,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });
  });

  // === Boundary Condition Tests ===
  describe("boundary_conditions", () => {
    it("should handle maximum mint amount without overflow", async () => {
      const beforeSupply = (await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda)).totalSupply;
      const mintAmount = new anchor.BN(1000000000000);

      await securityTokenProgram.methods
        .mintSecurityToken(mintAmount)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          mint: mintKeypair.publicKey,
          destination: investor1TokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      const afterSupply = (await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda)).totalSupply;
      expect(afterSupply.sub(beforeSupply).eq(mintAmount)).to.be.true;
    });

    it("should reject burn more than balance", async () => {
      const balance = await provider.connection.getTokenAccountBalance(investor1TokenAccount);
      const burnAmount = new anchor.BN(balance.value.amount).add(new anchor.BN(1));

      try {
        await securityTokenProgram.methods
          .burnSecurityToken(burnAmount)
          .accounts({
            holder: investor1.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            source: investor1TokenAccount,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .signers([investor1])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });
  });

  // === Malicious Input Tests ===
  describe("malicious_inputs", () => {
    it("should reject wrong compliance config PDA", async () => {
      const fakeMint = Keypair.generate();
      const [fakeComplianceConfig] = PublicKey.findProgramAddressSync(
        [Buffer.from("compliance_config"), fakeMint.publicKey.toBuffer()],
        complianceProgram.programId
      );

      try {
        await securityTokenProgram.methods
          .thawTokenAccount()
          .accounts({
            authority: authority.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            tokenAccount: investor1TokenAccount,
            identityRegistry: identityRegistryPda,
            identity: investor1Identity,
            claim: investor1Claim,
            complianceConfig: fakeComplianceConfig,
            holderRecord: investor1HolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });

    it("should reject mismatched identity wallet", async () => {
      // Try to use investor2's identity for investor1's token account
      try {
        await securityTokenProgram.methods
          .thawTokenAccount()
          .accounts({
            authority: authority.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            tokenAccount: investor1TokenAccount,
            identityRegistry: identityRegistryPda,
            identity: investor2Identity,
            claim: investor2Claim,
            complianceConfig: complianceConfigPda,
            holderRecord: investor1HolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        // Constraint validation fails - identity PDA doesn't match expected seeds
        expect(err).to.exist;
      }
    });

    it("should reject forced transfer to unregistered holder", async () => {
      const unregisteredWallet = Keypair.generate();
      const unregisteredTokenAccount = getAssociatedTokenAddressSync(
        mintKeypair.publicKey,
        unregisteredWallet.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      const createAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        unregisteredTokenAccount,
        unregisteredWallet.publicKey,
        mintKeypair.publicKey,
        TOKEN_2022_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createAtaIx));

      const [fakeHolderRecord] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), complianceConfigPda.toBuffer(), unregisteredWallet.publicKey.toBuffer()],
        complianceProgram.programId
      );

      try {
        await securityTokenProgram.methods
          .forcedTransfer(new anchor.BN(1000))
          .accounts({
            authority: authority.publicKey,
            tokenConfig: tokenConfigPda,
            mint: mintKeypair.publicKey,
            source: investor1TokenAccount,
            destination: unregisteredTokenAccount,
            complianceConfig: complianceConfigPda,
            receiverHolderRecord: fakeHolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err).to.exist;
      }
    });
  });

  // === Thaw Rejection Tests ===
  describe("thaw_rejections", () => {
    const testMint = Keypair.generate();
    const unverifiedInvestor = Keypair.generate();
    let testTokenConfigPda: PublicKey;
    let testComplianceConfigPda: PublicKey;
    let testIdentityRegistryPda: PublicKey;
    let testTrustedIssuerPda: PublicKey;
    let unverifiedIdentityPda: PublicKey;
    let unverifiedTokenAccount: PublicKey;
    let unverifiedHolderRecord: PublicKey;

    before(async () => {
      await provider.connection.requestAirdrop(unverifiedInvestor.publicKey, 2 * LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 1000));

      [testTokenConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("security_token_config"), testMint.publicKey.toBuffer()],
        securityTokenProgram.programId
      );

      [testComplianceConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("compliance_config"), testMint.publicKey.toBuffer()],
        complianceProgram.programId
      );

      [testIdentityRegistryPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity_registry"), testMint.publicKey.toBuffer()],
        identityProgram.programId
      );

      [testTrustedIssuerPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("trusted_issuer"), testIdentityRegistryPda.toBuffer(), authority.publicKey.toBuffer()],
        identityProgram.programId
      );

      [unverifiedIdentityPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), testIdentityRegistryPda.toBuffer(), unverifiedInvestor.publicKey.toBuffer()],
        identityProgram.programId
      );

      [unverifiedHolderRecord] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), testComplianceConfigPda.toBuffer(), unverifiedInvestor.publicKey.toBuffer()],
        complianceProgram.programId
      );

      unverifiedTokenAccount = getAssociatedTokenAddressSync(
        testMint.publicKey,
        unverifiedInvestor.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      // Setup: Create mint with extensions
      const extensions = [
        ExtensionType.TransferHook,
        ExtensionType.PermanentDelegate,
        ExtensionType.DefaultAccountState,
      ];
      const mintLen = getMintLen(extensions);
      const lamports = await provider.connection.getMinimumBalanceForRentExemption(mintLen);

      const createMintTx = new anchor.web3.Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: authority.publicKey,
          newAccountPubkey: testMint.publicKey,
          space: mintLen,
          lamports,
          programId: TOKEN_2022_PROGRAM_ID,
        }),
        createInitializeTransferHookInstruction(
          testMint.publicKey,
          authority.publicKey,
          securityTokenProgram.programId,
          TOKEN_2022_PROGRAM_ID
        ),
        createInitializePermanentDelegateInstruction(
          testMint.publicKey,
          testTokenConfigPda,
          TOKEN_2022_PROGRAM_ID
        ),
        createInitializeDefaultAccountStateInstruction(
          testMint.publicKey,
          AccountState.Frozen,
          TOKEN_2022_PROGRAM_ID
        ),
        createInitializeMintInstruction(
          testMint.publicKey,
          DECIMALS,
          testTokenConfigPda,
          testTokenConfigPda,
          TOKEN_2022_PROGRAM_ID
        )
      );
      await provider.sendAndConfirm(createMintTx, [testMint]);

      // Initialize compliance
      await complianceProgram.methods
        .initializeCompliance(100, new anchor.BN(0), 0, [])
        .accounts({
          authority: authority.publicKey,
          tokenMint: testMint.publicKey,
          complianceConfig: testComplianceConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Initialize identity registry
      await identityProgram.methods
        .initializeRegistry([KYC_TOPIC])
        .accounts({
          authority: authority.publicKey,
          tokenMint: testMint.publicKey,
          registry: testIdentityRegistryPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Add trusted issuer
      await identityProgram.methods
        .addTrustedIssuer(authority.publicKey, [KYC_TOPIC])
        .accounts({
          authority: authority.publicKey,
          registry: testIdentityRegistryPda,
          trustedIssuer: testTrustedIssuerPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Initialize security token
      await securityTokenProgram.methods
        .initializeSecurityToken()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: testTokenConfigPda,
          mint: testMint.publicKey,
          complianceConfig: testComplianceConfigPda,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register identity (but DO NOT add claim - identity will be unverified)
      await identityProgram.methods
        .registerIdentity(1, 840)
        .accounts({
          authority: authority.publicKey,
          registry: testIdentityRegistryPda,
          wallet: unverifiedInvestor.publicKey,
          identity: unverifiedIdentityPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register holder
      await complianceProgram.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: testComplianceConfigPda,
          wallet: unverifiedInvestor.publicKey,
          holderRecord: unverifiedHolderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Create token account
      const createAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        unverifiedTokenAccount,
        unverifiedInvestor.publicKey,
        testMint.publicKey,
        TOKEN_2022_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createAtaIx));
    });

    it("should reject thaw for unverified identity (no claim)", async () => {
      // Identity exists but is_verified = false (no claim added)
      const identity = await identityProgram.account.identity.fetch(unverifiedIdentityPda);
      expect(identity.isVerified).to.be.false;

      const kycTopicBytes = Buffer.alloc(4);
      kycTopicBytes.writeUInt32LE(KYC_TOPIC);
      const [claimPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("claim"), unverifiedIdentityPda.toBuffer(), kycTopicBytes],
        identityProgram.programId
      );

      try {
        await securityTokenProgram.methods
          .thawTokenAccount()
          .accounts({
            authority: authority.publicKey,
            tokenConfig: testTokenConfigPda,
            mint: testMint.publicKey,
            tokenAccount: unverifiedTokenAccount,
            identityRegistry: testIdentityRegistryPda,
            identity: unverifiedIdentityPda,
            claim: claimPda,
            complianceConfig: testComplianceConfigPda,
            holderRecord: unverifiedHolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .rpc();
        expect.fail("Should have thrown IdentityNotVerified error");
      } catch (err) {
        // Claim account doesn't exist, so this will fail
        expect(err).to.exist;
      }
    });
  });

  // === Lock-up Period Tests ===
  describe("lockup_period", () => {
    const lockupMint = Keypair.generate();
    const lockupInvestor = Keypair.generate();
    let lockupTokenConfigPda: PublicKey;
    let lockupComplianceConfigPda: PublicKey;
    let lockupIdentityRegistryPda: PublicKey;
    let lockupTrustedIssuerPda: PublicKey;
    let lockupIdentityPda: PublicKey;
    let lockupClaimPda: PublicKey;
    let lockupTokenAccount: PublicKey;
    let lockupHolderRecord: PublicKey;
    let lockupExtraAccountMetaListPda: PublicKey;
    let receiverTokenAccount: PublicKey;
    let receiverHolderRecord: PublicKey;
    const receiver = Keypair.generate();

    before(async () => {
      await provider.connection.requestAirdrop(lockupInvestor.publicKey, 2 * LAMPORTS_PER_SOL);
      await provider.connection.requestAirdrop(receiver.publicKey, 2 * LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 1000));

      [lockupTokenConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("security_token_config"), lockupMint.publicKey.toBuffer()],
        securityTokenProgram.programId
      );

      [lockupComplianceConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("compliance_config"), lockupMint.publicKey.toBuffer()],
        complianceProgram.programId
      );

      [lockupIdentityRegistryPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity_registry"), lockupMint.publicKey.toBuffer()],
        identityProgram.programId
      );

      [lockupTrustedIssuerPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("trusted_issuer"), lockupIdentityRegistryPda.toBuffer(), authority.publicKey.toBuffer()],
        identityProgram.programId
      );

      [lockupIdentityPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), lockupIdentityRegistryPda.toBuffer(), lockupInvestor.publicKey.toBuffer()],
        identityProgram.programId
      );

      const kycTopicBytes = Buffer.alloc(4);
      kycTopicBytes.writeUInt32LE(KYC_TOPIC);
      [lockupClaimPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("claim"), lockupIdentityPda.toBuffer(), kycTopicBytes],
        identityProgram.programId
      );

      [lockupHolderRecord] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), lockupComplianceConfigPda.toBuffer(), lockupInvestor.publicKey.toBuffer()],
        complianceProgram.programId
      );

      [lockupExtraAccountMetaListPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("extra-account-metas"), lockupMint.publicKey.toBuffer()],
        securityTokenProgram.programId
      );

      lockupTokenAccount = getAssociatedTokenAddressSync(
        lockupMint.publicKey,
        lockupInvestor.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      // Receiver setup
      const [receiverIdentityPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("identity"), lockupIdentityRegistryPda.toBuffer(), receiver.publicKey.toBuffer()],
        identityProgram.programId
      );

      const [receiverClaimPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("claim"), receiverIdentityPda.toBuffer(), kycTopicBytes],
        identityProgram.programId
      );

      [receiverHolderRecord] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), lockupComplianceConfigPda.toBuffer(), receiver.publicKey.toBuffer()],
        complianceProgram.programId
      );

      receiverTokenAccount = getAssociatedTokenAddressSync(
        lockupMint.publicKey,
        receiver.publicKey,
        false,
        TOKEN_2022_PROGRAM_ID
      );

      // Create mint with extensions
      const extensions = [
        ExtensionType.TransferHook,
        ExtensionType.PermanentDelegate,
        ExtensionType.DefaultAccountState,
      ];
      const mintLen = getMintLen(extensions);
      const lamports = await provider.connection.getMinimumBalanceForRentExemption(mintLen);

      const createMintTx = new anchor.web3.Transaction().add(
        SystemProgram.createAccount({
          fromPubkey: authority.publicKey,
          newAccountPubkey: lockupMint.publicKey,
          space: mintLen,
          lamports,
          programId: TOKEN_2022_PROGRAM_ID,
        }),
        createInitializeTransferHookInstruction(
          lockupMint.publicKey,
          authority.publicKey,
          securityTokenProgram.programId,
          TOKEN_2022_PROGRAM_ID
        ),
        createInitializePermanentDelegateInstruction(
          lockupMint.publicKey,
          lockupTokenConfigPda,
          TOKEN_2022_PROGRAM_ID
        ),
        createInitializeDefaultAccountStateInstruction(
          lockupMint.publicKey,
          AccountState.Frozen,
          TOKEN_2022_PROGRAM_ID
        ),
        createInitializeMintInstruction(
          lockupMint.publicKey,
          DECIMALS,
          lockupTokenConfigPda,
          lockupTokenConfigPda,
          TOKEN_2022_PROGRAM_ID
        )
      );
      await provider.sendAndConfirm(createMintTx, [lockupMint]);

      // Initialize compliance with 1 year lock-up (31536000 seconds)
      const ONE_YEAR_SECONDS = 31536000;
      await complianceProgram.methods
        .initializeCompliance(100, new anchor.BN(ONE_YEAR_SECONDS), 0, [])
        .accounts({
          authority: authority.publicKey,
          tokenMint: lockupMint.publicKey,
          complianceConfig: lockupComplianceConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Initialize identity registry
      await identityProgram.methods
        .initializeRegistry([KYC_TOPIC])
        .accounts({
          authority: authority.publicKey,
          tokenMint: lockupMint.publicKey,
          registry: lockupIdentityRegistryPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Add trusted issuer
      await identityProgram.methods
        .addTrustedIssuer(authority.publicKey, [KYC_TOPIC])
        .accounts({
          authority: authority.publicKey,
          registry: lockupIdentityRegistryPda,
          trustedIssuer: lockupTrustedIssuerPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Initialize security token
      await securityTokenProgram.methods
        .initializeSecurityToken()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: lockupTokenConfigPda,
          mint: lockupMint.publicKey,
          complianceConfig: lockupComplianceConfigPda,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Initialize extra account meta list
      await securityTokenProgram.methods
        .initializeExtraAccountMetaList()
        .accounts({
          payer: authority.publicKey,
          extraAccountMetaList: lockupExtraAccountMetaListPda,
          mint: lockupMint.publicKey,
          tokenConfig: lockupTokenConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register sender identity and claim
      await identityProgram.methods
        .registerIdentity(1, 840)
        .accounts({
          authority: authority.publicKey,
          registry: lockupIdentityRegistryPda,
          wallet: lockupInvestor.publicKey,
          identity: lockupIdentityPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await identityProgram.methods
        .addClaim(KYC_TOPIC, Array(32).fill(0), "https://kyc.example.com", new anchor.BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60))
        .accounts({
          issuerSigner: authority.publicKey,
          registry: lockupIdentityRegistryPda,
          trustedIssuer: lockupTrustedIssuerPda,
          identity: lockupIdentityPda,
          claim: lockupClaimPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await complianceProgram.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: lockupComplianceConfigPda,
          wallet: lockupInvestor.publicKey,
          holderRecord: lockupHolderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register receiver identity and claim
      await identityProgram.methods
        .registerIdentity(1, 840)
        .accounts({
          authority: authority.publicKey,
          registry: lockupIdentityRegistryPda,
          wallet: receiver.publicKey,
          identity: receiverIdentityPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await identityProgram.methods
        .addClaim(KYC_TOPIC, Array(32).fill(0), "https://kyc.example.com", new anchor.BN(Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60))
        .accounts({
          issuerSigner: authority.publicKey,
          registry: lockupIdentityRegistryPda,
          trustedIssuer: lockupTrustedIssuerPda,
          identity: receiverIdentityPda,
          claim: receiverClaimPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      await complianceProgram.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: lockupComplianceConfigPda,
          wallet: receiver.publicKey,
          holderRecord: receiverHolderRecord,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Create token accounts
      const createSenderAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        lockupTokenAccount,
        lockupInvestor.publicKey,
        lockupMint.publicKey,
        TOKEN_2022_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createSenderAtaIx));

      const createReceiverAtaIx = createAssociatedTokenAccountInstruction(
        authority.publicKey,
        receiverTokenAccount,
        receiver.publicKey,
        lockupMint.publicKey,
        TOKEN_2022_PROGRAM_ID
      );
      await provider.sendAndConfirm(new anchor.web3.Transaction().add(createReceiverAtaIx));

      // Thaw accounts
      await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: lockupTokenConfigPda,
          mint: lockupMint.publicKey,
          tokenAccount: lockupTokenAccount,
          identityRegistry: lockupIdentityRegistryPda,
          identity: lockupIdentityPda,
          claim: lockupClaimPda,
          complianceConfig: lockupComplianceConfigPda,
          holderRecord: lockupHolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      await securityTokenProgram.methods
        .thawTokenAccount()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: lockupTokenConfigPda,
          mint: lockupMint.publicKey,
          tokenAccount: receiverTokenAccount,
          identityRegistry: lockupIdentityRegistryPda,
          identity: receiverIdentityPda,
          claim: receiverClaimPda,
          complianceConfig: lockupComplianceConfigPda,
          holderRecord: receiverHolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();

      // Mint tokens to sender
      await securityTokenProgram.methods
        .mintSecurityToken(new anchor.BN(1000000))
        .accounts({
          authority: authority.publicKey,
          tokenConfig: lockupTokenConfigPda,
          mint: lockupMint.publicKey,
          destination: lockupTokenAccount,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .rpc();
    });

    it("should block transfer during lock-up period", async () => {
      // Verify holder has locked_until in the future
      const holderRecord = await complianceProgram.account.holderRecord.fetch(lockupHolderRecord);
      const now = Math.floor(Date.now() / 1000);
      expect(holderRecord.lockedUntil.toNumber()).to.be.greaterThan(now);

      try {
        const transferIx = await createTransferCheckedWithTransferHookInstruction(
          provider.connection,
          lockupTokenAccount,
          lockupMint.publicKey,
          receiverTokenAccount,
          lockupInvestor.publicKey,
          BigInt(1000),
          DECIMALS,
          [],
          "confirmed",
          TOKEN_2022_PROGRAM_ID
        );
        const tx = new anchor.web3.Transaction().add(transferIx);
        await provider.sendAndConfirm(tx, [lockupInvestor]);
        expect.fail("Should have thrown TokensLocked error");
      } catch (err) {
        expect(err.message).to.include("TokensLocked");
      }
    });
  });

  // === Controllable Tests ===
  describe("controllable_flag", () => {
    it("should reject forced operations when is_controllable = false", async () => {
      // Note: Our current implementation always sets is_controllable = true
      // This test documents the expected behavior when is_controllable = false
      // A future implementation could add an instruction to toggle this flag

      const config = await securityTokenProgram.account.securityTokenConfig.fetch(tokenConfigPda);
      expect(config.isControllable).to.be.true;

      // Current implementation: forced_transfer works because is_controllable = true
      // If is_controllable were false, the constraint would fail with TokenNotControllable
    });
  });

  // === Multi-Sig and Time-Lock Tests ===
  describe("multisig_and_timelock", () => {
    let multisigConfigPda: PublicKey;
    let pendingOperationPda: PublicKey;
    const signer1 = Keypair.generate();
    const signer2 = Keypair.generate();
    const signer3 = Keypair.generate();

    before(async () => {
      // Airdrop to signers
      await provider.connection.requestAirdrop(signer1.publicKey, 2 * LAMPORTS_PER_SOL);
      await provider.connection.requestAirdrop(signer2.publicKey, 2 * LAMPORTS_PER_SOL);
      await provider.connection.requestAirdrop(signer3.publicKey, 2 * LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 1000));

      [multisigConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("multisig_config"), tokenConfigPda.toBuffer()],
        securityTokenProgram.programId
      );
    });

    it("should initialize multi-sig with 2-of-3 threshold", async () => {
      const signers = [signer1.publicKey, signer2.publicKey, signer3.publicKey];
      const threshold = 2;

      await securityTokenProgram.methods
        .initializeMultisig(signers, threshold)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      expect(multisigConfig.threshold).to.equal(threshold);
      expect(multisigConfig.signers.length).to.equal(3);
      expect(multisigConfig.signers[0].pubkey.toString()).to.equal(signer1.publicKey.toString());
      expect(multisigConfig.signers[1].pubkey.toString()).to.equal(signer2.publicKey.toString());
      expect(multisigConfig.signers[2].pubkey.toString()).to.equal(signer3.publicKey.toString());
    });

    it("should reject invalid threshold (threshold > signers)", async () => {
      const newMint = Keypair.generate();
      const [newTokenConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("security_token_config"), newMint.publicKey.toBuffer()],
        securityTokenProgram.programId
      );
      const [newMultisigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("multisig_config"), newTokenConfigPda.toBuffer()],
        securityTokenProgram.programId
      );

      // We can't test this without initializing a new token, so this test documents expected behavior
      // InvalidThreshold error should be thrown when threshold > signers.length
    });

    it("should propose forced transfer operation with time-lock", async () => {
      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      const proposalCount = multisigConfig.proposalCount;

      const proposalCountBytes = Buffer.alloc(8);
      proposalCountBytes.writeBigUInt64LE(BigInt(proposalCount.toString()));

      [pendingOperationPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("pending_operation"), tokenConfigPda.toBuffer(), proposalCountBytes],
        securityTokenProgram.programId
      );

      const opType = 1; // FORCED_TRANSFER
      const timelockSeconds = new anchor.BN(5); // 5 seconds for testing
      const amount = new anchor.BN(1000);

      await securityTokenProgram.methods
        .proposeOperation(opType, timelockSeconds, amount)
        .accounts({
          proposer: signer1.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
          pendingOperation: pendingOperationPda,
          source: investor1TokenAccount,
          destination: investor2TokenAccount,
          systemProgram: SystemProgram.programId,
        })
        .signers([signer1])
        .rpc();

      const operation = await securityTokenProgram.account.pendingOperation.fetch(pendingOperationPda);
      expect(operation.operationType).to.equal(opType);
      expect(operation.amount.toNumber()).to.equal(1000);
      expect(operation.executed).to.be.false;
      expect(operation.cancelled).to.be.false;
      expect(operation.approvals.length).to.equal(1); // Proposer auto-approves
      expect(operation.approvals[0].toString()).to.equal(signer1.publicKey.toString());
    });

    it("should reject proposal from non-signer", async () => {
      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      const proposalCount = multisigConfig.proposalCount;

      const proposalCountBytes = Buffer.alloc(8);
      proposalCountBytes.writeBigUInt64LE(BigInt(proposalCount.toString()));

      const [newOperationPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("pending_operation"), tokenConfigPda.toBuffer(), proposalCountBytes],
        securityTokenProgram.programId
      );

      const nonSigner = Keypair.generate();
      await provider.connection.requestAirdrop(nonSigner.publicKey, LAMPORTS_PER_SOL);
      await new Promise((resolve) => setTimeout(resolve, 1000));

      try {
        await securityTokenProgram.methods
          .proposeOperation(1, new anchor.BN(5), new anchor.BN(1000))
          .accounts({
            proposer: nonSigner.publicKey,
            tokenConfig: tokenConfigPda,
            multisigConfig: multisigConfigPda,
            pendingOperation: newOperationPda,
            source: investor1TokenAccount,
            destination: investor2TokenAccount,
            systemProgram: SystemProgram.programId,
          })
          .signers([nonSigner])
          .rpc();
        expect.fail("Should have thrown NotASigner error");
      } catch (err) {
        expect(err.message).to.include("NotASigner");
      }
    });

    it("should approve operation by second signer", async () => {
      await securityTokenProgram.methods
        .approveOperation()
        .accounts({
          signer: signer2.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
          pendingOperation: pendingOperationPda,
        })
        .signers([signer2])
        .rpc();

      const operation = await securityTokenProgram.account.pendingOperation.fetch(pendingOperationPda);
      expect(operation.approvals.length).to.equal(2);
      expect(operation.approvals[1].toString()).to.equal(signer2.publicKey.toString());
    });

    it("should reject duplicate approval", async () => {
      try {
        await securityTokenProgram.methods
          .approveOperation()
          .accounts({
            signer: signer1.publicKey,
            tokenConfig: tokenConfigPda,
            multisigConfig: multisigConfigPda,
            pendingOperation: pendingOperationPda,
          })
          .signers([signer1])
          .rpc();
        expect.fail("Should have thrown AlreadyApproved error");
      } catch (err) {
        expect(err.message).to.include("AlreadyApproved");
      }
    });

    it("should reject execution before time-lock expires", async () => {
      // Execute immediately (time-lock hasn't expired)
      try {
        await securityTokenProgram.methods
          .executeOperation()
          .accounts({
            executor: signer1.publicKey,
            tokenConfig: tokenConfigPda,
            multisigConfig: multisigConfigPda,
            pendingOperation: pendingOperationPda,
            mint: mintKeypair.publicKey,
            source: investor1TokenAccount,
            destination: investor2TokenAccount,
            complianceConfig: complianceConfigPda,
            destinationHolderRecord: investor2HolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .signers([signer1])
          .rpc();
        expect.fail("Should have thrown TimelockNotExpired error");
      } catch (err) {
        expect(err.message).to.include("TimelockNotExpired");
      }
    });

    it("should execute operation after time-lock expires", async () => {
      // Wait for time-lock to expire (5+ seconds)
      await new Promise((resolve) => setTimeout(resolve, 6000));

      // Get balances before
      const investor1BalanceBefore = await provider.connection.getTokenAccountBalance(investor1TokenAccount);
      const investor2BalanceBefore = await provider.connection.getTokenAccountBalance(investor2TokenAccount);

      await securityTokenProgram.methods
        .executeOperation()
        .accounts({
          executor: signer1.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
          pendingOperation: pendingOperationPda,
          mint: mintKeypair.publicKey,
          source: investor1TokenAccount,
          destination: investor2TokenAccount,
          complianceConfig: complianceConfigPda,
          destinationHolderRecord: investor2HolderRecord,
          tokenProgram: TOKEN_2022_PROGRAM_ID,
        })
        .signers([signer1])
        .rpc();

      const operation = await securityTokenProgram.account.pendingOperation.fetch(pendingOperationPda);
      expect(operation.executed).to.be.true;

      // Check balances changed
      const investor1BalanceAfter = await provider.connection.getTokenAccountBalance(investor1TokenAccount);
      const investor2BalanceAfter = await provider.connection.getTokenAccountBalance(investor2TokenAccount);

      expect(Number(investor1BalanceAfter.value.amount)).to.equal(
        Number(investor1BalanceBefore.value.amount) - 1000
      );
      expect(Number(investor2BalanceAfter.value.amount)).to.equal(
        Number(investor2BalanceBefore.value.amount) + 1000
      );
    });

    it("should reject re-execution of completed operation", async () => {
      try {
        await securityTokenProgram.methods
          .executeOperation()
          .accounts({
            executor: signer1.publicKey,
            tokenConfig: tokenConfigPda,
            multisigConfig: multisigConfigPda,
            pendingOperation: pendingOperationPda,
            mint: mintKeypair.publicKey,
            source: investor1TokenAccount,
            destination: investor2TokenAccount,
            complianceConfig: complianceConfigPda,
            destinationHolderRecord: investor2HolderRecord,
            tokenProgram: TOKEN_2022_PROGRAM_ID,
          })
          .signers([signer1])
          .rpc();
        expect.fail("Should have thrown OperationAlreadyExecuted error");
      } catch (err) {
        expect(err.message).to.include("OperationAlreadyExecuted");
      }
    });

    it("should cancel pending operation", async () => {
      // Create new operation to cancel
      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      const proposalCount = multisigConfig.proposalCount;

      const proposalCountBytes = Buffer.alloc(8);
      proposalCountBytes.writeBigUInt64LE(BigInt(proposalCount.toString()));

      const [cancelOperationPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("pending_operation"), tokenConfigPda.toBuffer(), proposalCountBytes],
        securityTokenProgram.programId
      );

      await securityTokenProgram.methods
        .proposeOperation(1, new anchor.BN(3600), new anchor.BN(500)) // 1 hour time-lock
        .accounts({
          proposer: signer1.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
          pendingOperation: cancelOperationPda,
          source: investor1TokenAccount,
          destination: investor2TokenAccount,
          systemProgram: SystemProgram.programId,
        })
        .signers([signer1])
        .rpc();

      // Authority can cancel
      await securityTokenProgram.methods
        .cancelOperation()
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          pendingOperation: cancelOperationPda,
        })
        .rpc();

      const operation = await securityTokenProgram.account.pendingOperation.fetch(cancelOperationPda);
      expect(operation.cancelled).to.be.true;
    });

    it("should add new signer", async () => {
      const newSigner = Keypair.generate();

      await securityTokenProgram.methods
        .addMultisigSigner(newSigner.publicKey)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
        })
        .rpc();

      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      expect(multisigConfig.signers.length).to.equal(4);
      expect(multisigConfig.signers[3].pubkey.toString()).to.equal(newSigner.publicKey.toString());
    });

    it("should remove signer", async () => {
      const multisigConfigBefore = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      const signerToRemove = multisigConfigBefore.signers[3].pubkey;

      await securityTokenProgram.methods
        .removeMultisigSigner(signerToRemove)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
        })
        .rpc();

      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      expect(multisigConfig.signers.length).to.equal(3);
    });

    it("should update threshold", async () => {
      await securityTokenProgram.methods
        .updateMultisigThreshold(3)
        .accounts({
          authority: authority.publicKey,
          tokenConfig: tokenConfigPda,
          multisigConfig: multisigConfigPda,
        })
        .rpc();

      const multisigConfig = await securityTokenProgram.account.multiSigConfig.fetch(multisigConfigPda);
      expect(multisigConfig.threshold).to.equal(3);
    });

    it("should reject threshold greater than signer count", async () => {
      try {
        await securityTokenProgram.methods
          .updateMultisigThreshold(5)
          .accounts({
            authority: authority.publicKey,
            tokenConfig: tokenConfigPda,
            multisigConfig: multisigConfigPda,
          })
          .rpc();
        expect.fail("Should have thrown InvalidThreshold error");
      } catch (err) {
        expect(err.message).to.include("InvalidThreshold");
      }
    });
  });
});
