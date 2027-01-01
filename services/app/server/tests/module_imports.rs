//! Holds the modules to importing each other in one direction only (see
//! AGENTS.md): in a circle, none of them can be understood or changed alone.

use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::Path,
};

const SOURCES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src");
/// What holds the modules together, so it may know them and they it.
const FRAME: [&str; 6] = ["api", "common", "config", "error", "main", "state"];

/// Each module with those it imports and the files that do.
type Imports = BTreeMap<String, BTreeMap<String, BTreeSet<String>>>;

#[test]
fn modules_never_import_each_other_in_a_circle() {
    let mut imports = Imports::new();
    read_folder(Path::new(SOURCES), &mut imports);
    assert!(imports.len() > FRAME.len(), "found no modules");

    if let Some(circle) = circle(&imports) {
        let steps: Vec<String> = circle
            .windows(2)
            .map(|step| {
                format!(
                    "{} → {} in {:?}",
                    step[0], step[1], imports[&step[0]][&step[1]]
                )
            })
            .collect();
        panic!(
            "These modules import each other in a circle. Move what joins them into the one \
             above, or into one of its own:\n{}",
            steps.join("\n")
        );
    }
}

#[test]
fn reads_every_form_of_import() {
    let source = "
        use crate::{
            assets::{dto::A, service::{B, C}},
            common::text, // crate::ignored
            items,
        };
        use crate::push::spawn;
        fn f() { crate::user::service::g(); }
    ";
    let found = imported(source);
    assert_eq!(
        found.iter().map(String::as_str).collect::<Vec<_>>(),
        ["assets", "common", "items", "push", "user"]
    );
}

#[test]
fn finds_a_circle_through_several_modules() {
    let imports: Imports = [("a", "b"), ("b", "c"), ("c", "b"), ("d", "a")]
        .into_iter()
        .map(|(from, to)| (from.to_owned(), [(to.to_owned(), BTreeSet::new())].into()))
        .collect();
    assert_eq!(
        circle(&imports),
        Some(["b", "c", "b"].map(str::to_owned).to_vec())
    );
}

fn read_folder(folder: &Path, imports: &mut Imports) {
    for entry in fs::read_dir(folder).expect("a folder of sources") {
        let path = entry.expect("a source").path();
        if path.is_dir() {
            read_folder(&path, imports);
            continue;
        }
        let file = path.strip_prefix(SOURCES).expect("a file in src");
        let first = file.iter().next().unwrap_or_default().to_string_lossy();
        let module = first.trim_end_matches(".rs");
        if FRAME.contains(&module) {
            continue;
        }
        let source = fs::read_to_string(&path).expect("a readable source");
        let imported_here = imports.entry(module.to_owned()).or_default();
        for other in imported(&source) {
            if other != module && !FRAME.contains(&other.as_str()) {
                imported_here
                    .entry(other)
                    .or_default()
                    .insert(file.display().to_string());
            }
        }
    }
}

/// The modules named by `crate::module` and `use crate::{module::…, …}`.
fn imported(source: &str) -> BTreeSet<String> {
    let code: String = source
        .lines()
        .map(|line| line.split("//").next().unwrap_or_default())
        .collect::<Vec<_>>()
        .join("\n");
    let name = |text: &str| -> String {
        text.trim_start()
            .chars()
            .take_while(|c| c.is_ascii_lowercase() || *c == '_')
            .collect()
    };

    let mut found = BTreeSet::new();
    for (at, prefix) in code.match_indices("crate::") {
        let rest = &code[at + prefix.len()..];
        let Some(list) = rest.strip_prefix('{') else {
            found.insert(name(rest));
            continue;
        };
        let mut depth = 1;
        let mut starts_entry = true;
        for (at, c) in list.char_indices() {
            if starts_entry && depth == 1 && !c.is_whitespace() {
                found.insert(name(&list[at..]));
                starts_entry = false;
            }
            match c {
                '{' => depth += 1,
                '}' => depth -= 1,
                ',' if depth == 1 => starts_entry = true,
                _ => {}
            }
            if depth == 0 {
                break;
            }
        }
    }
    found.remove("");
    found
}

/// Modules that lead back to the first of them, if any do.
fn circle(imports: &Imports) -> Option<Vec<String>> {
    fn follow(
        imports: &Imports,
        path: &mut Vec<String>,
        done: &mut BTreeSet<String>,
    ) -> Option<Vec<String>> {
        let module = path.last()?.clone();
        for next in imports.get(&module).into_iter().flat_map(BTreeMap::keys) {
            path.push(next.clone());
            if let Some(start) = path[..path.len() - 1].iter().position(|m| m == next) {
                return Some(path[start..].to_vec());
            }
            if !done.contains(next)
                && let Some(circle) = follow(imports, path, done)
            {
                return Some(circle);
            }
            path.pop();
        }
        done.insert(module);
        None
    }

    let mut done = BTreeSet::new();
    imports
        .keys()
        .find_map(|module| follow(imports, &mut vec![module.clone()], &mut done))
}
