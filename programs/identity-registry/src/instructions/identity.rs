use anchor_lang::prelude::*;
use crate::state::{IdentityRegistry, Identity};
use crate::error::IdentityRegistryError;

#[derive(Accounts)]
pub struct RegisterIdentity<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        has_one = authority @ IdentityRegistryError::Unauthorized,
        seeds = [IdentityRegistry::SEED_PREFIX, registry.token_mint.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, IdentityRegistry>,

    /// CHECK: Wallet address, used as PDA seed
    pub wallet: UncheckedAccount<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + Identity::INIT_SPACE,
        seeds = [Identity::SEED_PREFIX, registry.key().as_ref(), wallet.key().as_ref()],
        bump
    )]
    pub identity: Account<'info, Identity>,

    pub system_program: Program<'info, System>,
}

pub fn register_identity(
    ctx: Context<RegisterIdentity>,
    investor_class: u8,
    jurisdiction: u16,
) -> Result<()> {
    let registry = &mut ctx.accounts.registry;
    registry.identity_count = registry.identity_count.checked_add(1).unwrap();

    let identity = &mut ctx.accounts.identity;
    identity.registry = registry.key();
    identity.wallet = ctx.accounts.wallet.key();
    identity.investor_class = investor_class;
    identity.jurisdiction = jurisdiction;
    identity.is_verified = false;
    identity.created_at = Clock::get()?.unix_timestamp;
    identity.bump = ctx.bumps.identity;

    Ok(())
}

#[derive(Accounts)]
pub struct RemoveIdentity<'info> {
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
        mut,
        close = authority,
        constraint = identity.registry == registry.key(),
        seeds = [Identity::SEED_PREFIX, registry.key().as_ref(), identity.wallet.as_ref()],
        bump = identity.bump
    )]
    pub identity: Account<'info, Identity>,
}

pub fn remove_identity(ctx: Context<RemoveIdentity>) -> Result<()> {
    let registry = &mut ctx.accounts.registry;
    registry.identity_count = registry.identity_count.checked_sub(1).unwrap();
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateIdentity<'info> {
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
        constraint = identity.registry == registry.key(),
        seeds = [Identity::SEED_PREFIX, registry.key().as_ref(), identity.wallet.as_ref()],
        bump = identity.bump
    )]
    pub identity: Account<'info, Identity>,
}

pub fn update_investor_class(
    ctx: Context<UpdateIdentity>,
    investor_class: u8,
    jurisdiction: u16,
) -> Result<()> {
    ctx.accounts.identity.investor_class = investor_class;
    ctx.accounts.identity.jurisdiction = jurisdiction;
    Ok(())
}
