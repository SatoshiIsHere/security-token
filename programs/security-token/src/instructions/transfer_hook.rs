use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;
use crate::state::SecurityTokenConfig;
use crate::error::StoError;
use compliance::state::{ComplianceConfig, HolderRecord};

#[derive(Accounts)]
pub struct TransferHook<'info> {
    /// CHECK: Source token account
    pub source: UncheckedAccount<'info>,

    pub mint: InterfaceAccount<'info, Mint>,

    /// CHECK: Destination token account
    pub destination: UncheckedAccount<'info>,

    /// CHECK: Source token account owner
    pub owner: UncheckedAccount<'info>,

    /// CHECK: Extra account meta list
    pub extra_account_meta_list: UncheckedAccount<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    /// CHECK: Compliance program
    pub compliance_program: UncheckedAccount<'info>,

    #[account(
        seeds = [ComplianceConfig::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = compliance::ID,
        bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    #[account(
        seeds = [HolderRecord::SEED_PREFIX, compliance_config.key().as_ref(), owner.key().as_ref()],
        seeds::program = compliance::ID,
        bump = sender_holder_record.bump
    )]
    pub sender_holder_record: Account<'info, HolderRecord>,

    /// CHECK: Receiver holder record, validated in handler
    pub receiver_holder_record: UncheckedAccount<'info>,
}

pub fn transfer_hook(ctx: Context<TransferHook>, _amount: u64) -> Result<()> {
    require!(!ctx.accounts.compliance_config.paused, StoError::TransferPaused);

    let now = Clock::get()?.unix_timestamp;

    let sender_record = &ctx.accounts.sender_holder_record;
    require!(now >= sender_record.locked_until, StoError::TokensLocked);

    let dest_data = ctx.accounts.destination.try_borrow_data()?;
    let receiver_owner = Pubkey::try_from(&dest_data[32..64]).map_err(|_| StoError::HolderNotRegistered)?;
    drop(dest_data);

    let compliance_config = &ctx.accounts.compliance_config;
    let (expected_receiver_pda, _) = Pubkey::find_program_address(
        &[
            HolderRecord::SEED_PREFIX,
            compliance_config.key().as_ref(),
            receiver_owner.as_ref(),
        ],
        &compliance::ID,
    );

    require!(
        ctx.accounts.receiver_holder_record.key() == expected_receiver_pda,
        StoError::HolderNotRegistered
    );

    require!(
        !ctx.accounts.receiver_holder_record.data_is_empty(),
        StoError::HolderNotRegistered
    );

    require!(
        ctx.accounts.receiver_holder_record.owner == &compliance::ID,
        StoError::HolderNotRegistered
    );

    Ok(())
}
