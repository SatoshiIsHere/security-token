use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenInterface};
use spl_token_2022::extension::interest_bearing_mint::instruction::update_rate;
use crate::state::SecurityTokenConfig;
use crate::error::StoError;
use crate::events::InterestRateUpdated;

#[derive(Accounts)]
pub struct UpdateInterestRate<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        has_one = authority @ StoError::Unauthorized,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn update_interest_rate(ctx: Context<UpdateInterestRate>, new_rate: i16) -> Result<()> {
    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    let ix = update_rate(
        &spl_token_2022::ID,
        &ctx.accounts.mint.key(),
        &ctx.accounts.token_config.key(),
        &[],
        new_rate,
    )?;

    anchor_lang::solana_program::program::invoke_signed(
        &ix,
        &[
            ctx.accounts.mint.to_account_info(),
            ctx.accounts.token_config.to_account_info(),
        ],
        signer_seeds,
    )?;

    emit!(InterestRateUpdated {
        mint: ctx.accounts.mint.key(),
        old_rate: 0,
        new_rate,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}
