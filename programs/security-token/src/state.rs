use anchor_lang::prelude::*;

pub mod permissions {
    pub const MINT: u64 = 1 << 0;
    pub const BURN: u64 = 1 << 1;
    pub const FREEZE: u64 = 1 << 2;
    pub const THAW: u64 = 1 << 3;
    pub const FORCED_TRANSFER: u64 = 1 << 4;
    pub const RECOVERY: u64 = 1 << 5;
    pub const UPDATE_INTEREST: u64 = 1 << 6;
    pub const MANAGE_DOCUMENTS: u64 = 1 << 7;
    pub const MANAGE_ADMINS: u64 = 1 << 8;
    pub const MANAGE_MULTISIG: u64 = 1 << 9;

    pub const ALL: u64 = u64::MAX;
}

pub mod operation_type {
    pub const FORCED_TRANSFER: u8 = 1;
    pub const FORCED_BURN: u8 = 2;
    pub const RECOVERY: u8 = 3;
    pub const UPDATE_AUTHORITY: u8 = 4;
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, PartialEq)]
pub struct MultiSigSigner {
    pub pubkey: Pubkey,
    pub has_signed: bool,
}

#[account]
#[derive(InitSpace)]
pub struct MultiSigConfig {
    pub token_config: Pubkey,
    #[max_len(10)]
    pub signers: Vec<MultiSigSigner>,
    pub threshold: u8,
    pub proposal_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct PendingOperation {
    pub token_config: Pubkey,
    pub operation_type: u8,
    pub proposer: Pubkey,
    pub created_at: i64,
    pub execute_after: i64,
    pub executed: bool,
    pub cancelled: bool,
    #[max_len(10)]
    pub approvals: Vec<Pubkey>,
    pub amount: u64,
    pub source: Pubkey,
    pub destination: Pubkey,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct AdminRole {
    pub wallet: Pubkey,
    pub permissions: u64,
    pub active: bool,
}

#[account]
#[derive(InitSpace)]
pub struct SecurityTokenConfig {
    pub authority: Pubkey,
    pub mint: Pubkey,
    pub total_supply: u64,
    pub is_controllable: bool,
    #[max_len(10)]
    pub admin_roles: Vec<AdminRole>,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Document {
    pub token_config: Pubkey,
    pub name: [u8; 32],
    #[max_len(200)]
    pub uri: String,
    pub document_hash: [u8; 32],
    pub updated_at: i64,
    pub bump: u8,
}

impl SecurityTokenConfig {
    pub const SEED_PREFIX: &'static [u8] = b"security_token_config";

    pub fn has_permission(&self, wallet: &Pubkey, permission: u64) -> bool {
        if *wallet == self.authority {
            return true;
        }

        for admin in &self.admin_roles {
            if admin.wallet == *wallet && admin.active && (admin.permissions & permission) != 0 {
                return true;
            }
        }
        false
    }

    pub fn is_authority_or_admin(&self, wallet: &Pubkey) -> bool {
        if *wallet == self.authority {
            return true;
        }

        for admin in &self.admin_roles {
            if admin.wallet == *wallet && admin.active {
                return true;
            }
        }
        false
    }
}

impl Document {
    pub const SEED_PREFIX: &'static [u8] = b"document";
}

impl MultiSigConfig {
    pub const SEED_PREFIX: &'static [u8] = b"multisig_config";

    pub fn is_signer(&self, pubkey: &Pubkey) -> bool {
        self.signers.iter().any(|s| s.pubkey == *pubkey)
    }

    pub fn approval_count(&self, operation: &PendingOperation) -> usize {
        operation.approvals.len()
    }

    pub fn has_reached_threshold(&self, operation: &PendingOperation) -> bool {
        operation.approvals.len() >= self.threshold as usize
    }
}

impl PendingOperation {
    pub const SEED_PREFIX: &'static [u8] = b"pending_operation";

    pub fn has_approved(&self, pubkey: &Pubkey) -> bool {
        self.approvals.iter().any(|p| p == pubkey)
    }

    pub fn can_execute(&self, now: i64) -> bool {
        !self.executed && !self.cancelled && now >= self.execute_after
    }
}
