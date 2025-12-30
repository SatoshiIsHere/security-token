use anchor_lang::prelude::*;

#[error_code]
pub enum IdentityRegistryError {
    #[msg("Issuer not trusted")]
    IssuerNotTrusted,

    #[msg("Claim topic not supported by issuer")]
    ClaimTopicNotSupported,

    #[msg("Unauthorized")]
    Unauthorized,

    #[msg("Claim topic already required")]
    ClaimTopicAlreadyRequired,

    #[msg("Claim topic not required")]
    ClaimTopicNotRequired,

    #[msg("Max claim topics reached")]
    MaxClaimTopicsReached,
}
