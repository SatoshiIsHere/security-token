use anchor_lang::prelude::*;

pub mod error;
pub mod events;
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

    pub fn add_admin(
        ctx: Context<ManageAdmin>,
        admin_wallet: Pubkey,
        permissions: u64,
    ) -> Result<()> {
        instructions::add_admin(ctx, admin_wallet, permissions)
    }

    pub fn remove_admin(ctx: Context<ManageAdmin>, admin_wallet: Pubkey) -> Result<()> {
        instructions::remove_admin(ctx, admin_wallet)
    }

    pub fn update_admin_permissions(
        ctx: Context<ManageAdmin>,
        admin_wallet: Pubkey,
        new_permissions: u64,
    ) -> Result<()> {
        instructions::update_admin_permissions(ctx, admin_wallet, new_permissions)
    }

    pub fn initialize_multisig(
        ctx: Context<InitializeMultiSig>,
        signers: Vec<Pubkey>,
        threshold: u8,
    ) -> Result<()> {
        instructions::initialize_multisig(ctx, signers, threshold)
    }

    pub fn add_multisig_signer(
        ctx: Context<ManageMultiSig>,
        new_signer: Pubkey,
    ) -> Result<()> {
        instructions::add_multisig_signer(ctx, new_signer)
    }

    pub fn remove_multisig_signer(
        ctx: Context<ManageMultiSig>,
        signer_to_remove: Pubkey,
    ) -> Result<()> {
        instructions::remove_multisig_signer(ctx, signer_to_remove)
    }

    pub fn update_multisig_threshold(
        ctx: Context<ManageMultiSig>,
        new_threshold: u8,
    ) -> Result<()> {
        instructions::update_multisig_threshold(ctx, new_threshold)
    }

    pub fn propose_operation(
        ctx: Context<ProposeOperation>,
        operation_type: u8,
        timelock_seconds: i64,
        amount: u64,
    ) -> Result<()> {
        instructions::propose_operation(ctx, operation_type, timelock_seconds, amount)
    }

    pub fn approve_operation(ctx: Context<ApproveOperation>) -> Result<()> {
        instructions::approve_operation(ctx)
    }

    pub fn execute_operation(ctx: Context<ExecuteOperation>) -> Result<()> {
        instructions::execute_operation(ctx)
    }

    pub fn cancel_operation(ctx: Context<CancelOperation>) -> Result<()> {
        instructions::cancel_operation(ctx)
    }
}
