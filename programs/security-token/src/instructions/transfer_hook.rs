use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;
use crate::state::SecurityTokenConfig;
use crate::error::StoError;
use crate::events::TransferHookExecuted;
use compliance::state::{ComplianceConfig, HolderRecord};
use identity_registry::state::{Identity, IdentityRegistry};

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

    /// CHECK: Identity registry program
    pub identity_registry_program: UncheckedAccount<'info>,

    #[account(
        seeds = [IdentityRegistry::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = identity_registry::ID,
        bump
    )]
    pub identity_registry: Account<'info, IdentityRegistry>,

    #[account(
        seeds = [Identity::SEED_PREFIX, identity_registry.key().as_ref(), owner.key().as_ref()],
        seeds::program = identity_registry::ID,
        bump = sender_identity.bump
    )]
    pub sender_identity: Account<'info, Identity>,

    /// CHECK: Sender claim, validated in handler
    pub sender_claim: UncheckedAccount<'info>,

    /// CHECK: Receiver identity, validated in handler
    pub receiver_identity: UncheckedAccount<'info>,

    /// CHECK: Receiver claim, validated in handler
    pub receiver_claim: UncheckedAccount<'info>,
}

pub fn transfer_hook(ctx: Context<TransferHook>, amount: u64) -> Result<()> {
    let compliance = &ctx.accounts.compliance_config;
    let identity_registry = &ctx.accounts.identity_registry;
    let now = Clock::get()?.unix_timestamp;

    require!(!compliance.paused, StoError::TransferPaused);

    let sender_record = &ctx.accounts.sender_holder_record;
    require!(now >= sender_record.locked_until, StoError::TokensLocked);

    let sender_identity = &ctx.accounts.sender_identity;
    require!(
        sender_identity.investor_class >= compliance.min_investor_class,
        StoError::InsufficientInvestorClass
    );
    require!(
        compliance.is_jurisdiction_allowed(sender_identity.jurisdiction),
        StoError::JurisdictionNotAllowed
    );

    validate_claim_with_topic(
        &ctx.accounts.sender_claim,
        &ctx.accounts.sender_identity.key(),
        &identity_registry.required_claim_topics,
        now,
    )?;

    let dest_data = ctx.accounts.destination.try_borrow_data()?;
    let receiver_owner = Pubkey::try_from(&dest_data[32..64]).map_err(|_| StoError::HolderNotRegistered)?;
    drop(dest_data);

    let (expected_receiver_holder_pda, _) = Pubkey::find_program_address(
        &[
            HolderRecord::SEED_PREFIX,
            compliance.key().as_ref(),
            receiver_owner.as_ref(),
        ],
        &compliance::ID,
    );

    require!(
        ctx.accounts.receiver_holder_record.key() == expected_receiver_holder_pda,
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

    let (expected_receiver_identity_pda, _) = Pubkey::find_program_address(
        &[
            Identity::SEED_PREFIX,
            identity_registry.key().as_ref(),
            receiver_owner.as_ref(),
        ],
        &identity_registry::ID,
    );

    require!(
        ctx.accounts.receiver_identity.key() == expected_receiver_identity_pda,
        StoError::IdentityNotVerified
    );
    require!(
        !ctx.accounts.receiver_identity.data_is_empty(),
        StoError::IdentityNotVerified
    );

    let receiver_identity_data = ctx.accounts.receiver_identity.try_borrow_data()?;
    let receiver_investor_class = receiver_identity_data[8 + 32 + 32];
    let receiver_jurisdiction = u16::from_le_bytes([
        receiver_identity_data[8 + 32 + 32 + 1],
        receiver_identity_data[8 + 32 + 32 + 2],
    ]);
    drop(receiver_identity_data);

    require!(
        receiver_investor_class >= compliance.min_investor_class,
        StoError::InsufficientInvestorClass
    );
    require!(
        compliance.is_jurisdiction_allowed(receiver_jurisdiction),
        StoError::JurisdictionNotAllowed
    );

    validate_claim_with_topic(
        &ctx.accounts.receiver_claim,
        &ctx.accounts.receiver_identity.key(),
        &identity_registry.required_claim_topics,
        now,
    )?;

    emit!(TransferHookExecuted {
        mint: ctx.accounts.mint.key(),
        source: ctx.accounts.source.key(),
        destination: ctx.accounts.destination.key(),
        amount,
        timestamp: now,
    });

    Ok(())
}

fn validate_claim_with_topic(
    claim_account: &UncheckedAccount,
    identity_key: &Pubkey,
    required_topics: &[u32],
    now: i64,
) -> Result<()> {
    require!(!claim_account.data_is_empty(), StoError::ClaimExpired);
    require!(claim_account.owner == &identity_registry::ID, StoError::ClaimExpired);

    let claim_data = claim_account.try_borrow_data()?;

    let claim_identity = Pubkey::try_from(&claim_data[8..40]).map_err(|_| StoError::ClaimExpired)?;
    require!(claim_identity == *identity_key, StoError::IdentityWalletMismatch);

    let topic_offset = 8 + 32 + 32;
    let topic = u32::from_le_bytes(
        claim_data[topic_offset..topic_offset + 4]
            .try_into()
            .map_err(|_| StoError::ClaimExpired)?
    );

    require!(
        required_topics.is_empty() || required_topics.contains(&topic),
        StoError::MissingRequiredClaim
    );

    let uri_len_offset = topic_offset + 4 + 32;
    let uri_len = u32::from_le_bytes(
        claim_data[uri_len_offset..uri_len_offset + 4]
            .try_into()
            .map_err(|_| StoError::ClaimExpired)?
    ) as usize;

    let valid_until_offset = uri_len_offset + 4 + uri_len;
    let valid_until_bytes: [u8; 8] = claim_data[valid_until_offset..valid_until_offset + 8]
        .try_into()
        .map_err(|_| StoError::ClaimExpired)?;
    let valid_until = i64::from_le_bytes(valid_until_bytes);
    require!(valid_until > now, StoError::ClaimExpired);

    let revoked_offset = valid_until_offset + 8;
    let revoked = claim_data[revoked_offset] != 0;
    require!(!revoked, StoError::ClaimRevoked);

    Ok(())
}
