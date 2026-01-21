use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface, MintTo, Burn};

use crate::error::StoError;
use crate::events::*;
use crate::state::{
    operation_type, permissions, MultiSigConfig, MultiSigSigner, PendingOperation,
    SecurityTokenConfig,
};
use compliance::state::{ComplianceConfig, HolderRecord};

#[derive(Accounts)]
pub struct InitializeMultiSig<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump,
        has_one = authority
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        init,
        payer = authority,
        space = 8 + MultiSigConfig::INIT_SPACE,
        seeds = [MultiSigConfig::SEED_PREFIX, token_config.key().as_ref()],
        bump
    )]
    pub multisig_config: Account<'info, MultiSigConfig>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ManageMultiSig<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump,
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        seeds = [MultiSigConfig::SEED_PREFIX, token_config.key().as_ref()],
        bump = multisig_config.bump
    )]
    pub multisig_config: Account<'info, MultiSigConfig>,
}

#[derive(Accounts)]
pub struct ProposeOperation<'info> {
    #[account(mut)]
    pub proposer: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump,
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        seeds = [MultiSigConfig::SEED_PREFIX, token_config.key().as_ref()],
        bump = multisig_config.bump
    )]
    pub multisig_config: Account<'info, MultiSigConfig>,

    #[account(
        init,
        payer = proposer,
        space = 8 + PendingOperation::INIT_SPACE,
        seeds = [
            PendingOperation::SEED_PREFIX,
            token_config.key().as_ref(),
            &multisig_config.proposal_count.to_le_bytes()
        ],
        bump
    )]
    pub pending_operation: Account<'info, PendingOperation>,

    pub source: InterfaceAccount<'info, TokenAccount>,

    pub destination: InterfaceAccount<'info, TokenAccount>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ApproveOperation<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump,
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        seeds = [MultiSigConfig::SEED_PREFIX, token_config.key().as_ref()],
        bump = multisig_config.bump
    )]
    pub multisig_config: Account<'info, MultiSigConfig>,

    #[account(
        mut,
        constraint = pending_operation.token_config == token_config.key() @ StoError::InvalidTokenConfig,
        constraint = !pending_operation.executed @ StoError::OperationAlreadyExecuted,
        constraint = !pending_operation.cancelled @ StoError::OperationCancelled
    )]
    pub pending_operation: Account<'info, PendingOperation>,
}

#[derive(Accounts)]
pub struct ExecuteOperation<'info> {
    #[account(mut)]
    pub executor: Signer<'info>,

    #[account(
        mut,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump,
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        seeds = [MultiSigConfig::SEED_PREFIX, token_config.key().as_ref()],
        bump = multisig_config.bump
    )]
    pub multisig_config: Account<'info, MultiSigConfig>,

    #[account(
        mut,
        constraint = pending_operation.token_config == token_config.key() @ StoError::InvalidTokenConfig,
        constraint = !pending_operation.executed @ StoError::OperationAlreadyExecuted,
        constraint = !pending_operation.cancelled @ StoError::OperationCancelled
    )]
    pub pending_operation: Account<'info, PendingOperation>,

    #[account(mut)]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(mut)]
    pub source: InterfaceAccount<'info, TokenAccount>,

    #[account(mut)]
    pub destination: InterfaceAccount<'info, TokenAccount>,

    #[account(
        seeds = [ComplianceConfig::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = compliance::ID,
        bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    #[account(
        seeds = [
            HolderRecord::SEED_PREFIX,
            compliance_config.key().as_ref(),
            destination.owner.as_ref()
        ],
        seeds::program = compliance::ID,
        bump
    )]
    pub destination_holder_record: Account<'info, HolderRecord>,

    pub token_program: Interface<'info, TokenInterface>,
}

#[derive(Accounts)]
pub struct CancelOperation<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, token_config.mint.as_ref()],
        bump = token_config.bump,
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        constraint = !pending_operation.executed @ StoError::OperationAlreadyExecuted,
        constraint = !pending_operation.cancelled @ StoError::OperationCancelled
    )]
    pub pending_operation: Account<'info, PendingOperation>,
}

pub fn initialize_multisig(
    ctx: Context<InitializeMultiSig>,
    signers: Vec<Pubkey>,
    threshold: u8,
) -> Result<()> {
    require!(
        threshold > 0 && threshold as usize <= signers.len(),
        StoError::InvalidThreshold
    );
    require!(signers.len() <= 10, StoError::MaxSignersReached);

    let multisig = &mut ctx.accounts.multisig_config;
    multisig.token_config = ctx.accounts.token_config.key();
    multisig.signers = signers
        .iter()
        .map(|s| MultiSigSigner {
            pubkey: *s,
            has_signed: false,
        })
        .collect();
    multisig.threshold = threshold;
    multisig.proposal_count = 0;
    multisig.bump = ctx.bumps.multisig_config;

    emit!(MultiSigInitialized {
        token_config: ctx.accounts.token_config.key(),
        signers,
        threshold,
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn add_multisig_signer(ctx: Context<ManageMultiSig>, new_signer: Pubkey) -> Result<()> {
    let token_config = &ctx.accounts.token_config;
    require!(
        token_config.has_permission(&ctx.accounts.authority.key(), permissions::MANAGE_MULTISIG),
        StoError::MissingPermission
    );

    let multisig = &mut ctx.accounts.multisig_config;
    require!(multisig.signers.len() < 10, StoError::MaxSignersReached);
    require!(
        !multisig.is_signer(&new_signer),
        StoError::SignerAlreadyExists
    );

    multisig.signers.push(MultiSigSigner {
        pubkey: new_signer,
        has_signed: false,
    });

    emit!(MultiSigSignerAdded {
        token_config: ctx.accounts.token_config.key(),
        signer: new_signer,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn remove_multisig_signer(ctx: Context<ManageMultiSig>, signer_to_remove: Pubkey) -> Result<()> {
    let token_config = &ctx.accounts.token_config;
    require!(
        token_config.has_permission(&ctx.accounts.authority.key(), permissions::MANAGE_MULTISIG),
        StoError::MissingPermission
    );

    let multisig = &mut ctx.accounts.multisig_config;
    let initial_len = multisig.signers.len();
    multisig.signers.retain(|s| s.pubkey != signer_to_remove);
    require!(multisig.signers.len() < initial_len, StoError::SignerNotFound);

    require!(
        multisig.signers.len() >= multisig.threshold as usize,
        StoError::InvalidThreshold
    );

    emit!(MultiSigSignerRemoved {
        token_config: ctx.accounts.token_config.key(),
        signer: signer_to_remove,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn update_multisig_threshold(ctx: Context<ManageMultiSig>, new_threshold: u8) -> Result<()> {
    let token_config = &ctx.accounts.token_config;
    require!(
        token_config.has_permission(&ctx.accounts.authority.key(), permissions::MANAGE_MULTISIG),
        StoError::MissingPermission
    );

    let multisig = &mut ctx.accounts.multisig_config;
    let old_threshold = multisig.threshold;

    require!(
        new_threshold > 0 && new_threshold as usize <= multisig.signers.len(),
        StoError::InvalidThreshold
    );

    multisig.threshold = new_threshold;

    emit!(MultiSigThresholdUpdated {
        token_config: ctx.accounts.token_config.key(),
        old_threshold,
        new_threshold,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn propose_operation(
    ctx: Context<ProposeOperation>,
    op_type: u8,
    timelock_seconds: i64,
    amount: u64,
) -> Result<()> {
    let multisig = &ctx.accounts.multisig_config;
    require!(
        multisig.is_signer(&ctx.accounts.proposer.key()),
        StoError::NotASigner
    );

    require!(
        op_type == operation_type::FORCED_TRANSFER
            || op_type == operation_type::FORCED_BURN
            || op_type == operation_type::RECOVERY,
        StoError::InvalidOperationType
    );

    let now = Clock::get()?.unix_timestamp;
    let operation = &mut ctx.accounts.pending_operation;

    operation.token_config = ctx.accounts.token_config.key();
    operation.operation_type = op_type;
    operation.proposer = ctx.accounts.proposer.key();
    operation.created_at = now;
    operation.execute_after = now + timelock_seconds;
    operation.executed = false;
    operation.cancelled = false;
    operation.approvals = vec![ctx.accounts.proposer.key()];
    operation.amount = amount;
    operation.source = ctx.accounts.source.key();
    operation.destination = ctx.accounts.destination.key();
    operation.bump = ctx.bumps.pending_operation;

    let multisig = &mut ctx.accounts.multisig_config;
    multisig.proposal_count += 1;

    emit!(OperationProposed {
        token_config: ctx.accounts.token_config.key(),
        operation_id: operation.key(),
        operation_type: op_type,
        proposer: ctx.accounts.proposer.key(),
        execute_after: operation.execute_after,
        amount,
        source: ctx.accounts.source.key(),
        destination: ctx.accounts.destination.key(),
        timestamp: now,
    });

    Ok(())
}

pub fn approve_operation(ctx: Context<ApproveOperation>) -> Result<()> {
    let multisig = &ctx.accounts.multisig_config;
    require!(
        multisig.is_signer(&ctx.accounts.signer.key()),
        StoError::NotASigner
    );

    let operation = &mut ctx.accounts.pending_operation;
    require!(!operation.executed, StoError::OperationAlreadyExecuted);
    require!(!operation.cancelled, StoError::OperationCancelled);
    require!(
        !operation.has_approved(&ctx.accounts.signer.key()),
        StoError::AlreadyApproved
    );

    operation.approvals.push(ctx.accounts.signer.key());

    emit!(OperationApproved {
        operation_id: operation.key(),
        approver: ctx.accounts.signer.key(),
        approval_count: operation.approvals.len() as u8,
        threshold: multisig.threshold,
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn execute_operation(ctx: Context<ExecuteOperation>) -> Result<()> {
    let multisig = &ctx.accounts.multisig_config;
    let operation = &mut ctx.accounts.pending_operation;
    let token_config = &mut ctx.accounts.token_config;
    let now = Clock::get()?.unix_timestamp;

    require!(
        operation.approvals.len() >= multisig.threshold as usize,
        StoError::ThresholdNotMet
    );
    require!(now >= operation.execute_after, StoError::TimelockNotExpired);
    require!(token_config.is_controllable, StoError::TokenNotControllable);

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[token_config.bump],
    ]];

    match operation.operation_type {
        op if op == operation_type::FORCED_TRANSFER => {
            anchor_spl::token_interface::burn(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Burn {
                        mint: ctx.accounts.mint.to_account_info(),
                        from: ctx.accounts.source.to_account_info(),
                        authority: token_config.to_account_info(),
                    },
                    signer_seeds,
                ),
                operation.amount,
            )?;

            anchor_spl::token_interface::mint_to(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    MintTo {
                        mint: ctx.accounts.mint.to_account_info(),
                        to: ctx.accounts.destination.to_account_info(),
                        authority: token_config.to_account_info(),
                    },
                    signer_seeds,
                ),
                operation.amount,
            )?;

            emit!(ForcedTransferExecuted {
                mint: ctx.accounts.mint.key(),
                source: ctx.accounts.source.key(),
                destination: ctx.accounts.destination.key(),
                amount: operation.amount,
                authority: ctx.accounts.executor.key(),
                timestamp: now,
            });
        }
        op if op == operation_type::FORCED_BURN => {
            anchor_spl::token_interface::burn(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    anchor_spl::token_interface::Burn {
                        mint: ctx.accounts.mint.to_account_info(),
                        from: ctx.accounts.source.to_account_info(),
                        authority: token_config.to_account_info(),
                    },
                    signer_seeds,
                ),
                operation.amount,
            )?;

            token_config.total_supply = token_config
                .total_supply
                .checked_sub(operation.amount)
                .ok_or(StoError::ArithmeticOverflow)?;

            emit!(ForcedBurnExecuted {
                mint: ctx.accounts.mint.key(),
                source: ctx.accounts.source.key(),
                amount: operation.amount,
                authority: ctx.accounts.executor.key(),
                timestamp: now,
            });
        }
        op if op == operation_type::RECOVERY => {
            let source_balance = ctx.accounts.source.amount;

            anchor_spl::token_interface::burn(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    Burn {
                        mint: ctx.accounts.mint.to_account_info(),
                        from: ctx.accounts.source.to_account_info(),
                        authority: token_config.to_account_info(),
                    },
                    signer_seeds,
                ),
                source_balance,
            )?;

            anchor_spl::token_interface::mint_to(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    MintTo {
                        mint: ctx.accounts.mint.to_account_info(),
                        to: ctx.accounts.destination.to_account_info(),
                        authority: token_config.to_account_info(),
                    },
                    signer_seeds,
                ),
                source_balance,
            )?;

            emit!(RecoveryExecuted {
                mint: ctx.accounts.mint.key(),
                lost_wallet: ctx.accounts.source.owner,
                new_wallet: ctx.accounts.destination.owner,
                amount: source_balance,
                authority: ctx.accounts.executor.key(),
                timestamp: now,
            });
        }
        _ => return Err(StoError::InvalidOperationType.into()),
    }

    operation.executed = true;

    emit!(OperationExecuted {
        operation_id: operation.key(),
        executor: ctx.accounts.executor.key(),
        timestamp: now,
    });

    Ok(())
}

pub fn cancel_operation(ctx: Context<CancelOperation>) -> Result<()> {
    let token_config = &ctx.accounts.token_config;
    let operation = &mut ctx.accounts.pending_operation;

    let can_cancel = token_config.authority == ctx.accounts.authority.key()
        || operation.proposer == ctx.accounts.authority.key();

    require!(can_cancel, StoError::MissingPermission);

    operation.cancelled = true;

    emit!(OperationCancelled {
        operation_id: operation.key(),
        canceller: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}
