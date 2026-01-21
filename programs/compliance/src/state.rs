use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct ComplianceConfig {
    pub authority: Pubkey,
    pub token_mint: Pubkey,
    pub max_investors: u32,
    pub current_investors: u32,
    pub lock_up_period: i64,
    pub min_investor_class: u8,
    #[max_len(50)]
    pub allowed_jurisdictions: Vec<u16>,
    pub paused: bool,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct HolderRecord {
    pub compliance_config: Pubkey,
    pub wallet: Pubkey,
    pub acquisition_date: i64,
    pub locked_until: i64,
    pub bump: u8,
}

impl ComplianceConfig {
    pub const SEED_PREFIX: &'static [u8] = b"compliance_config";

    pub fn is_jurisdiction_allowed(&self, jurisdiction: u16) -> bool {
        if self.allowed_jurisdictions.is_empty() {
            return true;
        }
        self.allowed_jurisdictions.contains(&jurisdiction)
    }
}

impl HolderRecord {
    pub const SEED_PREFIX: &'static [u8] = b"holder_record";
}
