use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Default)]
pub enum InvestorType {
    #[default]
    NonAccredited,
    Accredited,
    VerifiedAccredited,
    QualifiedPurchaser,
}

#[account]
#[derive(InitSpace)]
pub struct IdentityRegistry {
    pub authority: Pubkey,
    pub token_mint: Pubkey,
    #[max_len(20)]
    pub required_claim_topics: Vec<u32>,
    pub identity_count: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct TrustedIssuer {
    pub registry: Pubkey,
    pub issuer: Pubkey,
    #[max_len(20)]
    pub claim_topics: Vec<u32>,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Identity {
    pub registry: Pubkey,
    pub wallet: Pubkey,
    pub investor_type: InvestorType,
    pub is_verified: bool,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Claim {
    pub identity: Pubkey,
    pub issuer: Pubkey,
    pub topic: u32,
    pub data_hash: [u8; 32],
    #[max_len(200)]
    pub uri: String,
    pub valid_until: i64,
    pub revoked: bool,
    pub bump: u8,
}

impl IdentityRegistry {
    pub const SEED_PREFIX: &'static [u8] = b"identity_registry";
}

impl TrustedIssuer {
    pub const SEED_PREFIX: &'static [u8] = b"trusted_issuer";
}

impl Identity {
    pub const SEED_PREFIX: &'static [u8] = b"identity";
}

impl Claim {
    pub const SEED_PREFIX: &'static [u8] = b"claim";
}
