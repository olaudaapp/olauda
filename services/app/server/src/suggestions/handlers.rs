use super::{
    dto::{
        AnswerHomeworkQuestionDto, GivenHomeworkDto, GivenHomeworkQuery, LessonHomeworkDto,
        LessonHomeworkQuery, RecapDaysDto, SuggestionsDto,
    },
    service::SuggestionService,
};
use crate::{
    common::validated_json::ValidatedJson,
    error::AppResult,
    identity::extractors::{AuthUser, TenantContext},
    state::AppState,
};
use axum::{
    Json,
    extract::{Query, State},
    http::StatusCode,
};

/// What home suggests to the member just now.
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

/// What is known about the homework due in one of the member's lessons, and
/// the question to a member who can tell.
#[utoipa::path(
    get,
    path = "/suggestions/lesson-homework",
    tag = "suggestions",
    params(LessonHomeworkQuery),
    responses((status = 200, body = LessonHomeworkDto)),
)]
pub async fn get_lesson_homework(
    State(s): State<AppState>,
    tc: TenantContext,
    Query(query): Query<LessonHomeworkQuery>,
) -> AppResult<Json<LessonHomeworkDto>> {
    Ok(Json(
        SuggestionService::from_state(&s)
            .lesson_homework(&tc, query)
            .await?,
    ))
}

/// Answers, or dismisses, the question whether a lesson the member had gave
/// homework.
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

/// Which of the member's lessons on past days gave homework and which gave
/// none. Leaves out those the group's answers don't make clear.
#[utoipa::path(
    get,
    path = "/suggestions/given-homework",
    tag = "suggestions",
    params(GivenHomeworkQuery),
    responses((status = 200, body = Vec<GivenHomeworkDto>)),
)]
pub async fn get_given_homework(
    State(s): State<AppState>,
    tc: TenantContext,
    Query(query): Query<GivenHomeworkQuery>,
) -> AppResult<Json<Vec<GivenHomeworkDto>>> {
    Ok(Json(
        SuggestionService::from_state(&s)
            .given_homework(&tc, query)
            .await?,
    ))
}

/// Stops asking the member about the homework of days they missed, once they
/// catch up on them with the recap.
#[utoipa::path(
    put,
    path = "/suggestions/recap-days",
    tag = "suggestions",
    request_body = RecapDaysDto,
    responses((status = 204)),
)]
pub async fn recap_days(
    State(s): State<AppState>,
    tc: TenantContext,
    ValidatedJson(dto): ValidatedJson<RecapDaysDto>,
) -> AppResult<StatusCode> {
    SuggestionService::from_state(&s)
        .recap_days(&tc, dto)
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
