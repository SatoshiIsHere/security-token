use anchor_lang::prelude::*;
use crate::state::IdentityRegistry;
use crate::error::IdentityRegistryError;

#[derive(Accounts)]
pub struct UpdateRegistry<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        has_one = authority @ IdentityRegistryError::Unauthorized,
        seeds = [IdentityRegistry::SEED_PREFIX, registry.token_mint.as_ref()],
        bump = registry.bump
    )]
    pub registry: Account<'info, IdentityRegistry>,
}

pub fn add_claim_topic(ctx: Context<UpdateRegistry>, topic: u32) -> Result<()> {
    let registry = &mut ctx.accounts.registry;

    require!(
        !registry.required_claim_topics.contains(&topic),
        IdentityRegistryError::ClaimTopicAlreadyRequired
    );

    require!(
        registry.required_claim_topics.len() < 20,
        IdentityRegistryError::MaxClaimTopicsReached
    );

    registry.required_claim_topics.push(topic);
    Ok(())
}

pub fn remove_claim_topic(ctx: Context<UpdateRegistry>, topic: u32) -> Result<()> {
    let registry = &mut ctx.accounts.registry;

    let index = registry
        .required_claim_topics
        .iter()
        .position(|&t| t == topic)
        .ok_or(IdentityRegistryError::ClaimTopicNotRequired)?;

    registry.required_claim_topics.remove(index);
    Ok(())
}
