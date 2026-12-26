# Olauda Style Guide

How every word a user reads in Olauda is written and stored: the app (`services/app/client/src/i18n/locales/`), the auth client's sign-in pages (`services/auth/client/src/i18n/locales/`) and the emails (`services/auth/server/src/common/email/messages.rs`). Read it before adding or changing any of that text. Each client's `src/i18n/locales.test.ts` and the email tests in `services/auth/server/src/common/email/render.rs` enforce what a machine can check; the rest is on you.

## Philosophy

Olauda talks to students about their school day. Its text should feel like a calm, capable classmate, not like a system reporting its state.

1. **Say only what helps.** Every word has to earn its place. If the screen already shows it, don't say it. One sentence beats two; a title beats a sentence.
2. **Use the user's words, not the system's.** Students know tasks, lessons and groups, not requests, tokens or items. Describe what happens to them, never how the software works.
3. **Stay calm.** No jokes, no exclamation marks, no "please", no "Are you sure". A neutral, friendly tone ages well and translates well. Home’s greetings and taglines are the one place for personality (see [Home greetings](#home-greetings)).
4. **The interface speaks, not a company.** Olauda never says "we". Write from the user's view or in the passive; name Olauda only when it has to act.
5. **One thing, one name.** A concept has one term in each language and one key in the code. A reader who learns a word once never has to learn it again.
6. **Design text, don't patch it.** Before adding a string, look for the key that already means it. Put new text where its concept lives, shaped like its neighbors. If a rule here doesn't fit, change the guide first, then the text, so the next writer finds the answer.

These follow the [Apple Style Guide](https://help.apple.com/applestyleguide/). When this guide is silent, do what Apple does.

## Wording

### Voice

- Address the user informally throughout: "you" (English), "du" (German), "tú" (Peruvian Spanish), "sen" (Turkish), "tu" (French). Never formal "Sie", "usted", "siz", or "vous". Spanish uses Peruvian / Latin American phrasing and simple preterite ("agregaste", "expiró", "leí"), not Peninsular Spanish ("añadiste", "ha caducado", "he leído").
- Never "we", "us", "our" / "wir", "uns", "unser" / "nosotros", "nos", "nuestro" / "biz", "bizim" / "nous", "notre", "nos". Write around it in the passive or impersonal ("A code was sent to {email}.", "Se envió un código a {email}.", "{email} adresine bir kod gönderildi.", "Un code a été envoyé à {email}."). Name Olauda when it has to be the subject: "Olauda isn’t responding.", "Olauda support reset …".
- Present tense for facts and results (Turkish aorist): "The task is permanently deleted." / "La tarea se elimina de forma permanente." / "Görev kalıcı olarak silinir." / "La tâche est définitivement supprimée.", not future tense ("will be deleted") in English, German, Spanish, and French. Turkish warnings about what will happen to the user’s data use the future, which is the natural form there: "Görev ve tüm dosyaları kalıcı olarak silinecek." / "Hiçbir şey silinmeyecek."
- English uses contractions: can’t, don’t, you’re.
- Plain verbs, following Apple’s UI conventions per language: "turn on / turn off" (never "enable / disable"), "einschalten / ausschalten" (never "aktivieren / deaktivieren"), "açmak / kapatmak" (never "etkinleştirmek / devre dışı bırakmak"); Spanish uses "activar / desactivar" (never "habilitar / deshabilitar") and French uses "activer / désactiver". "Choose … in its menu", not "use". "Enter" ("eingeben" / "ingresar" / "girmek" / "entrer"), not keyboard-specific "type" ("teclear", "taper"). "After", not "once", when it means time.
- Device-neutral verbs: "select" / "auswählen" / "seleccionar" / "seçmek" / "sélectionner" (never click/tap verbs such as "click", "tap", "klicken", "tippen", "hacer clic", "pulsar", "presionar", "tocar", "tıklamak", "dokunmak", "cliquer", "appuyer", "toucher"). When the gesture itself is the point, word the text per input mode as `{ mouse, touch }` ("right-click" / "touch and hold").
- No "please" ("bitte", "por favor", "lütfen", "s’il te plaît", "veuillez"), no "Are you sure" ("Bist du sicher", "¿Estás seguro?", "Emin misin?", "Es-tu sûr ?"), and no exclamation marks ("!", "¡").
- No idioms or slang ("for good", "carry on"), no abbreviations in running text ("e.g.", "etc." / "z. B.", "usw." / "p. ej.", "etc." / "ör.", "vb.", "vs." / "p. ex.", "par ex.", "etc."): write "for example" / "etwa" / "por ejemplo" / "örneğin" / "par exemple", or end the list.
- Never the system’s words in user text: error, failed, request (as a noun), server, token, item, invalid — German: Fehler, fehlgeschlagen, Anfrage, Server, Token, ungültig; Spanish: error, fallido/falló, solicitud, servidor, token, elemento, inválido; Turkish: hata, başarısız, istek, sunucu, belirteç/token, öğe/öge, geçersiz; French: erreur, échoué/échec, requête, serveur, jeton/token, élément, invalide. ("Valid" / "gültig" / "válido" / "geçerli" / "valide" is fine.) Superadmin pages may name technical things (server, API, a failed outcome), since their readers run the platform.

### Punctuation and typography

- Sentences end with a period; names don't. Dialog titles ask with "?" — Spanish opens every question with "¿" ("¿Eliminar tarea?").
- Serial comma in English only ("tasks, schedule, and announcements"). German, Spanish, Turkish, and French omit it before the final conjunction.
- Typographic apostrophe (’ U+2019) in every language, never ASCII `'` (including French elisions like "l’", "d’" and Turkish suffixes like "Olauda’nın", "Google’a").
- Typographic quotes: “ ” in English, Spanish, and Turkish; „ “ in German; « … » in French (non-breaking space U+00A0 inside).
- French puts a non-breaking space (U+00A0) before "?", ":", and ";" ("Supprimer la tâche ?", "Encore ouvert : {subjects}"), except in URLs and clock times.
- En dash in ranges (1–10). Ellipsis (…) only for progress (`common.states.*`, e.g. "Saving…", "Guardando…", "Kaydediliyor…", "Enregistrement…"), never "...".
- No dots (· or •) between details, neither in a text nor in the code that joins them. Say it in words ("Upheld on {date}"), put a comma ("Chemistry, Homework"), or give each detail an element of its own, set apart by space, weight or color. A bullet only marks an item of a list.
- Abbreviated units only where space is tight (schedule durations, compact timers, admin ranges): English "min", "h", "s" ("5 minutes ago" in running text); German "Min.", "Std.", "s"; Spanish and French "min", "h", "s" (no period); Turkish "dk.", "sa.", "sn.". Spell out units in running text.

### Capitalization

- **English names are in title case:** page, section, card, dialog and empty-state titles, nav items, tabs, field and setting labels, columns, buttons, menu items, accessibility labels. Lowercase articles, coordinating conjunctions and prepositions of up to four letters unless first or last ("Sign In with Google"); verb particles are capitalized ("Set Up", "Sign Out", "Move Break After Period 3").
- **Everything that says something is in sentence case:** descriptions, hints, placeholders, messages, option values, statuses.
- **German** keeps its normal capitalization. Buttons are infinitives: "Aufgabe löschen".
- **Spanish, Turkish, and French** use sentence case for UI names, titles, labels, tabs, buttons, and menu items (capitalize only the first word and proper nouns like Olauda, Google, Dalton, Abitur):
  - **Spanish** buttons are infinitives ("Eliminar tarea", "Guardar"), or short nouns where idiomatic ("Nueva tarea", "Listo"). Confirm dialogs use "¿…?": "¿Eliminar tarea?".
  - **Turkish** buttons use the informal singular (`sen`) imperative ("Görevi sil", "Kaydet", "Tekrar dene"), or short nouns where idiomatic ("Yeni görev", "İptal", "Bitti"). Confirm dialogs ask passively: "Görev silinsin mi?".
  - **French** buttons are infinitives ("Supprimer la tâche", "Enregistrer"), or short nouns where idiomatic ("Nouvelle tâche", "Terminé"). Confirm dialogs keep the non-breaking space before "?": "Supprimer la tâche ?".

### Patterns

| Element | Rule | Example |
|---|---|---|
| Page description | A fragment, no period | "Assignments and exams" |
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

- **Errors:** for every failed user action and every load that leaves a view empty; none after a cancel (closed dialog, declined confirm, went back on Google). A specific reason only when the user can act on it (wrong code, name taken, locked, too large); the API names it with a `code`. "Couldn’t save the note." / "Die Notiz konnte nicht gespeichert werden." / "No se pudo guardar el apunte." / "Not kaydedilemedi." / "Impossible d’enregistrer la note." Field errors say what to do: "Enter a title." / "Gib einen Titel ein." / "Ingresa un título." / "Bir başlık gir." / "Entre un titre."
- **Success:** silent; the changed screen confirms it (deleting, saving, toggling, adding, a copy button turning into a check mark). Toast only when the result is out of sight: off screen (copied to the clipboard, reported, email sent, task added from a form opened outside its list) or the action took the user away (password changed, group or account deleted). A past-tense fact: "Link copied." / "Link kopiert." / "Enlace copiado." / "Bağlantı kopyalandı." / "Lien copié." Never "successfully" / "erfolgreich" / "con éxito" / "başarıyla" / "avec succès".
- **Notices** (info): only something unexpected to know or act on: why the user was redirected, an action to repeat, recovery codes running low.

### Home greetings

The headline on a group’s home page (`home.greetings`) is picked at random from the group that fits the moment, such as a break, the evening before an exam or the holidays. It says something plain or jokes like a classmate; everything below it stays calm.

- True in every situation its group covers. No weekday, no “tomorrow” and no “today” unless the group guarantees it.
- Short enough for two lines on a phone, in sentence case, without a final period or an exclamation mark.
- On the student’s side: never about grades, laziness or failing, and around an exam it calms down instead of pushing.
- Nothing a teacher or a poster could say, so no slogans and no advice to get work done, and nothing with a second meaning: read each line alone, without its moment.
- As many lines in every language, each written for that language instead of translated word for word.
- Only the values its group has: `{count}` days until school in the holidays, `{time}` when the break or free period ends, `{subject}` of the exam.

The taglines (`home.taglines`) are quotes and in-jokes, picked by hand. They mix in at every moment, how often depends on how much the moment has to say (`OWN_LINE_SHARE`), and only they show during a lesson, where home cannot know why someone looks at it. Until an exam of the day is over there is no headline at all, so the exam comes first.

The prompt to invite others (`home.invite.titles`) picks its title the same way, by the same rules, for whoever is alone in their group. Its lines are titles, so English writes them in title case. Only the `regular` ones speak of a class and the `abitur` ones of a grade (Jahrgang), worded so that nobody takes it for a mark; `any` fits both.

### Emails

Emails follow every rule above. Their text lives in `services/auth/server/src/common/email/messages.rs`, one constructor per email covering every supported language.

- The subject is a statement in sentence case without a period: "Your password was changed" / "Dein Passwort wurde geändert" / "Se cambió tu contraseña" / "Şifren değiştirildi" / "Ton mot de passe a été modifié".
- The heading of an email with a code is a name: title case in English ("Reset Password"), normal capitalization in German ("Passwort zurücksetzen"), and sentence case in Spanish ("Restablecer contraseña"), Turkish ("Şifreyi sıfırla"), and French ("Réinitialiser le mot de passe"). A security notice has no name of its own: its heading is its subject, so the email opens with what happened.
- Every email ends with advice for a reader who did not cause it: a question, and what to do then ("Wasn’t you?" / "Reset your password, …"). They stand on two lines, so the answer has to make sense as a sentence of its own.
- Counts get their own sentence per number (none, one, several), because Rust has no plural forms — for example, remaining recovery codes:
  - EN: "You have no recovery codes left." / "You have one recovery code left." / "You have {remaining} recovery codes left."
  - DE: "Du hast keine Wiederherstellungscodes mehr." / "Dir bleibt noch ein Wiederherstellungscode." / "Dir bleiben noch {remaining} Wiederherstellungscodes."
  - ES: "No te quedan códigos de recuperación." / "Te queda un código de recuperación." / "Te quedan {remaining} códigos de recuperación."
  - TR: "Hiç kurtarma kodun kalmadı." / "Bir kurtarma kodun kaldı." / "{remaining} kurtarma kodun kaldı."
  - FR: "Il ne te reste plus aucun code de récupération." / "Il te reste un code de récupération." / "Il te reste {remaining} codes de récupération."
- Where a person has to act, name Olauda support ("Olauda support" / "Der Olauda-Support" / "El soporte de Olauda" / "Olauda desteği" / "L’assistance Olauda") or the address ("write to contact@olauda.com").

### Terms

One term per concept, in every language.

| English | German | Spanish | Turkish | French | Notes |
|---|---|---|---|---|---|
| sign in, sign out, sign up; sign-in (noun) | anmelden, abmelden, registrieren; Anmeldung | iniciar sesión, cerrar sesión, registrarse; inicio de sesión | oturum açmak, oturumu kapatmak, kaydolmak; oturum açma | se connecter, se déconnecter, s’inscrire; connexion | |
| account | Konto | cuenta | hesap | compte | |
| group, member | Gruppe, Mitglied | grupo, miembro | grup, üye | groupe, membre | |
| home | Start | inicio | ana sayfa | accueil | A group’s start page: the day at a glance. Never “dashboard” / “panel” / “pano” / “tableau de bord” or “overview” / “Übersicht” / “resumen” / “özet” / “résumé”. |
| task | Aufgabe | tarea | görev | tâche | Umbrella for assignments and exams. |
| completed | erledigt | completada | tamamlandı | terminée | The state. Action (“check off”): abhaken / marcar como completada / işaretlemek / cocher. Not done (“open”): offen / pendiente / bekleyen / à faire. |
| assignment, exam | Auftrag, Prüfung | trabajo, examen | ödev, sınav | devoir, examen | Homework is a subtype of assignment: Hausaufgabe / deberes / ev ödevi / devoir à la maison. |
| category, type (of a task) | Kategorie, Typ | categoría, tipo | kategori, tür | catégorie, type | The category is assignment or exam; the type narrows it down, such as homework or a test. Never “tag” / “etiqueta” / “etiket” / “étiquette”. |
| note | Notiz | apunte | not | note | What was covered in class, kept in the group’s notes by course. |
| remark | Anmerkung | observación | ek açıklama | remarque | A moderator’s addition to a task; never “note” / “Notiz” / “apunte” / “not” / “note”. |
| topic | Thema | tema | konu | thème | A unit of a course that notes are gathered under. |
| subject, course | Fach, Kurs | materia, curso | ders, kurs | matière, cours | |
| lesson, period | Stunde | clase, hora | ders saati | heure de cours, heure | Keep distinct from subject (`ders`) and course (`cours`). |
| schedule, schedule change | Stundenplan, Planänderung | horario, cambio de horario | ders programı, program değişikliği | emploi du temps, changement d’horaire | Short tab labels: Plan / Horario / Program / Horaire. |
| school day | Schultag | día de clases | okul günü | jour de cours | A weekday the group has school on. |
| day off, holiday | freier Tag, Feiertag or Ferien | día libre, feriado or vacaciones | tatil günü, resmi tatil or okul tatili | jour de congé, jour férié or vacances | A day off is one the group adds itself; holidays come with its region. Together, “Days Off”. |
| announcement | Ankündigung | anuncio | duyuru | annonce | Never “Info” / “aviso” / “bilgi” / “info”. |
| invite link | Einladungslink | enlace de invitación | davet bağlantısı | lien d’invitation | Works for one person. |
| group link | Gruppenlink | enlace del grupo | grup bağlantısı | lien de groupe | The one invite link everyone in a group can join with. |
| file | Datei | archivo | dosya | fichier | Not “image” when any file type works. |
| due date (assignment), date (exam) | Abgabedatum, Datum | fecha de entrega, fecha | teslim tarihi, tarih | date limite, date | German never says “fällig”. |
| two-factor authentication | Zwei-Faktor-Authentifizierung | autenticación de dos factores | iki faktörlü kimlik doğrulama | authentification à deux facteurs | |
| recovery code | Wiederherstellungscode | código de recuperación | kurtarma kodu | code de récupération | |
| passkey | Passkey | llave de acceso | geçiş anahtarı | clé d’accès | |
| linked account; link, unlink | verknüpftes Konto; verknüpfen, trennen | cuenta vinculada; vincular, desvincular | bağlı hesap; bağlamak, bağlantıyı kaldırmak | compte associé; associer, dissocier | |
| turn on, turn off | einschalten, ausschalten | activar, desactivar | açmak, kapatmak | activer, désactiver | Never enable/disable, aktivieren/deaktivieren, habilitar/deshabilitar, or etkinleştirmek/devre dışı bırakmak. |
| ban, unban | sperren, entsperren | bloquear, desbloquear | yasaklamak, yasağı kaldırmak | bloquer, débloquer | Never “lift ban” as a button, or anglicisms (“bannen”, “banear”, “banlamak”). |
| mute | stummschalten | silenciar | sessize almak | mettre en sourdine | |
| delete | löschen | eliminar | silmek | supprimer | Gone for good. |
| remove | entfernen | quitar | kaldırmak | retirer | Taken out; can come back. |
| AI assistant | KI-Assistent | asistente de IA | yapay zeka asistanı | assistant IA | An app such as Claude that acts in Olauda for the user. |
| connect, disconnect (an assistant) | verbinden, trennen | conectar, desconectar | bağlamak, bağlantıyı kesmek | connecter, déconnecter | |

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

- One file per owner and language, `src/i18n/locales/<de|en|es|fr|tr>/<owner>.json` in each client. The two clients keep separate files: a text both show exists in each, with the same key and wording. The owner is `common`, `shell` or a module, decided like file ownership: a text lives with the concept it names (`courses.subjects.*`, also on the group settings page) and is reused from there. `common` holds only domain-free text (`common.actions.save`, `common.states.loading`).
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
| `titles`, `fields`, `columns`, `tabs`, `placeholders`, `descriptions` | Collections of the role their name says |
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
- Plurals: `t(key, n)` with `{count}` in the text. Keep the same pipe count and `{count}` placeholders in every language (even in Turkish, where nouns stay singular after numbers). In French, 2-part plurals use branch 0 for both `0` and `1`, so keep branch 0 valid for `0` wherever `0` can appear.
- Dates, times and relative times come from `Intl` (`formatDate`), never from a translation.
- Markup goes through `<i18n-t>` slots. Help texts are the only place with `<strong>`.

## Checklist for new text

1. Search the locales for a key that already means it. Reuse it if the meaning is the same.
2. Pick the owner file and the concept node; name the leaf by its role.
3. Write all supported languages (English, German, Spanish, Turkish, and French) together, following the wording rules and the terms table.
4. Run `pnpm vitest run src/i18n/locales.test.ts` in the client you changed (and `cargo test common::email` in `services/auth/server` for emails).
5. If something here didn't fit, update this guide in the same change.
