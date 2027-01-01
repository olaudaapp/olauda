//! Files members upload: `assets` stores them, and what happens to one around
//! that is here. Google Gemini screens it if the group lets it, a selection of
//! files is drafted into a task or note, and an attached office document is
//! converted to PDF in the background, which clients show in its place. What
//! Gemini gave no answer for is screened later.

pub mod conversion;
mod draft;
pub mod draft_limits;
pub mod dto;
pub mod handlers;
pub mod late_screening;
mod pdf_pages;
pub mod pdf_worker;
pub mod routes;
mod scan;
mod selection;
pub mod service;
