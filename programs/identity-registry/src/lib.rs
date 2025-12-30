use anchor_lang::prelude::*;

pub mod error;
pub mod instructions;
pub mod state;

use instructions::*;
use state::InvestorType;

declare_id!("3NFqC9EwARg9DkXQwkhsRcztpsxCgNAAGCpDTNgUsUjH");

#[program]
pub mod identity_registry {
    use super::*;

    pub fn initialize_registry(
        ctx: Context<InitializeRegistry>,
        required_claim_topics: Vec<u32>,
    ) -> Result<()> {
        instructions::initialize_registry(ctx, required_claim_topics)
    }

    pub fn add_trusted_issuer(
        ctx: Context<AddTrustedIssuer>,
        issuer: Pubkey,
        claim_topics: Vec<u32>,
    ) -> Result<()> {
        instructions::add_trusted_issuer(ctx, issuer, claim_topics)
    }

    pub fn remove_trusted_issuer(ctx: Context<RemoveTrustedIssuer>) -> Result<()> {
        instructions::remove_trusted_issuer(ctx)
    }

    pub fn register_identity(
        ctx: Context<RegisterIdentity>,
        investor_type: InvestorType,
    ) -> Result<()> {
        instructions::register_identity(ctx, investor_type)
    }

    pub fn remove_identity(ctx: Context<RemoveIdentity>) -> Result<()> {
        instructions::remove_identity(ctx)
    }

    pub fn update_investor_type(
        ctx: Context<UpdateIdentity>,
        investor_type: InvestorType,
    ) -> Result<()> {
        instructions::update_investor_type(ctx, investor_type)
    }

    pub fn add_claim(
        ctx: Context<AddClaim>,
        topic: u32,
        data_hash: [u8; 32],
        uri: String,
        valid_until: i64,
    ) -> Result<()> {
        instructions::add_claim(ctx, topic, data_hash, uri, valid_until)
    }

    pub fn revoke_claim(ctx: Context<RevokeClaim>) -> Result<()> {
        instructions::revoke_claim(ctx)
    }

    pub fn add_claim_topic(ctx: Context<UpdateRegistry>, topic: u32) -> Result<()> {
        instructions::add_claim_topic(ctx, topic)
    }

    pub fn remove_claim_topic(ctx: Context<UpdateRegistry>, topic: u32) -> Result<()> {
        instructions::remove_claim_topic(ctx, topic)
    }
}
