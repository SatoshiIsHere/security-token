use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct SecurityTokenConfig {
    pub authority: Pubkey,
    pub mint: Pubkey,
    pub total_supply: u64,
    pub is_controllable: bool,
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
}

impl Document {
    pub const SEED_PREFIX: &'static [u8] = b"document";
}
