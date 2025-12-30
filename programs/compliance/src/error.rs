use anchor_lang::prelude::*;

#[error_code]
pub enum ComplianceError {
    #[msg("Unauthorized")]
    Unauthorized,

    #[msg("Max investors reached")]
    MaxInvestorsReached,
}
