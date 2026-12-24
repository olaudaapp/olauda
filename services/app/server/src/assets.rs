//! Files members upload: task attachments, their previews and group pictures.
//!
//! Every file passes through the server, which recognises it by its content,
//! re-encodes images, enforces the size limits and only then stores it in
//! Cloudinary under an ID of its choosing. Each stored file is recorded before
//! it is uploaded and can be put to use once. A sweep deletes recorded files
//! as soon as nothing uses them anymore, so deleting a task, replacing a group
//! picture or abandoning an upload needs no cleanup code of its own. Office
//! documents are converted to PDF in the background, which clients show in
//! their place. Clients load every file through URLs the server signs.

pub mod conversion;
mod draft;
pub mod draft_limits;
pub mod dto;
pub mod file_kind;
pub mod handlers;
pub(crate) mod image;
mod pdf_pages;
pub mod pdf_worker;
mod quota;
pub mod routes;
mod scan;
pub mod service;
pub mod stored_file;
pub mod sweep;
