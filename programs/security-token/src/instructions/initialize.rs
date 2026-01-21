use anchor_lang::prelude::*;
use anchor_spl::token_interface::{Mint, TokenInterface};
use spl_tlv_account_resolution::{
    account::ExtraAccountMeta,
    seeds::Seed,
    state::ExtraAccountMetaList,
};
use crate::state::SecurityTokenConfig;
use compliance::state::{ComplianceConfig, HolderRecord};
use identity_registry::state::{IdentityRegistry, Identity, Claim};

mod transfer_hook_accounts {
    pub const MINT: u8 = 1;
    pub const DESTINATION: u8 = 2;
    pub const OWNER: u8 = 3;
    pub const COMPLIANCE_PROGRAM: u8 = 6;
    pub const COMPLIANCE_CONFIG: u8 = 7;
    pub const IDENTITY_REGISTRY_PROGRAM: u8 = 10;
    pub const IDENTITY_REGISTRY: u8 = 11;
    pub const SENDER_IDENTITY: u8 = 12;

    pub mod token_account_data {
        pub const OWNER_OFFSET: u8 = 32;
        pub const PUBKEY_LEN: u8 = 32;
    }
}

#[derive(Accounts)]
pub struct InitializeSecurityToken<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + SecurityTokenConfig::INIT_SPACE,
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    #[account(
        mut,
        mint::token_program = token_program,
    )]
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        seeds = [ComplianceConfig::SEED_PREFIX, mint.key().as_ref()],
        seeds::program = compliance::ID,
        bump,
    )]
    pub compliance_config: Account<'info, ComplianceConfig>,

    pub token_program: Interface<'info, TokenInterface>,
    pub system_program: Program<'info, System>,
}

pub fn initialize_security_token(ctx: Context<InitializeSecurityToken>) -> Result<()> {
    let config = &mut ctx.accounts.token_config;
    config.authority = ctx.accounts.authority.key();
    config.mint = ctx.accounts.mint.key();
    config.total_supply = 0;
    config.is_controllable = true;
    config.admin_roles = Vec::new();
    config.bump = ctx.bumps.token_config;

    Ok(())
}

#[derive(Accounts)]
pub struct InitializeExtraAccountMetaList<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    /// CHECK: ExtraAccountMetaList, validated by seed
    #[account(
        mut,
        seeds = [b"extra-account-metas", mint.key().as_ref()],
        bump
    )]
    pub extra_account_meta_list: UncheckedAccount<'info>,

    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        seeds = [SecurityTokenConfig::SEED_PREFIX, mint.key().as_ref()],
        bump = token_config.bump
    )]
    pub token_config: Account<'info, SecurityTokenConfig>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_extra_account_meta_list(ctx: Context<InitializeExtraAccountMetaList>) -> Result<()> {
    use transfer_hook_accounts::*;

    let extra_account_metas = vec![
        ExtraAccountMeta::new_with_seeds(
            &[
                Seed::Literal {
                    bytes: SecurityTokenConfig::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: MINT },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_with_pubkey(&compliance::ID, false, false)?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            COMPLIANCE_PROGRAM,
            &[
                Seed::Literal {
                    bytes: ComplianceConfig::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: MINT },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            COMPLIANCE_PROGRAM,
            &[
                Seed::Literal {
                    bytes: HolderRecord::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: COMPLIANCE_CONFIG },
                Seed::AccountKey { index: OWNER },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            COMPLIANCE_PROGRAM,
            &[
                Seed::Literal {
                    bytes: HolderRecord::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: COMPLIANCE_CONFIG },
                Seed::AccountData {
                    account_index: DESTINATION,
                    data_index: token_account_data::OWNER_OFFSET,
                    length: token_account_data::PUBKEY_LEN,
                },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_with_pubkey(&identity_registry::ID, false, false)?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            IDENTITY_REGISTRY_PROGRAM,
            &[
                Seed::Literal {
                    bytes: IdentityRegistry::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: MINT },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            IDENTITY_REGISTRY_PROGRAM,
            &[
                Seed::Literal {
                    bytes: Identity::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: IDENTITY_REGISTRY },
                Seed::AccountKey { index: OWNER },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            IDENTITY_REGISTRY_PROGRAM,
            &[
                Seed::Literal {
                    bytes: Claim::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: SENDER_IDENTITY },
                Seed::Literal {
                    bytes: 1u32.to_le_bytes().to_vec(),
                },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            IDENTITY_REGISTRY_PROGRAM,
            &[
                Seed::Literal {
                    bytes: Identity::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: IDENTITY_REGISTRY },
                Seed::AccountData {
                    account_index: DESTINATION,
                    data_index: token_account_data::OWNER_OFFSET,
                    length: token_account_data::PUBKEY_LEN,
                },
            ],
            false,
            false,
        )?,
        ExtraAccountMeta::new_external_pda_with_seeds(
            IDENTITY_REGISTRY_PROGRAM,
            &[
                Seed::Literal {
                    bytes: Claim::SEED_PREFIX.to_vec(),
                },
                Seed::AccountKey { index: 14 },
                Seed::Literal {
                    bytes: 1u32.to_le_bytes().to_vec(),
                },
            ],
            false,
            false,
        )?,
    ];

    let account_size = ExtraAccountMetaList::size_of(extra_account_metas.len())?;
    let lamports = Rent::get()?.minimum_balance(account_size);

    let mint_key = ctx.accounts.mint.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        b"extra-account-metas",
        mint_key.as_ref(),
        &[ctx.bumps.extra_account_meta_list],
    ]];

    anchor_lang::system_program::create_account(
        CpiContext::new_with_signer(
            ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::CreateAccount {
                from: ctx.accounts.payer.to_account_info(),
                to: ctx.accounts.extra_account_meta_list.to_account_info(),
            },
            signer_seeds,
        ),
        lamports,
        account_size as u64,
        &crate::ID,
    )?;

    ExtraAccountMetaList::init::<spl_transfer_hook_interface::instruction::ExecuteInstruction>(
        &mut ctx.accounts.extra_account_meta_list.try_borrow_mut_data()?,
        &extra_account_metas,
    )?;

    Ok(())
}
