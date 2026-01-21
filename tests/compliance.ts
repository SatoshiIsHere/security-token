import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Compliance } from "../target/types/compliance";
import { expect } from "chai";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";

describe("compliance", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.Compliance as Program<Compliance>;

  const authority = provider.wallet;
  const tokenMint = Keypair.generate();
  const investor = Keypair.generate();

  let complianceConfigPda: PublicKey;
  let holderRecordPda: PublicKey;

  before(async () => {
    [complianceConfigPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("compliance_config"), tokenMint.publicKey.toBuffer()],
      program.programId
    );

    [holderRecordPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("holder_record"), complianceConfigPda.toBuffer(), investor.publicKey.toBuffer()],
      program.programId
    );
  });

  describe("initialize_compliance", () => {
    it("should initialize compliance config", async () => {
      await program.methods
        .initializeCompliance(
          100,
          new anchor.BN(0),
          0,
          []
        )
        .accounts({
          authority: authority.publicKey,
          tokenMint: tokenMint.publicKey,
          complianceConfig: complianceConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const config = await program.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.authority.toString()).to.equal(authority.publicKey.toString());
      expect(config.maxInvestors).to.equal(100);
      expect(config.minInvestorClass).to.equal(0);
      expect(config.paused).to.be.false;
    });
  });

  describe("holder_registration", () => {
    it("should register holder", async () => {
      await program.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
          wallet: investor.publicKey,
          holderRecord: holderRecordPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      const config = await program.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.currentInvestors).to.equal(1);

      const holder = await program.account.holderRecord.fetch(holderRecordPda);
      expect(holder.wallet.toString()).to.equal(investor.publicKey.toString());
    });
  });

  describe("pause_controls", () => {
    it("should pause transfers", async () => {
      await program.methods
        .pauseTransfers()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
        })
        .rpc();

      const config = await program.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.paused).to.be.true;
    });

    it("should unpause transfers", async () => {
      await program.methods
        .unpauseTransfers()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: complianceConfigPda,
        })
        .rpc();

      const config = await program.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.paused).to.be.false;
    });
  });

  describe("authorization", () => {
    it("should fail with non-authority", async () => {
      const fakeAuthority = Keypair.generate();

      try {
        await program.methods
          .pauseTransfers()
          .accounts({
            authority: fakeAuthority.publicKey,
            complianceConfig: complianceConfigPda,
          })
          .signers([fakeAuthority])
          .rpc();
        expect.fail("Should have thrown error");
      } catch (err) {
        expect(err.message).to.include("Unauthorized");
      }
    });
  });

  // === Boundary Condition Tests ===
  describe("boundary_conditions", () => {
    it("should enforce max investors limit", async () => {
      const limitedMint = Keypair.generate();
      const [limitedConfigPda] = PublicKey.findProgramAddressSync(
        [Buffer.from("compliance_config"), limitedMint.publicKey.toBuffer()],
        program.programId
      );

      // Initialize with max_investors = 1
      await program.methods
        .initializeCompliance(1, new anchor.BN(0), 0, [])
        .accounts({
          authority: authority.publicKey,
          tokenMint: limitedMint.publicKey,
          complianceConfig: limitedConfigPda,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register first holder - should succeed
      const holder1 = Keypair.generate();
      const [holder1Record] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), limitedConfigPda.toBuffer(), holder1.publicKey.toBuffer()],
        program.programId
      );

      await program.methods
        .registerHolder()
        .accounts({
          authority: authority.publicKey,
          complianceConfig: limitedConfigPda,
          wallet: holder1.publicKey,
          holderRecord: holder1Record,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      // Register second holder - should fail (max reached)
      const holder2 = Keypair.generate();
      const [holder2Record] = PublicKey.findProgramAddressSync(
        [Buffer.from("holder_record"), limitedConfigPda.toBuffer(), holder2.publicKey.toBuffer()],
        program.programId
      );

      try {
        await program.methods
          .registerHolder()
          .accounts({
            authority: authority.publicKey,
            complianceConfig: limitedConfigPda,
            wallet: holder2.publicKey,
            holderRecord: holder2Record,
            systemProgram: SystemProgram.programId,
          })
          .rpc();
        expect.fail("Should have thrown MaxInvestorsReached error");
      } catch (err) {
        expect(err.message).to.include("MaxInvestorsReached");
      }
    });
  });

  // === Edge Case Tests ===
  describe("edge_cases", () => {
    it("should handle zero lock-up period", async () => {
      const config = await program.account.complianceConfig.fetch(complianceConfigPda);
      expect(config.lockUpPeriod.toNumber()).to.equal(0);

      const holder = await program.account.holderRecord.fetch(holderRecordPda);
      expect(holder.lockedUntil.toNumber()).to.be.lessThanOrEqual(holder.acquisitionDate.toNumber());
    });
  });
});
