use anchor_lang::prelude::*;
use crate::state::{IdentityRegistry, TrustedIssuer};
use crate::error::IdentityRegistryError;

#[derive(Accounts)]
#[instruction(issuer: Pubkey)]
pub struct AddTrustedIssuer<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        has_one = authority @ IdentityRegistryError::Unauthorized,
        seeds = [IdentityRegistry::SEED_PREFIX, registry.token_mint.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, IdentityRegistry>,

    #[account(
        init,
        payer = authority,
        space = 8 + TrustedIssuer::INIT_SPACE,
        seeds = [TrustedIssuer::SEED_PREFIX, registry.key().as_ref(), issuer.as_ref()],
        bump
    )]
    pub trusted_issuer: Account<'info, TrustedIssuer>,

    pub system_program: Program<'info, System>,
}

pub fn add_trusted_issuer(
    ctx: Context<AddTrustedIssuer>,
    issuer: Pubkey,
    claim_topics: Vec<u32>,
) -> Result<()> {
    require!(
        claim_topics.len() <= 20,
        IdentityRegistryError::MaxClaimTopicsReached
    );

    let trusted_issuer = &mut ctx.accounts.trusted_issuer;
    trusted_issuer.registry = ctx.accounts.registry.key();
    trusted_issuer.issuer = issuer;
    trusted_issuer.claim_topics = claim_topics;
    trusted_issuer.bump = ctx.bumps.trusted_issuer;

    Ok(())
}

#[derive(Accounts)]
pub struct RemoveTrustedIssuer<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        has_one = authority @ IdentityRegistryError::Unauthorized,
        seeds = [IdentityRegistry::SEED_PREFIX, registry.token_mint.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, IdentityRegistry>,

    #[account(
        mut,
        close = authority,
        seeds = [TrustedIssuer::SEED_PREFIX, registry.key().as_ref(), trusted_issuer.issuer.as_ref()],
        bump = trusted_issuer.bump
    )]
    pub trusted_issuer: Account<'info, TrustedIssuer>,
}

pub fn remove_trusted_issuer(_ctx: Context<RemoveTrustedIssuer>) -> Result<()> {
    Ok(())
}
