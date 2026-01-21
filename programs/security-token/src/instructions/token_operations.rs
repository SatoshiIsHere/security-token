use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenAccount, TokenInterface, MintTo, Burn, TransferChecked, ThawAccount};
use anchor_spl::token_2022;
use crate::state::{SecurityTokenConfig, AdminRole, permissions};
use crate::error::StoError;
use crate::events::*;
use identity_registry::state::{IdentityRegistry, Identity, Claim};
use compliance::state::{ComplianceConfig, HolderRecord};

#[derive(Accounts)]
pub struct MintSecurityToken<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        mint::authority = token_config,
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub destination: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn mint_security_token(ctx: Context<MintSecurityToken>, amount: u64) -> Result<()> {
    let config = &mut ctx.accounts.token_config;

    require!(
        config.has_permission(&ctx.accounts.authority.key(), permissions::MINT),
        StoError::MissingPermission
    );

    config.total_supply = config
        .total_supply
        .checked_add(amount)
        .ok_or(StoError::ArithmeticOverflow)?;

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    token_2022::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.destination.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    emit!(TokenMinted {
        mint: ctx.accounts.mint.key(),
        destination: ctx.accounts.destination.key(),
        amount,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct BurnSecurityToken<'info> {
    #[account(mut)]
    pub holder: Signer<'info>,

    #[account(
        mut,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = holder,
        token::token_program = token_program,
    )]
    pub source: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn burn_security_token(ctx: Context<BurnSecurityToken>, amount: u64) -> Result<()> {
    let config = &mut ctx.accounts.token_config;
    config.total_supply = config
        .total_supply
        .checked_sub(amount)
        .ok_or(StoError::ArithmeticOverflow)?;

    token_2022::burn(
        CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.mint.to_account_info(),
                from: ctx.accounts.source.to_account_info(),
                authority: ctx.accounts.holder.to_account_info(),
            },
        ),
        amount,
    )?;

    emit!(TokenBurned {
        mint: ctx.accounts.mint.key(),
        source: ctx.accounts.source.key(),
        amount,
        burner: ctx.accounts.holder.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct ForcedTransfer<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        constraint = token_config.is_controllable @ StoError::TokenNotControllable,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub source: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub destination: InterfaceAccount<'info, TokenAccount>,

    #[account(
        seeds = [ComplianceConfig::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = compliance::ID,
        bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    #[account(
        constraint = receiver_holder_record.compliance_config == compliance_config.key(),
        constraint = receiver_holder_record.wallet == destination.owner @ StoError::HolderNotRegistered,
        seeds = [HolderRecord::SEED_PREFIX, compliance_config.key().as_ref(), destination.owner.as_ref()],
        seeds::program = compliance::ID,
        bump = receiver_holder_record.bump
    )]
    pub receiver_holder_record: Account<'info, HolderRecord>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn forced_transfer(ctx: Context<ForcedTransfer>, amount: u64) -> Result<()> {
    require!(
        ctx.accounts.token_config.has_permission(&ctx.accounts.authority.key(), permissions::FORCED_TRANSFER),
        StoError::MissingPermission
    );

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    token_2022::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            TransferChecked {
                from: ctx.accounts.source.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.destination.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
        ctx.accounts.mint.decimals,
    )?;

    emit!(ForcedTransferExecuted {
        mint: ctx.accounts.mint.key(),
        source: ctx.accounts.source.key(),
        destination: ctx.accounts.destination.key(),
        amount,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct ForcedBurn<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        constraint = token_config.is_controllable @ StoError::TokenNotControllable,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub source: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn forced_burn(ctx: Context<ForcedBurn>, amount: u64) -> Result<()> {
    require!(
        ctx.accounts.token_config.has_permission(&ctx.accounts.authority.key(), permissions::BURN),
        StoError::MissingPermission
    );

    let config = &mut ctx.accounts.token_config;
    config.total_supply = config
        .total_supply
        .checked_sub(amount)
        .ok_or(StoError::ArithmeticOverflow)?;

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    token_2022::burn(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.mint.to_account_info(),
                from: ctx.accounts.source.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    emit!(ForcedBurnExecuted {
        mint: ctx.accounts.mint.key(),
        source: ctx.accounts.source.key(),
        amount,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct RecoveryAddress<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        constraint = token_config.is_controllable @ StoError::TokenNotControllable,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub lost_wallet_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub new_wallet_token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        seeds = [ComplianceConfig::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = compliance::ID,
        bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    #[account(
        constraint = new_holder_record.compliance_config == compliance_config.key(),
        constraint = new_holder_record.wallet == new_wallet_token_account.owner @ StoError::HolderNotRegistered,
        seeds = [HolderRecord::SEED_PREFIX, compliance_config.key().as_ref(), new_wallet_token_account.owner.as_ref()],
        seeds::program = compliance::ID,
        bump = new_holder_record.bump
    )]
    pub new_holder_record: Account<'info, HolderRecord>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn recovery_address(ctx: Context<RecoveryAddress>) -> Result<()> {
    require!(
        ctx.accounts.token_config.has_permission(&ctx.accounts.authority.key(), permissions::RECOVERY),
        StoError::MissingPermission
    );

    let amount = ctx.accounts.lost_wallet_token_account.amount;

    if amount == 0 {
        return Ok(());
    }

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    token_2022::burn(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Burn {
                mint: ctx.accounts.mint.to_account_info(),
                from: ctx.accounts.lost_wallet_token_account.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    token_2022::mint_to(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.new_wallet_token_account.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    emit!(RecoveryExecuted {
        mint: ctx.accounts.mint.key(),
        lost_wallet: ctx.accounts.lost_wallet_token_account.owner,
        new_wallet: ctx.accounts.new_wallet_token_account.owner,
        amount,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct ThawTokenAccount<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub token_account: InterfaceAccount<'info, TokenAccount>,

    #[account(
        seeds = [IdentityRegistry::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = identity_registry::ID,
        bump
    )]
    pub identity_registry: Account<'info, IdentityRegistry>,

    #[account(
        constraint = identity.wallet == token_account.owner @ StoError::IdentityWalletMismatch,
        constraint = identity.is_verified @ StoError::IdentityNotVerified,
        seeds = [Identity::SEED_PREFIX, identity_registry.key().as_ref(), token_account.owner.as_ref()],
        seeds::program = identity_registry::ID,
        bump = identity.bump,
    )]
    pub identity: Account<'info, Identity>,

    #[account(
        constraint = !claim.revoked @ StoError::ClaimRevoked,
        seeds = [Claim::SEED_PREFIX, identity.key().as_ref(), &(1u32).to_le_bytes()],
        seeds::program = identity_registry::ID,
        bump = claim.bump,
    )]
    pub claim: Account<'info, Claim>,

    #[account(
        seeds = [ComplianceConfig::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = compliance::ID,
        bump
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    #[account(
        constraint = holder_record.compliance_config == compliance_config.key(),
        constraint = holder_record.wallet == token_account.owner @ StoError::HolderNotRegistered,
        seeds = [HolderRecord::SEED_PREFIX, compliance_config.key().as_ref(), token_account.owner.as_ref()],
        seeds::program = compliance::ID,
        bump = holder_record.bump
    )]
    pub holder_record: Account<'info, HolderRecord>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn thaw_token_account(ctx: Context<ThawTokenAccount>) -> Result<()> {
    require!(
        ctx.accounts.token_config.has_permission(&ctx.accounts.authority.key(), permissions::THAW),
        StoError::MissingPermission
    );

    let claim = &ctx.accounts.claim;
    let compliance_config = &ctx.accounts.compliance_config;
    let identity = &ctx.accounts.identity;
    let now = Clock::get()?.unix_timestamp;

    if claim.valid_until > 0 {
        require!(claim.valid_until > now, StoError::ClaimExpired);
    }

    require!(
        identity.investor_class >= compliance_config.min_investor_class,
        StoError::InsufficientInvestorClass
    );

    require!(
        compliance_config.is_jurisdiction_allowed(identity.jurisdiction),
        StoError::JurisdictionNotAllowed
    );

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    token_2022::thaw_account(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            ThawAccount {
                account: ctx.accounts.token_account.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
    )?;

    emit!(TokenAccountThawed {
        mint: ctx.accounts.mint.key(),
        token_account: ctx.accounts.token_account.key(),
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct FreezeTokenAccount<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        mut,
        token::mint = mint,
        token::token_program = token_program,
    )]
    pub token_account: InterfaceAccount<'info, TokenAccount>,

    pub token_program: Interface<'info, TokenInterface>,
}

pub fn freeze_token_account(ctx: Context<FreezeTokenAccount>) -> Result<()> {
    require!(
        ctx.accounts.token_config.has_permission(&ctx.accounts.authority.key(), permissions::FREEZE),
        StoError::MissingPermission
    );

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        SecurityTokenConfig::SEED_PREFIX,
        mint_key.as_ref(),
        &[ctx.accounts.token_config.bump],
    ]];

    token_2022::freeze_account(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            anchor_spl::token_interface::FreezeAccount {
                account: ctx.accounts.token_account.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                authority: ctx.accounts.token_config.to_account_info(),
            },
            signer_seeds,
        ),
    )?;

    emit!(TokenAccountFrozen {
        mint: ctx.accounts.mint.key(),
        token_account: ctx.accounts.token_account.key(),
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct ManageAdmin<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    pub mint: InterfaceAccount<'info, Mint>,
}

pub fn add_admin(ctx: Context<ManageAdmin>, admin_wallet: Pubkey, admin_permissions: u64) -> Result<()> {
    let config = &mut ctx.accounts.token_config;

    require!(
        config.has_permission(&ctx.accounts.authority.key(), permissions::MANAGE_ADMINS),
        StoError::MissingPermission
    );

    require!(config.admin_roles.len() < 10, StoError::MaxAdminRolesReached);

    for admin in &config.admin_roles {
        if admin.wallet == admin_wallet {
            return Err(StoError::MaxAdminRolesReached.into());
        }
    }

    config.admin_roles.push(AdminRole {
        wallet: admin_wallet,
        permissions: admin_permissions,
        active: true,
    });

    emit!(AdminAdded {
        token_config: ctx.accounts.token_config.key(),
        admin: admin_wallet,
        permissions: admin_permissions,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn remove_admin(ctx: Context<ManageAdmin>, admin_wallet: Pubkey) -> Result<()> {
    let config = &mut ctx.accounts.token_config;

    require!(
        config.has_permission(&ctx.accounts.authority.key(), permissions::MANAGE_ADMINS),
        StoError::MissingPermission
    );

    let mut found = false;
    for admin in &mut config.admin_roles {
        if admin.wallet == admin_wallet {
            admin.active = false;
            found = true;
            break;
        }
    }

    require!(found, StoError::AdminRoleNotFound);

    emit!(AdminRemoved {
        token_config: ctx.accounts.token_config.key(),
        admin: admin_wallet,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}

pub fn update_admin_permissions(ctx: Context<ManageAdmin>, admin_wallet: Pubkey, new_permissions: u64) -> Result<()> {
    let config = &mut ctx.accounts.token_config;

    require!(
        config.has_permission(&ctx.accounts.authority.key(), permissions::MANAGE_ADMINS),
        StoError::MissingPermission
    );

    let mut found = false;
    let mut old_permissions = 0u64;
    for admin in &mut config.admin_roles {
        if admin.wallet == admin_wallet && admin.active {
            old_permissions = admin.permissions;
            admin.permissions = new_permissions;
            found = true;
            break;
        }
    }

    require!(found, StoError::AdminRoleNotFound);

    emit!(AdminPermissionsUpdated {
        token_config: ctx.accounts.token_config.key(),
        admin: admin_wallet,
        old_permissions,
        new_permissions,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    Ok(())
}
