# Olauda Style Guide

For every text a user reads: the app's and the auth client's locales (`src/i18n/locales/`) and the emails (`services/auth/server/src/common/email/messages.rs`). Always write all five languages together, each as a native speaker would, not translated word for word. If a rule doesn't fit, change this guide first. Where it is silent, do what Apple does.

The superadmin pages are in English only. Their texts stand in the code of `modules/admin`, without translation keys, and follow the same rules.

The locale and email tests catch much of the wording below (please, we, enable, system words, apostrophes, English title case, missing or unused keys). The rest is on you.

## Voice

Olauda sounds like a calm, capable classmate, not like a system reporting its state.

- Say only what helps. If the screen shows it, don't say it. A title beats a sentence, one sentence beats two.
- Say what happens to the user, not how the software works. No system words: error, failed, request, server, token, item, invalid (superadmin pages may).
- Informal address: du, tú, sen, tu. Spanish is Peruvian, with the simple preterite ("agregaste", "expiró"), not Peninsular.
- Never "we". Use the passive or impersonal ("A code was sent to {email}."), and name Olauda or Olauda support only when it has to act.
- Present tense for facts and results: "The task is permanently deleted." Only Turkish warnings about the user's data use the future ("silinecek").
- No jokes (except on home), exclamation marks, "please", "Are you sure", idioms, or abbreviations such as "e.g.".
- Plain verbs: turn on and off, choose, enter (not type), select (not click or tap).
- English uses contractions.

## Typography

- Sentences end with a period, names don't. Dialog titles ask with "?".
- Apostrophe ’ in every language. Quotes “ ” in English, Spanish and Turkish, „ “ in German, « … » in French.
- French has a non-breaking space (U+00A0) before ? : ; and inside « ».
- Serial comma in English only. En dash in ranges. "…" only for progress (`common.states.*`).
- No dots (· or •) between details, in texts or in code. Use words, a comma, or separate elements.
- Abbreviate units only where space is tight: min, h, s; German Min., Std., s; Turkish dk., sa., sn.

## Capitalization and buttons

- English names (titles, nav, tabs, labels, columns, buttons, menu items) are in title case, verb particles included ("Sign Out"). Everything that says something is in sentence case: descriptions, placeholders, messages, option values, statuses.
- The other languages use their normal sentence case for both.
- Buttons are infinitives in German, Spanish and French ("Aufgabe löschen", "Eliminar tarea", "Supprimer la tâche") and the sen imperative in Turkish ("Görevi sil"). Turkish dialogs ask passively ("Görev silinsin mi?").

## Patterns

- **Page description:** a fragment without a period. "Assignments and exams"
- **Setting description:** what it does. "Shows a line at the current time."
- **Button:** verb plus object, unless the context names the object. A form for something new opens with "New Task" and submits with "Create", "Add" or "Save".
- **Confirm dialog:** "Delete Task?" / "The task and all its files are permanently deleted." / "Delete". The description gives the consequence, not what the screen shows afterwards.
- **Empty state:** a title, plus at most one sentence on how things get there.
- **Placeholder:** an example or search hint, never the label again. "A101"
- **Help:** explained once, in the homepage's articles (`services/homepage/client/content/help`), which the app links to with `BaseHelpLink`. What someone has to know right there is a line on the screen.
- **Tooltip:** the name of an icon, or what a bare number or sign means. "Completed by 3 people" Nothing people need to know, since phones have none.
- **Error:** for every failed action and every load that leaves a view empty, none after a cancel. "Couldn’t save the note." / "Die Notiz konnte nicht gespeichert werden." / "No se pudo guardar el apunte." / "Not kaydedilemedi." / "Impossible d’enregistrer la note." Give a reason only if the user can act on it. A field error says what to do: "Enter a title."
- **Success:** silent when the screen shows it. A toast only when the result is out of sight (copied, sent) or the user was taken away. "Link copied."
- **Notice:** only something unexpected to know or act on.

## Home

One line of `home.greetings` is picked at random from the group for the moment.

- True in every situation its group covers. No weekday, "today" or "tomorrow" unless the group guarantees it.
- Fits two lines on a phone. Sentence case, no final period.
- On the student's side: a classmate's joke is welcome, a teacher's advice or a slogan isn't. Never about grades, laziness or failing, and calm around exams.
- No second meaning: read each line alone, in every language.
- Only the values its group has: `{count}` days until school, `{time}` a break ends, `{subject}` of the exam.

`home.taglines` are picked by hand; leave them alone. They mix in everywhere and are all there is during a lesson, where home can't know why someone looks. While an exam is ahead that day, there is no headline.

`home.invite.titles` follow the same rules, but as titles. Only `regular` speaks of a class and only `abitur` of a grade (Jahrgang), worded so nobody takes it for a mark.

## Emails

- The subject is a statement in sentence case without a period: "Your password was changed". A security notice repeats it as its heading; an email with a code has a name as heading ("Reset Password").
- Every email ends with a question for a reader who didn't cause it and, on its own line, a full sentence on what to do.
- Rust has no plural forms: write a sentence each for none, one and several.

## Terms

One term per concept. For anything not listed, use the word the locales already use.

| English | German | Spanish | Turkish | French | Notes |
|---|---|---|---|---|---|
| sign in, out, up | anmelden, abmelden, registrieren | iniciar sesión, cerrar sesión, registrarse | oturum açmak, oturumu kapatmak, kaydolmak | se connecter, se déconnecter, s’inscrire | |
| home | Start | inicio | ana sayfa | accueil | Never dashboard or overview. |
| task | Aufgabe | tarea | görev | tâche | Assignments and exams. |
| assignment, exam | Auftrag, Prüfung | trabajo, examen | ödev, sınav | devoir, examen | |
| homework | Hausaufgabe | deberes | ev ödevi | devoir à la maison | A type of assignment. |
| completed; check off; open | erledigt; abhaken; offen | completada; marcar como completada; pendiente | tamamlandı; işaretlemek; bekleyen | terminée; cocher; à faire | |
| only visible to you (task) | nur für dich sichtbar | visible solo para ti | yalnızca sen görebilirsin | visible uniquement par toi | Said in full, never “private”. |
| category, type | Kategorie, Typ | categoría, tipo | kategori, tür | catégorie, type | Category: assignment or exam. Type: homework, test. Never tag. |
| note | Notiz | apunte | not | note | Anything worth knowing that isn't a task. |
| remark | Anmerkung | observación | ek açıklama | remarque | A moderator's addition to a task, never "note". |
| subject, course | Fach, Kurs | materia, curso | ders, kurs | matière, cours | |
| lesson, period | Stunde | clase, hora | ders saati | heure de cours, heure | |
| schedule | Stundenplan | horario | ders programı | emploi du temps | Tabs: Plan, Horario, Program, Horaire. |
| schedule change | Planänderung | cambio de horario | program değişikliği | changement d’horaire | |
| short day | Kurzstunden | horario reducido | kısa dersler | horaires réduits | A day whose lessons are all shorter, such as in a heat wave. |
| week A, week B | A-Woche, B-Woche | semana A, semana B | A haftası, B haftası | semaine A, semaine B | The feature: A/B weeks. |
| school day | Schultag | día de clases | okul günü | jour de cours | |
| day off | freier Tag | día libre | tatil günü | jour de congé | Added by the group. |
| holiday | Feiertag, Ferien | feriado, vacaciones | resmi tatil, okul tatili | jour férié, vacances | Comes with the region. |
| announcement | Ankündigung | anuncio | duyuru | annonce | Never info. |
| invite link | Einladungslink | enlace de invitación | davet bağlantısı | lien d’invitation | For one person. |
| group link | Gruppenlink | enlace del grupo | grup bağlantısı | lien de groupe | For everyone. |
| due date, date (exam) | Abgabedatum, Datum | fecha de entrega, fecha | teslim tarihi, tarih | date limite, date | Never "fällig". |
| two-factor authentication | Zwei-Faktor-Authentifizierung | autenticación de dos factores | iki faktörlü kimlik doğrulama | authentification à deux facteurs | |
| recovery code | Wiederherstellungscode | código de recuperación | kurtarma kodu | code de récupération | |
| passkey | Passkey | llave de acceso | geçiş anahtarı | clé d’accès | |
| link, unlink (account) | verknüpfen, trennen | vincular, desvincular | bağlamak, bağlantıyı kaldırmak | associer, dissocier | |
| connect, disconnect (assistant) | verbinden, trennen | conectar, desconectar | bağlamak, bağlantıyı kesmek | connecter, déconnecter | |
| AI assistant | KI-Assistent | asistente de IA | yapay zeka asistanı | assistant IA | An app such as Claude. |
| turn on, off | einschalten, ausschalten | activar, desactivar | açmak, kapatmak | activer, désactiver | |
| ban, unban | sperren, entsperren | bloquear, desbloquear | yasaklamak, yasağı kaldırmak | bloquer, débloquer | |
| mute | stummschalten | silenciar | sessize almak | mettre en sourdine | |
| delete | löschen | eliminar | silmek | supprimer | Gone for good. |
| remove | entfernen | quitar | kaldırmak | retirer | Can come back. |

## Keys

- `src/i18n/locales/<language>/<owner>.json`; the owner is `common`, `shell` or the module of the concept. Nest by concept, never by component or position. A text both clients show has the same key and wording in each.
- Reuse a key when the meaning is the same, not just the words: `tasks.filters.archive` and `tasks.actions.archive` are two.
- Leaves are named by role: `title`, `description`, `label`, `value`, `placeholder`, `hint`, `count` (plural), `empty`, `help`, and collections such as `actions`, `fields`, `options` (keyed by API value), `errors`, `success`, `notices`. A thing with one text is a string, with more an object of roles.
- Names are snake_case and say what the text means: no role, component or step number in them (`_title`, `_button`, `_failed`). Actions are `<verb>_<object>` and share that name with their messages: `actions.delete_course`, `errors.delete_course`. Input problems are `<field>_<problem>`: `title_missing`. Confirm dialogs are `confirm_<action>`, variants `<role>_<condition>`.
- Messages sit in the module's top-level `errors`, `success` and `notices`.
- Write keys out in full in code. Interpolate only enum values, as whole segments: `` t(`tasks.sections.${kind}`) ``.
- Plurals have the same number of pipes in every language. French uses its first form for 0 and 1.
- Dates and times come from `Intl` (`formatDate`), never from pieces of text. Markup goes through `<i18n-t>` slots.
