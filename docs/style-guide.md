# Olauda Style Guide

How every word a user reads in Olauda is written and stored: the app (`services/app/client/src/i18n/locales/`), the auth client's sign-in pages (`services/auth/client/src/i18n/locales/`), the emails (`services/auth/server/src/common/email/messages.rs`) and the push notifications (`services/app/server/src/push/messages.rs`, with the native apps' notification categories in `services/app/client/android/app/src/main/res/values*/strings.xml`). Read it before adding or changing any of that text. Each client's `src/i18n/locales.test.ts`, the email tests in `services/auth/server/src/common/email/render.rs` and the notification tests in `services/app/server/src/push/messages.rs` enforce what a machine can check; the rest is on you.

## Philosophy

Olauda talks to students about their school day. Its text should feel like a calm, capable classmate, not like a system reporting its state.

1. **Say only what helps.** Every word has to earn its place. If the screen already shows it, don't say it. One sentence beats two; a title beats a sentence.
2. **Use the user's words, not the system's.** Students know tasks, lessons and groups, not requests, tokens or items. Describe what happens to them, never how the software works.
3. **Stay calm.** No jokes, no exclamation marks, no "please", no "Are you sure". A neutral, friendly tone ages well and translates well. The dashboard taglines are the one place for personality.
4. **The interface speaks, not a company.** Olauda never says "we". Write from the user's view or in the passive; name Olauda only when it has to act.
5. **One thing, one name.** A concept has one term in each language and one key in the code. A reader who learns a word once never has to learn it again.
6. **Design text, don't patch it.** Before adding a string, look for the key that already means it. Put new text where its concept lives, shaped like its neighbors. If a rule here doesn't fit, change the guide first, then the text, so the next writer finds the answer.

These follow the [Apple Style Guide](https://help.apple.com/applestyleguide/). When this guide is silent, do what Apple does.

## Wording

### Voice

- Address the user as "you" / "du". German is informal throughout.
- Never "we", "us", "our" / "wir", "uns", "unser". Write around it: "A code was sent to {email}." Name Olauda when it has to be the subject: "Olauda isn’t responding.", "Olauda support reset …".
- Present tense. "The task is permanently deleted.", not "will be deleted".
- English uses contractions: can’t, don’t, you’re.
- Plain verbs: "turn on" / "einschalten", never "enable" / "aktivieren". "Choose … in its menu", not "use". "Enter", not "type". "After", not "once", when it means time.
- Device-neutral verbs ("select" / "auswählen"). When the gesture itself is the point, word the text per input mode as `{ mouse, touch }` ("right-click" / "touch and hold").
- No idioms or slang ("for good", "carry on"), no abbreviations in running text ("e.g.", "etc." / "z. B.", "usw."): write "for example" / "etwa", or end the list.
- Never the system’s words in user text: error, failed, request (as a noun), server, token, item, invalid / Fehler, fehlgeschlagen, Anfrage, Server, Token, ungültig. Superadmin pages may name technical things (server, API, a failed outcome), since their readers run the platform.

### Punctuation and typography

- Sentences end with a period; names don't. Dialog titles end with "?".
- Serial comma in English: "tasks, schedule, and announcements".
- Typographic quotes and apostrophes: “ ” ’ in English, „ “ ’ in German. En dash in ranges (1–10). Ellipsis (…) only for progress ("Saving…").
- No abbreviated units in English ("5 minutes ago", "1 h" only where space is tight). German "Min." and "Std." are fine.

### Capitalization

- **English names are in title case:** page, section, card, dialog and empty-state titles, nav items, tabs, field and setting labels, columns, buttons, menu items, accessibility labels. Lowercase articles, coordinating conjunctions and prepositions of up to four letters unless first or last ("Sign In with Google"); verb particles are capitalized ("Set Up", "Sign Out", "Move Break After Period 3").
- **Everything that says something is in sentence case:** descriptions, hints, placeholders, messages, option values, statuses.
- **German** keeps its normal capitalization. Buttons are infinitives: "Aufgabe löschen".

### Patterns

| Element | Rule | Example |
|---|---|---|
| Page description | A fragment, no period | "Homework, Dalton tasks, and exams" |
| Setting description | What the setting does, present tense | "Shows a line at the current time." |
| Button | Verb plus object, unless the context names the object | "Delete Group" on the page, "Delete" in the group's menu |
| Opening a form for something new | "New <Thing>"; the form submits with "Create", "Add" or "Save" | "New Task" |
| Confirm dialog | Title asks for the action with its object; description gives the consequence; the button repeats the verb | "Delete Task?" / "The task and all its files are permanently deleted." / "Delete" |
| Empty state | A title, plus at most one sentence on how things appear or what to do | "No Tasks" / "Tasks added to the group show up here." |
| Placeholder | An example or a search hint, never the label again | "A101", "Search members" |
| Help popover | About three short sentences per section, only what the screen doesn't say; `<strong>` only for the names of controls | — |
| Status | Short, sentence case, no period | "No internet connection" |

### Messages

Messages are the toasts and inline errors that react to something the user did. One or two short sentences; the second only says what to do next.

- **Errors:** for every failed user action and every load that leaves a view empty; none after a cancel (closed dialog, declined confirm, went back on Google). A specific reason only when the user can act on it (wrong code, name taken, locked, too large); the API names it with a `code`. "Couldn’t save the note." / "Die Notiz konnte nicht gespeichert werden." Field errors say what to do: "Enter a title." / "Gib einen Titel ein."
- **Success:** silent; the changed screen confirms it (deleting, saving, toggling, adding, a copy button turning into a check mark). Toast only when the result is out of sight: off screen (copied to the clipboard, reported, email sent, task added from a form opened outside its list) or the action took the user away (password changed, group or account deleted). A past-tense fact: "Link copied." / "Link kopiert." Never "successfully" / "erfolgreich".
- **Notices** (info, warning): only something unexpected to know or act on: why the user was redirected, an action to repeat, recovery codes running low.

### Emails

Emails follow every rule above. Their text lives in `services/auth/server/src/common/email/messages.rs`, one constructor per email with both languages side by side.

- The subject is a statement in sentence case without a period: "Your password was changed".
- The heading is a name in title case: "Reset Password", "Security Notice".
- Counts get their own sentence per number (none, one, several), because Rust has no plural forms.
- Where a person has to act, name Olauda support or the address: "write to contact@olauda.com".

### Push notifications

Push notifications follow every rule above. The server writes them in the recipient's language (`services/app/server/src/push/messages.rs`, both languages side by side), because the device that shows one cannot reach the app's locale files.

- An announcement is a message from its group: the group's name is the title, the announcement the text.
- A schedule change says in its title what happens to the lesson, as a statement in sentence case without a period ("Mathe fällt aus", "Math is canceled"), and below it the group and when: "10b · Mo., 27.10., 3. Stunde". A moved lesson shows both times with an arrow.
- Subjects, courses and periods read as the app shows them (`courses.subjects.*`, `courses.teacher_titles.*`, `schedule.period`); the tests compare the subjects with the app's locale files. Dates read as `Intl` writes them with a short weekday, day and month ("Mo., 27.10.", "Mon, Oct 27"), from the weekday and month names kept there.
- What a push service shows when the device cannot read a notification is only "New notification" / "Neue Benachrichtigung": it passes Apple unencrypted.
- The Android apps' notification categories are names, in title case: "Announcements", "Schedule Changes".

### Terms

One term per concept, in both languages.

| English | German | Notes |
|---|---|---|
| sign in, sign out, sign up; sign-in (noun) | anmelden, abmelden, registrieren; Anmeldung | |
| account | Konto | |
| group, member | Gruppe, Mitglied | |
| task | Aufgabe | |
| completed | erledigt | The state. The action is "check off" / "abhaken"; not done is "open" / "offen". |
| private task | private Aufgabe | Never "to-do" or "item". |
| homework, exam | Hausaufgabe, Prüfung | |
| subject, course | Fach, Kurs | |
| lesson, period | Stunde | |
| schedule, schedule change | Stundenplan, Planänderung | |
| announcement | Ankündigung | Never "Info". |
| notification | Benachrichtigung | What the device shows. Never "push" alone or "Mitteilung". |
| invite link | Einladungslink | |
| file | Datei | Not "image" when any file type works. |
| date (of a task) | Datum | German never says "fällig". |
| two-factor authentication | Zwei-Faktor-Authentifizierung | |
| recovery code | Wiederherstellungscode | |
| turn on, turn off | einschalten, ausschalten | Never enable, disable. |
| ban, unban | sperren, entsperren | Never "lift ban" / "bannen". |
| mute | stummschalten | |
| delete | löschen | Gone for good. |
| remove | entfernen | Taken out; can come back. |

### Before and after

| Before | After | Why |
|---|---|---|
| Are you sure you want to permanently delete this note? | Delete Note? / The note is permanently deleted. | Ask once, state the consequence |
| If there is an account with this email address, we sent a code to it. | If an account uses this address, a code was sent to it. | No "we" |
| Unser Support hat die Zwei-Faktor-Authentifizierung deines Kontos zurückgesetzt. | Der Olauda-Support hat … | Name Olauda when it acts |
| Die Anmeldung mit Google ist fehlgeschlagen. | Du konntest nicht mit Google angemeldet werden. | No system words |
| Hide completed | Hide Completed | Title case for a name |
| e.g. A101 | A101 | The example is enough |
| You have 1 recovery codes left. | You have one recovery code left. | A sentence per count |
| Undo (Ctrl+Z) | Undo, with platform keycaps in the tooltip | Shortcuts differ per platform |
| Nach dem Datum | Am angegebenen Tag | Say which date, and match what the app does |

## Keys

### Files and tree

- One file per owner and language, `src/i18n/locales/<de|en>/<owner>.json` in each client. The two clients keep separate files: a text both show exists in each, with the same key and wording. The owner is `common`, `shell` or a module, decided like file ownership: a text lives with the concept it names (`courses.subjects.*`, also on the group settings page) and is reused from there. `common` holds only domain-free text (`common.actions.save`, `common.states.loading`).
- Inside a file, nest by concept, never by component or screen position: `groups.members`, `tasks.notes`, `schedule.changes`. A page's node holds its `title` and `description`, which the router, header, sidebar, tab bar, search and not-found page all read.

### Leaves are named by role

| Role | Holds |
|---|---|
| `title` | Names a page, section, card, dialog, menu or empty state |
| `description` | The sentences under a title; a dialog's body |
| `label` | Names a field, setting or region |
| `value` | An option's short name, shown as a setting's current value on the row that opens it |
| `placeholder`, `hint` | Example text in a field; helper text at a field |
| `count` | A plural, with pipes |
| `empty` | An empty state: a string, or `{ title, description }` |
| `help` | An info popover: `{ title, description?, sections: [{ title, description }] }`, rendered by `BaseInfoButton`, or by `BaseHelpSummary` at the top of a settings page, which shows the description with a link to the rest |
| `actions` | Buttons and menu items |
| `fields`, `columns`, `tabs`, `placeholders`, `descriptions` | Collections of the role their name says |
| `options` | Choice values, keyed by the API value |
| `errors`, `success`, `notices` | Messages, each holding only its kind |

- A node is a string while its thing needs one text and becomes an object of role leaves once it needs a second (`fields.title` vs `fields.email.label` + `fields.email.placeholder`).
- A confirm dialog is `confirm_<action>` with `title` and `description`; its button reuses the action (`common.actions.delete`).
- Variants are siblings `<role>_<condition>` (`description_read_only`). Text worded per input mode is `{ mouse, touch }`.

### Names

- English snake_case that says what the text means, not where it sits. No role inside a name (`_title`, `_label`, `_button`, `_text`, `_modal`, `_placeholder`), no step numbers, no component names.
- Actions are `<verb>[_<object>]` and share the name with their messages: `actions.delete_course`, `errors.delete_course`, `success.delete_course`.
- Input problems are `<field>_<problem>` (`title_missing`, `title_too_long`); API reasons and notices name the condition (`name_taken`, `locked`, `already_member`). No `_failed` / `_error` suffixes.
- Keys taken from API values keep the API's spelling, even in kebab-case or camelCase.

### One key per meaning

Reuse a key wherever the words mean the same (`tasks.count`, `groups.members.count`). Add a key when the same words mean something else (`tasks.filters.archive` is a filter, `tasks.actions.archive` a menu item). Messages sit in their module's top-level `errors`, `success` or `notices`; only `admin` nests them per area.

### In code

- Write keys out in full so a search finds them; no key prefixes in constants. Only an enum value from data may be interpolated, as whole segments (`` t(`tasks.sections.${kind}`) ``), and each value needs its key.
- Plurals: `t(key, n)` with `{count}` in the text.
- Dates, times and relative times come from `Intl` (`formatDate`), never from a translation.
- Markup goes through `<i18n-t>` slots. Help texts are the only place with `<strong>`.

## Checklist for new text

1. Search the locales for a key that already means it. Reuse it if the meaning is the same.
2. Pick the owner file and the concept node; name the leaf by its role.
3. Write English and German together, following the wording rules and the terms table.
4. Run `pnpm vitest run src/i18n/locales.test.ts` in the client you changed (and `cargo test common::email` in `services/auth/server` for emails).
5. If something here didn't fit, update this guide in the same change.
