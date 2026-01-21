use anchor_lang::prelude::*;

#[event]
pub struct TokenMinted {
    pub mint: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct TokenBurned {
    pub mint: Pubkey,
    pub source: Pubkey,
    pub amount: u64,
    pub burner: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ForcedTransferExecuted {
    pub mint: Pubkey,
    pub source: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ForcedBurnExecuted {
    pub mint: Pubkey,
    pub source: Pubkey,
    pub amount: u64,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct TokenAccountFrozen {
    pub mint: Pubkey,
    pub token_account: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct TokenAccountThawed {
    pub mint: Pubkey,
    pub token_account: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct RecoveryExecuted {
    pub mint: Pubkey,
    pub lost_wallet: Pubkey,
    pub new_wallet: Pubkey,
    pub amount: u64,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct InterestRateUpdated {
    pub mint: Pubkey,
    pub old_rate: i16,
    pub new_rate: i16,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AdminAdded {
    pub token_config: Pubkey,
    pub admin: Pubkey,
    pub permissions: u64,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AdminRemoved {
    pub token_config: Pubkey,
    pub admin: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AdminPermissionsUpdated {
    pub token_config: Pubkey,
    pub admin: Pubkey,
    pub old_permissions: u64,
    pub new_permissions: u64,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct DocumentAdded {
    pub token_config: Pubkey,
    pub name: [u8; 32],
    pub uri: String,
    pub document_hash: [u8; 32],
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct DocumentRemoved {
    pub token_config: Pubkey,
    pub name: [u8; 32],
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct MultiSigInitialized {
    pub token_config: Pubkey,
    pub signers: Vec<Pubkey>,
    pub threshold: u8,
    pub timestamp: i64,
}

#[event]
pub struct MultiSigSignerAdded {
    pub token_config: Pubkey,
    pub signer: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct MultiSigSignerRemoved {
    pub token_config: Pubkey,
    pub signer: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct MultiSigThresholdUpdated {
    pub token_config: Pubkey,
    pub old_threshold: u8,
    pub new_threshold: u8,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct OperationProposed {
    pub token_config: Pubkey,
    pub operation_id: Pubkey,
    pub operation_type: u8,
    pub proposer: Pubkey,
    pub execute_after: i64,
    pub amount: u64,
    pub source: Pubkey,
    pub destination: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct OperationApproved {
    pub operation_id: Pubkey,
    pub approver: Pubkey,
    pub approval_count: u8,
    pub threshold: u8,
    pub timestamp: i64,
}

#[event]
pub struct OperationExecuted {
    pub operation_id: Pubkey,
    pub executor: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct OperationCancelled {
    pub operation_id: Pubkey,
    pub canceller: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct TransferHookExecuted {
    pub mint: Pubkey,
    pub source: Pubkey,
    pub destination: Pubkey,
    pub amount: u64,
    pub timestamp: i64,
}
