//! The stored files: task attachments, their previews and the pictures of
//! groups and users.
//!
//! Every file passes through the server, which recognises it by its content,
//! re-encodes images, enforces the size limits and only then stores it in
//! Cloudinary under an ID of its choosing. Each stored file is recorded before
//! it is uploaded and can be put to use once. A sweep deletes recorded files
//! as soon as nothing uses them anymore, so deleting a task, replacing a group
//! picture or abandoning an upload needs no cleanup code of its own. Clients
//! load every file through URLs the server signs.

pub mod dto;
pub mod file_kind;
pub mod image;
mod quota;
pub mod received_file;
pub mod renditions;
pub mod screening;
pub mod service;
pub mod stored_file;
pub mod sweep;
