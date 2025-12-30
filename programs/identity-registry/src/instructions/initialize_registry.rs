use anchor_lang::prelude::*;
use crate::state::IdentityRegistry;
use crate::error::IdentityRegistryError;

#[derive(Accounts)]
pub struct InitializeRegistry<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    /// CHECK: Token mint, used as PDA seed
    pub token_mint: UncheckedAccount<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + IdentityRegistry::INIT_SPACE,
        seeds = [IdentityRegistry::SEED_PREFIX, token_mint.key().as_ref()],
        bump
    )]
    pub registry: Account<'info, IdentityRegistry>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_registry(
    ctx: Context<InitializeRegistry>,
    required_claim_topics: Vec<u32>,
) -> Result<()> {
    require!(
        required_claim_topics.len() <= 20,
        IdentityRegistryError::MaxClaimTopicsReached
    );

    let registry = &mut ctx.accounts.registry;
    registry.authority = ctx.accounts.authority.key();
    registry.token_mint = ctx.accounts.token_mint.key();
    registry.required_claim_topics = required_claim_topics;
    registry.identity_count = 0;
    registry.bump = ctx.bumps.registry;

    Ok(())
}
