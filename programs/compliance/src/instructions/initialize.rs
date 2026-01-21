use anchor_lang::prelude::*;
use crate::state::ComplianceConfig;

#[derive(Accounts)]
pub struct InitializeCompliance<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    /// CHECK: Token mint, used as PDA seed
    pub token_mint: UncheckedAccount<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + ComplianceConfig::INIT_SPACE,
        seeds = [ComplianceConfig::SEED_PREFIX, token_mint.key().as_ref()],
        bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_compliance(
    ctx: Context<InitializeCompliance>,
    max_investors: u32,
    lock_up_period: i64,
    min_investor_class: u8,
    allowed_jurisdictions: Vec<u16>,
) -> Result<()> {
    let config = &mut ctx.accounts.compliance_config;
    config.authority = ctx.accounts.authority.key();
    config.token_mint = ctx.accounts.token_mint.key();
    config.max_investors = max_investors;
    config.current_investors = 0;
    config.lock_up_period = lock_up_period;
    config.min_investor_class = min_investor_class;
    config.allowed_jurisdictions = allowed_jurisdictions;
    config.paused = false;
    config.bump = ctx.bumps.compliance_config;

    Ok(())
}
