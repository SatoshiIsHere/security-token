use anchor_lang::prelude::*;
use crate::state::{IdentityRegistry, Identity, TrustedIssuer, Claim};
use crate::error::IdentityRegistryError;

#[derive(Accounts)]
#[instruction(topic: u32)]
pub struct AddClaim<'info> {
    #[account(mut)]
    pub issuer_signer: Signer<'info>,

    #[account(
        seeds = [IdentityRegistry::SEED_PREFIX, registry.token_mint.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, IdentityRegistry>,

    #[account(
        constraint = trusted_issuer.registry == registry.key(),
        constraint = trusted_issuer.issuer == issuer_signer.key() @ IdentityRegistryError::IssuerNotTrusted,
        constraint = trusted_issuer.claim_topics.contains(&topic) @ IdentityRegistryError::ClaimTopicNotSupported,
        seeds = [TrustedIssuer::SEED_PREFIX, registry.key().as_ref(), issuer_signer.key().as_ref()],
        bump = trusted_issuer.bump
    )]
    pub trusted_issuer: Account<'info, TrustedIssuer>,

    #[account(
        mut,
        constraint = identity.registry == registry.key(),
        seeds = [Identity::SEED_PREFIX, registry.key().as_ref(), identity.wallet.as_ref()],
        bump = identity.bump
    )]
    pub identity: Account<'info, Identity>,

    #[account(
        init,
        payer = issuer_signer,
        space = 8 + Claim::INIT_SPACE,
        seeds = [Claim::SEED_PREFIX, identity.key().as_ref(), &topic.to_le_bytes()],
        bump
    )]
    pub claim: Account<'info, Claim>,

    pub system_program: Program<'info, System>,
}

pub fn add_claim(
    ctx: Context<AddClaim>,
    topic: u32,
    data_hash: [u8; 32],
    uri: String,
    valid_until: i64,
) -> Result<()> {
    let identity = &mut ctx.accounts.identity;
    identity.is_verified = true;

    let claim = &mut ctx.accounts.claim;
    claim.identity = identity.key();
    claim.issuer = ctx.accounts.issuer_signer.key();
    claim.topic = topic;
    claim.data_hash = data_hash;
    claim.uri = uri;
    claim.valid_until = valid_until;
    claim.revoked = false;
    claim.bump = ctx.bumps.claim;

    Ok(())
}

#[derive(Accounts)]
pub struct RevokeClaim<'info> {
    pub issuer_signer: Signer<'info>,

    #[account(
        mut,
        constraint = identity.key() == claim.identity @ IdentityRegistryError::Unauthorized,
    )]
    pub identity: Account<'info, Identity>,

    #[account(
        mut,
        constraint = claim.issuer == issuer_signer.key() @ IdentityRegistryError::Unauthorized,
    )]
    pub claim: Account<'info, Claim>,
}

pub fn revoke_claim(ctx: Context<RevokeClaim>) -> Result<()> {
    ctx.accounts.claim.revoked = true;
    ctx.accounts.identity.is_verified = false;
    Ok(())
}
