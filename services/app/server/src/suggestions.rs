//! What Olauda suggests to a member, learned from the group. For now that is
//! one question: whether a lesson gave homework. Home asks it after the
//! lesson, and the course's next lesson for as long as nobody knows what is
//! due in it. Members' answers and the homework added settle each lesson, and
//! the settled lessons of a course tell whether its teacher usually gives
//! homework, so the question stops where the answer is clear.

pub mod dto;
pub mod estimate;
pub mod handlers;
pub mod member_lessons;
pub mod routes;
pub mod service;
