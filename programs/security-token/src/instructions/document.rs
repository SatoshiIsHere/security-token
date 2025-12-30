use anchor_lang::prelude::*;
use crate::state::{SecurityTokenConfig, Document};
use crate::error::StoError;

#[derive(Accounts)]
#[instruction(name: [u8; 32])]
pub struct AddDocument<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        has_one = authority @ StoError::Unauthorized,
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        init,
        payer = authority,
        space = 8 + Document::INIT_SPACE,
        seeds = [Document::SEED_PREFIX, token_config.key().as_ref(), &name],
        bump
    )]
    pub document: Account<'info, Document>,

    pub system_program: Program<'info, System>,
}

pub fn add_document(
    ctx: Context<AddDocument>,
    name: [u8; 32],
    uri: String,
    document_hash: [u8; 32],
) -> Result<()> {
    let document = &mut ctx.accounts.document;
    document.token_config = ctx.accounts.token_config.key();
    document.name = name;
    document.uri = uri;
    document.document_hash = document_hash;
    document.updated_at = Clock::get()?.unix_timestamp;
    document.bump = ctx.bumps.document;

    Ok(())
}

#[derive(Accounts)]
pub struct RemoveDocument<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        has_one = authority @ StoError::Unauthorized,
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        close = authority,
        constraint = document.token_config == token_config.key(),
        seeds = [Document::SEED_PREFIX, token_config.key().as_ref(), &document.name],
        bump = document.bump
    )]
    pub document: Account<'info, Document>,
}

pub fn remove_document(_ctx: Context<RemoveDocument>) -> Result<()> {
    Ok(())
}
