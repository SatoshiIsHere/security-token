use anchor_lang::prelude::*;

#[error_code]
pub enum StoError {
    #[msg("Unauthorized")]
    Unauthorized,

    #[msg("Identity not verified")]
    IdentityNotVerified,

    #[msg("Identity wallet mismatch")]
    IdentityWalletMismatch,

    #[msg("Transfer paused")]
    TransferPaused,

    #[msg("Claim expired")]
    ClaimExpired,

    #[msg("Claim revoked")]
    ClaimRevoked,

    #[msg("Token not controllable")]
    TokenNotControllable,

    #[msg("Arithmetic overflow")]
    ArithmeticOverflow,

    #[msg("Tokens are still locked")]
    TokensLocked,

    #[msg("Holder not registered")]
    HolderNotRegistered,

    #[msg("Accredited investors only")]
    AccreditedOnly,
}
