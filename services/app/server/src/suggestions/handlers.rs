use super::{
    dto::{AnswerHomeworkQuestionDto, SuggestionsDto},
    service::SuggestionService,
};
use crate::{
    common::extractors::{AuthUser, TenantContext},
    error::AppResult,
    state::AppState,
};
use axum::{Json, extract::State, http::StatusCode};

/// What the overview suggests to the member just now.
#[utoipa::path(
    get,
    path = "/suggestions",
    tag = "suggestions",
    responses((status = 200, body = SuggestionsDto)),
)]
pub async fn get_suggestions(
    State(s): State<AppState>,
    tc: TenantContext,
) -> AppResult<Json<SuggestionsDto>> {
    Ok(Json(
        SuggestionService::from_state(&s).suggestions(&tc).await?,
    ))
}

/// Answers, or dismisses, the question whether a lesson the member had today
/// gave homework.
#[utoipa::path(
    put,
    path = "/suggestions/homework-answer",
    tag = "suggestions",
    request_body = AnswerHomeworkQuestionDto,
    responses((status = 204)),
)]
pub async fn answer_homework_question(
    State(s): State<AppState>,
    tc: TenantContext,
    Json(dto): Json<AnswerHomeworkQuestionDto>,
) -> AppResult<StatusCode> {
    SuggestionService::from_state(&s)
        .answer_homework_question(&tc, dto)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Forgets what suggestions learned about the user in every group, such as
/// questions they keep dismissing.
#[utoipa::path(
    delete,
    path = "/user/suggestions",
    tag = "suggestions",
    responses((status = 204)),
)]
pub async fn reset_suggestions(State(s): State<AppState>, user: AuthUser) -> AppResult<StatusCode> {
    SuggestionService::from_state(&s)
        .reset(user.user_id)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
