//! Applies the database's migrations when the server starts.

use anyhow::Context;
use sqlx::PgPool;
use tracing::{info, warn};

/// Brings the database up to date. One that is ahead, as after rolling back to
/// an earlier release, is used as it is: refusing to start would turn every
/// rollback past a migration into an outage. That works because a migration
/// leaves the release before it working, which the tests below hold new ones
/// to.
pub async fn run(db: &PgPool) -> anyhow::Result<()> {
    let mut migrator = sqlx::migrate!("../db/migrations");
    migrator.set_ignore_missing(true);
    migrator.run(db).await.context("Failed to run migrations")?;

    let known: Vec<i64> = migrator.iter().map(|migration| migration.version).collect();
    let ahead = sqlx::query_scalar!(
        r#"SELECT version FROM _sqlx_migrations WHERE version <> ALL($1) ORDER BY version"#,
        &known
    )
    .fetch_all(db)
    .await
    .context("Failed to read the applied migrations")?;
    if ahead.is_empty() {
        info!("The database is up to date.");
    } else {
        warn!("The database is ahead of this release, by the migrations {ahead:?}");
    }
    Ok(())
}

/// Holds new migrations to two steps: one release stops using something, a
/// later one removes it. See AGENTS.md.
#[cfg(test)]
mod tests {
    use std::{fs, path::Path};

    const DIRECTORY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../db/migrations");
    /// Earlier ones are applied everywhere and can't be changed any more.
    const FIRST_CHECKED: u32 = 136;
    /// Starts the comment that says why a migration is safe all the same.
    const REASON: &str = "-- Rollback: ";

    #[test]
    fn new_migrations_leave_the_release_before_them_working() {
        for entry in fs::read_dir(Path::new(DIRECTORY)).expect("the migrations") {
            let path = entry.expect("a migration").path();
            let name = path.file_name().unwrap_or_default().to_string_lossy();
            let number: u32 = name[..4].parse().expect("a migration starts with a number");
            let sql = fs::read_to_string(&path).expect("a readable migration");
            if number < FIRST_CHECKED || sql.contains(REASON) {
                continue;
            }
            let problems = problems(&sql);
            assert!(
                problems.is_empty(),
                "{name} breaks the release before it, so nobody could roll back to that one: \
                 {problems:?}. Stop using it in one release and remove it in the next, then say \
                 so in a comment: \"{REASON}nothing has used it since <commit>.\""
            );
        }
    }

    #[test]
    fn finds_what_the_release_before_would_miss() {
        for sql in [
            "ALTER TABLE public.notes DROP COLUMN topic;",
            "ALTER TABLE notes ADD COLUMN a int, DROP topic;",
            "DROP TABLE IF EXISTS notes;",
            "DROP FUNCTION f(uuid);",
            "ALTER TABLE notes RENAME COLUMN topic TO title;",
            "ALTER TABLE notes RENAME TO entries;",
            "ALTER TABLE notes ALTER COLUMN topic TYPE int USING topic::int;",
            "ALTER TABLE notes ALTER topic SET NOT NULL;",
            "ALTER TABLE notes ADD COLUMN a numeric(4, 2) NOT NULL, ADD b int DEFAULT 1;",
        ] {
            assert_eq!(problems(sql).len(), 1, "{sql}");
        }
    }

    #[test]
    fn allows_what_the_release_before_never_notices() {
        for sql in [
            "ALTER TABLE notes ADD COLUMN a int NOT NULL DEFAULT 1, ADD COLUMN b text;",
            "ALTER TABLE notes ADD CONSTRAINT c CHECK (topic IS NOT NULL);",
            "ALTER TABLE notes DROP CONSTRAINT c, ALTER COLUMN topic DROP NOT NULL;",
            "ALTER TABLE notes RENAME CONSTRAINT c TO d; DROP INDEX i; DROP TRIGGER t ON notes;",
            "CREATE TABLE a (b int NOT NULL); -- DROP TABLE notes;",
            "DROP FUNCTION f(uuid); CREATE FUNCTION f(uuid) RETURNS int AS $$ SELECT 1 $$;",
            "CREATE OR REPLACE FUNCTION f() AS $body$ BEGIN DROP TABLE x; END $body$;",
            "COMMENT ON TABLE notes IS 'it''s; DROP TABLE notes;';",
        ] {
            assert_eq!(problems(sql), Vec::<String>::new(), "{sql}");
        }
    }

    /// What in `sql` a server that doesn't know the migration would trip over.
    fn problems(sql: &str) -> Vec<String> {
        let statements = statements(sql);
        let created = |kind: &str, name: &str| {
            statements.iter().any(|statement| {
                statement.first().is_some_and(|word| word == "create")
                    && statement
                        .windows(2)
                        .any(|pair| pair[0] == kind && pair[1] == name)
            })
        };
        statements
            .iter()
            .filter(|statement| {
                let words: Vec<&str> = statement.iter().map(String::as_str).collect();
                match words.as_slice() {
                    [
                        "drop",
                        kind @ ("table" | "view" | "function" | "type"),
                        rest @ ..,
                    ] => {
                        let name = rest.iter().find(|word| !["if", "exists"].contains(word));
                        !name.is_some_and(|name| created(kind, name))
                    }
                    ["alter", "table", actions @ ..] => changes_columns(actions),
                    ["alter", "view" | "function" | "type", rest @ ..] => rest.contains(&"rename"),
                    _ => false,
                }
            })
            .map(|statement| statement.join(" "))
            .collect()
    }

    /// Whether an `ALTER TABLE` takes something away or asks for more than the
    /// release before gives.
    fn changes_columns(words: &[&str]) -> bool {
        let mut depth = 0;
        let actions = words.split(|word| {
            depth += i32::from(*word == "(") - i32::from(*word == ")");
            depth == 0 && *word == ","
        });
        actions.into_iter().any(|action| {
            let has = |sequence: &[&str]| {
                action
                    .windows(sequence.len())
                    .any(|words| words == sequence)
            };
            let after = |keyword: &str| {
                let at = action.iter().position(|word| *word == keyword)?;
                action.get(at + 1).copied()
            };
            if has(&["alter", "column"]) || after("alter").is_some() {
                return after("type").is_some() || has(&["set", "not", "null"]);
            }
            if let Some(added) = after("add") {
                let is_rule = [
                    "constraint",
                    "check",
                    "unique",
                    "primary",
                    "foreign",
                    "exclude",
                ]
                .contains(&added);
                let is_filled = has(&["default"]) || has(&["generated"]);
                return !is_rule && has(&["not", "null"]) && !is_filled;
            }
            after("drop").is_some_and(|dropped| dropped != "constraint")
                || after("rename").is_some_and(|renamed| renamed != "constraint")
        })
    }

    /// The words of each statement in lower case, without comments, texts and
    /// the bodies of functions.
    fn statements(sql: &str) -> Vec<Vec<String>> {
        let mut statements = vec![Vec::new()];
        let mut rest = sql;
        while let Some(next) = rest.chars().next() {
            let skip_past = |opening: usize, closing: &str| {
                rest[opening..]
                    .find(closing)
                    .map_or(rest.len(), |at| opening + at + closing.len())
            };
            let is_word = |c: char| c.is_alphanumeric() || "_.\"".contains(c);
            let taken = match next {
                '-' if rest.starts_with("--") => skip_past(2, "\n"),
                '/' if rest.starts_with("/*") => skip_past(2, "*/"),
                // A doubled quote inside reads as two texts side by side.
                '\'' => skip_past(1, "'"),
                '$' => {
                    let tag = &rest[..skip_past(1, "$")];
                    skip_past(tag.len(), tag)
                }
                ';' => {
                    statements.push(Vec::new());
                    1
                }
                c if is_word(c) => rest.find(|c| !is_word(c)).unwrap_or(rest.len()),
                c => c.len_utf8(),
            };
            if is_word(next) || "(),".contains(next) {
                let word = rest[..taken].to_lowercase().replace('"', "");
                let word = word.strip_prefix("public.").unwrap_or(&word).to_owned();
                if let Some(statement) = statements.last_mut() {
                    statement.push(word);
                }
            }
            rest = &rest[taken..];
        }
        statements
    }
}
