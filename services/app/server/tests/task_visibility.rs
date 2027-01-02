//! Holds every query on tasks to saying who may see them. Private tasks lie in
//! the same table as the group's, so one query that forgets `visible_to` shows
//! them to everyone.

use std::{collections::BTreeMap, fs, path::Path};

const SOURCES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src");

/// The queries that leave it out on purpose: in which file, how many, and why
/// none of them shows a task to someone who may not see it.
const BLIND: [(&str, usize, &str); 9] = [
    (
        "assets/screening.rs",
        1,
        "reads a file's group, for its settings",
    ),
    ("data_export/service.rs", 1, "reads what the member created"),
    (
        "items/service.rs",
        4,
        "writes tasks the caller has just created or locked",
    ),
    (
        "items/solution.rs",
        3,
        "locks and writes, by the ids it is given",
    ),
    (
        "items/subject.rs",
        1,
        "renames the subject of every task alike",
    ),
    (
        "reports/service.rs",
        1,
        "only tells superadmins whether it is gone",
    ),
    (
        "shares/service.rs",
        3,
        "no link leads to a private task (trg_items_private_ends_shares)",
    ),
    ("super_admin/service.rs", 3, "only counts"),
    (
        "uploads/conversion.rs",
        1,
        "has the task checked again, which shows it to nobody",
    ),
];

#[test]
fn every_query_on_tasks_says_who_may_see_them() {
    let mut blind = BTreeMap::new();
    let mut seeing = 0;
    read_folder(Path::new(SOURCES), &mut |file, source| {
        let (with, without): (Vec<_>, Vec<_>) = task_queries(source)
            .into_iter()
            .partition(|query| query.contains("visible_to"));
        seeing += with.len();
        if !without.is_empty() {
            blind.insert(file, without.len());
        }
    });
    assert!(seeing > 0, "found no queries on tasks");

    let expected: BTreeMap<String, usize> = BLIND
        .iter()
        .map(|(file, queries, _)| ((*file).to_owned(), *queries))
        .collect();
    assert_eq!(
        blind, expected,
        "A query on `items` leaves out `visible_to`, so it also finds other members' private \
         tasks. Add `visible_to IS NULL` for what the whole group gets to see, or `(visible_to IS \
         NULL OR visible_to = …)` for one member. Count it in `BLIND` only if it shows nobody \
         anything."
    );
}

#[test]
fn finds_every_way_to_reach_the_table() {
    let source = r###"
        sqlx::query!(r#"SELECT 1 FROM items WHERE id = $1"#);
        sqlx::query!(r#"SELECT 1 FROM notes n
                        JOIN items i ON true"#);
        sqlx::query!(r#"UPDATE items SET title = $1"#);
        sqlx::query!(r#"INSERT INTO items (title) VALUES ($1)"#);
        sqlx::query!(r#"SELECT 1 FROM item_attachments"#);
        sqlx::query!(r#"SELECT n FROM (SELECT 1 AS n) items"#);
        // FROM items, but in a comment
    "###;
    assert_eq!(task_queries(source).len(), 4);
}

/// The raw strings that name the table, which is how every query is written.
fn task_queries(source: &str) -> Vec<&str> {
    source
        .split("r#\"")
        .skip(1)
        .filter_map(|rest| rest.split("\"#").next())
        .filter(|query| {
            let words: Vec<&str> = query
                .split(|c: char| !(c.is_alphanumeric() || c == '_'))
                .filter(|word| !word.is_empty())
                .collect();
            words.windows(2).any(|pair| {
                ["FROM", "JOIN", "UPDATE", "INTO"].contains(&pair[0]) && pair[1] == "items"
            })
        })
        .collect()
}

fn read_folder(folder: &Path, read: &mut impl FnMut(String, &str)) {
    for entry in fs::read_dir(folder).expect("a folder of sources") {
        let path = entry.expect("a source").path();
        if path.is_dir() {
            read_folder(&path, read);
            continue;
        }
        let file = path.strip_prefix(SOURCES).expect("a file in src");
        let file = file.to_string_lossy().replace('\\', "/");
        read(file, &fs::read_to_string(&path).expect("readable source"));
    }
}
