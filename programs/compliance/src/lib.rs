use anchor_lang::prelude::*;

pub mod error;
pub mod instructions;
pub mod state;

use instructions::*;

declare_id!("5y96P6o2zUcfgcAxKfZtu4n94bbHtBqPrvWoGBYnF2Qu");

#[program]
pub mod compliance {
    use super::*;

    pub fn initialize_compliance(
        ctx: Context<InitializeCompliance>,
        max_investors: u32,
        lock_up_period: i64,
        min_investor_class: u8,
        allowed_jurisdictions: Vec<u16>,
    ) -> Result<()> {
        instructions::initialize_compliance(ctx, max_investors, lock_up_period, min_investor_class, allowed_jurisdictions)
    }

    pub fn register_holder(ctx: Context<RegisterHolder>) -> Result<()> {
        instructions::register_holder(ctx)
    }

    pub fn pause_transfers(ctx: Context<UpdateCompliance>) -> Result<()> {
        instructions::pause_transfers(ctx)
    }

    pub fn unpause_transfers(ctx: Context<UpdateCompliance>) -> Result<()> {
        instructions::unpause_transfers(ctx)
    }
}
