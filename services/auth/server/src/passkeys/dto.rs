pub use crate::common::account::{
    FinishRegistrationDto, PasskeyChallengeDto, PasskeyList, PasskeyRegistrationDto,
    PasskeySummary, RenamePasskeyDto,
};
use serde::Deserialize;
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;
use webauthn_rs::prelude::PublicKeyCredential;

#[derive(Debug, Deserialize, Validate, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct SignInDto {
    pub challenge_id: Uuid,
    #[schema(value_type = Value)]
    pub credential: PublicKeyCredential,
}
