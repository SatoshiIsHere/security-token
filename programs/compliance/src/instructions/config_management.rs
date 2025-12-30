use anchor_lang::prelude::*;
use crate::state::{ComplianceConfig, HolderRecord};
use crate::error::ComplianceError;

#[derive(Accounts)]
pub struct UpdateCompliance<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        has_one = authority @ ComplianceError::Unauthorized,
        seeds = [ComplianceConfig::SEED_PREFIX, compliance_config.token_mint.as_ref()],
        bump = compliance_config.bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,
}

#[derive(Accounts)]
pub struct RegisterHolder<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        has_one = authority @ ComplianceError::Unauthorized,
        seeds = [ComplianceConfig::SEED_PREFIX, compliance_config.token_mint.as_ref()],
        bump = compliance_config.bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    /// CHECK: Wallet, used as PDA seed
    pub wallet: UncheckedAccount<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + HolderRecord::INIT_SPACE,
        seeds = [HolderRecord::SEED_PREFIX, compliance_config.key().as_ref(), wallet.key().as_ref()],
        bump
    )]
    pub holder_record: Account<'info, HolderRecord>,

    pub system_program: Program<'info, System>,
}

pub fn register_holder(ctx: Context<RegisterHolder>) -> Result<()> {
    let config = &mut ctx.accounts.compliance_config;
    let clock = Clock::get()?;

    require!(
        config.current_investors < config.max_investors,
        ComplianceError::MaxInvestorsReached
    );

    config.current_investors = config.current_investors.checked_add(1).unwrap();

    let holder = &mut ctx.accounts.holder_record;
    holder.compliance_config = config.key();
    holder.wallet = ctx.accounts.wallet.key();
    holder.acquisition_date = clock.unix_timestamp;
    holder.locked_until = clock.unix_timestamp + config.lock_up_period;
    holder.bump = ctx.bumps.holder_record;

    Ok(())
}

pub fn pause_transfers(ctx: Context<UpdateCompliance>) -> Result<()> {
    ctx.accounts.compliance_config.paused = true;
    Ok(())
}

pub fn unpause_transfers(ctx: Context<UpdateCompliance>) -> Result<()> {
    ctx.accounts.compliance_config.paused = false;
    Ok(())
}
