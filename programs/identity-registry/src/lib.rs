use anchor_lang::prelude::*;

pub mod error;
pub mod instructions;
pub mod state;

use instructions::*;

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
        investor_class: u8,
        jurisdiction: u16,
    ) -> Result<()> {
        instructions::register_identity(ctx, investor_class, jurisdiction)
    }

    pub fn remove_identity(ctx: Context<RemoveIdentity>) -> Result<()> {
        instructions::remove_identity(ctx)
    }

    pub fn update_investor_class(
        ctx: Context<UpdateIdentity>,
        investor_class: u8,
        jurisdiction: u16,
    ) -> Result<()> {
        instructions::update_investor_class(ctx, investor_class, jurisdiction)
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
