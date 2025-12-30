use anchor_lang::prelude::*;

pub mod error;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("DszKwoJfQc4ewco5JhozmGPttffnfjGsxNwSutbMjWGT");

#[program]
pub mod security_token {
    use super::*;

    pub fn initialize_security_token(ctx: Context<InitializeSecurityToken>) -> Result<()> {
        instructions::initialize_security_token(ctx)
    }

    pub fn initialize_extra_account_meta_list(
        ctx: Context<InitializeExtraAccountMetaList>,
    ) -> Result<()> {
        instructions::initialize_extra_account_meta_list(ctx)
    }

    pub fn transfer_hook(ctx: Context<TransferHook>, amount: u64) -> Result<()> {
        instructions::transfer_hook(ctx, amount)
    }

    pub fn fallback<'info>(
        program_id: &Pubkey,
        accounts: &'info [AccountInfo<'info>],
        data: &[u8],
    ) -> Result<()> {
        let instruction = spl_transfer_hook_interface::instruction::TransferHookInstruction::unpack(data)?;

        match instruction {
            spl_transfer_hook_interface::instruction::TransferHookInstruction::Execute { amount } => {
                let amount_bytes = amount.to_le_bytes();
                __private::__global::transfer_hook(program_id, accounts, &amount_bytes)
            }
            _ => Err(ProgramError::InvalidInstructionData.into()),
        }
    }

    pub fn add_document(
        ctx: Context<AddDocument>,
        name: [u8; 32],
        uri: String,
        document_hash: [u8; 32],
    ) -> Result<()> {
        instructions::add_document(ctx, name, uri, document_hash)
    }

    pub fn remove_document(ctx: Context<RemoveDocument>) -> Result<()> {
        instructions::remove_document(ctx)
    }

    pub fn mint_security_token(
        ctx: Context<MintSecurityToken>,
        amount: u64,
    ) -> Result<()> {
        instructions::mint_security_token(ctx, amount)
    }

    pub fn burn_security_token(
        ctx: Context<BurnSecurityToken>,
        amount: u64,
    ) -> Result<()> {
        instructions::burn_security_token(ctx, amount)
    }

    pub fn forced_transfer(
        ctx: Context<ForcedTransfer>,
        amount: u64,
    ) -> Result<()> {
        instructions::forced_transfer(ctx, amount)
    }

    pub fn forced_burn(
        ctx: Context<ForcedBurn>,
        amount: u64,
    ) -> Result<()> {
        instructions::forced_burn(ctx, amount)
    }

    pub fn recovery_address(ctx: Context<RecoveryAddress>) -> Result<()> {
        instructions::recovery_address(ctx)
    }

    pub fn update_interest_rate(ctx: Context<UpdateInterestRate>, new_rate: i16) -> Result<()> {
        instructions::update_interest_rate(ctx, new_rate)
    }

    pub fn thaw_token_account(ctx: Context<ThawTokenAccount>) -> Result<()> {
        instructions::thaw_token_account(ctx)
    }

    pub fn freeze_token_account(ctx: Context<FreezeTokenAccount>) -> Result<()> {
        instructions::freeze_token_account(ctx)
    }
}
