//! What the overview suggests to a member, learned from the group. For now
//! that is one question: after a lesson, whether it gave homework. Members'
//! answers and the homework added settle each lesson, and the settled lessons
//! of a course tell whether its teacher usually gives homework, so the
//! question stops where the answer is clear.

pub mod dto;
pub mod estimate;
pub mod handlers;
pub mod member_lessons;
pub mod routes;
pub mod service;
