//! Editing a group's schedule: its timetables with their lessons, its subjects
//! and courses, the changes of single weeks, and reading a timetable off a
//! picture. `schedule` only reads them, so what depends on a schedule (tasks,
//! notes, notifications) can use it, while an edit can reach all of that.

pub mod dto;
pub mod handlers;
mod import;
mod lesson_plan;
pub mod limits;
pub mod routes;
pub mod service;
mod subjects;
