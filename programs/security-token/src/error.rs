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

    #[msg("Insufficient investor class")]
    InsufficientInvestorClass,

    #[msg("Jurisdiction not allowed")]
    JurisdictionNotAllowed,

    #[msg("Missing permission")]
    MissingPermission,

    #[msg("Max admin roles reached")]
    MaxAdminRolesReached,

    #[msg("Admin role not found")]
    AdminRoleNotFound,

    #[msg("Invalid threshold")]
    InvalidThreshold,

    #[msg("Max signers reached")]
    MaxSignersReached,

    #[msg("Signer not found")]
    SignerNotFound,

    #[msg("Signer already exists")]
    SignerAlreadyExists,

    #[msg("Already approved")]
    AlreadyApproved,

    #[msg("Operation already executed")]
    OperationAlreadyExecuted,

    #[msg("Operation cancelled")]
    OperationCancelled,

    #[msg("Timelock not expired")]
    TimelockNotExpired,

    #[msg("Threshold not met")]
    ThresholdNotMet,

    #[msg("Invalid operation type")]
    InvalidOperationType,

    #[msg("Not a signer")]
    NotASigner,

    #[msg("Missing required claim")]
    MissingRequiredClaim,

    #[msg("Invalid token config")]
    InvalidTokenConfig,
}
