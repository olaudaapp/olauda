use super::messages::{Advice, CONTACT_EMAIL, LegalFooter, Message};

const LAYOUT: &str = include_str!("layout.html");

/// Files of the auth client (`public/email/`), as PNG because Gmail shows no
/// SVG. Sent emails keep loading them, so they must stay at these addresses.
const LOGO_URL: &str = "https://auth.olauda.com/email/logo.png";
const LOGO_DARK_URL: &str = "https://auth.olauda.com/email/logo-dark.png";

/// Words too long for a headline on a narrow phone, with the places they may
/// break (`&shy;`). Few email clients hyphenate on their own.
const HYPHENATED: [(&str, &str); 6] = [
    ("Wiederherstellungscode", "Wieder&shy;herstellungs&shy;code"),
    ("Authentifizierung", "Authentifi&shy;zierung"),
    ("zurückgesetzt", "zurück&shy;gesetzt"),
    ("authentication", "authenti&shy;cation"),
    ("Autenticación", "Autentica&shy;ción"),
    ("Authentification", "Authentifi&shy;cation"),
];

impl Message {
    pub fn to_html(&self) -> String {
        LAYOUT
            .replace("{{lang}}", self.locale.as_str())
            .replace("{{title}}", &escape_html(&self.subject))
            .replace("{{preheader}}", self.preheader)
            .replace("{{logo_url}}", LOGO_URL)
            .replace("{{logo_dark_url}}", LOGO_DARK_URL)
            .replace("{{content}}", &self.content_html())
            .replace("{{legal}}", &self.legal_footer().to_html())
    }

    fn legal_footer(&self) -> LegalFooter {
        LegalFooter::for_locale(self.locale)
    }

    pub fn to_text(&self) -> String {
        let mut blocks = vec![self.heading.to_owned(), self.text.to_owned()];

        blocks.extend(self.code.clone());
        blocks.extend(self.note.clone());
        blocks.push(format!("{} {}", self.advice.question, self.advice.answer));
        blocks.push(self.legal_footer().to_text());

        blocks.join("\n\n") + "\n"
    }

    /// One thing is large in every email: the code, or else the headline.
    fn content_html(&self) -> String {
        let main = match &self.code {
            Some(code) => self.code_html(code),
            None => self.headline_html(),
        };
        main + &self.advice.to_html()
    }

    fn code_html(&self, code: &str) -> String {
        let note = self.note.as_deref().map(|note| {
            format!(
                r#"<p class="text-muted" style="margin: 0; font-size: 15px; line-height: 22px; color: #666666;">{note}</p>"#
            )
        });

        format!(
            r#"<h1 class="text-body" style="margin: 0; font-size: 28px; line-height: 34px; font-weight: 700; letter-spacing: -0.025em; color: #000000;">{heading}</h1>{text}<p class="code text-body" style="margin: 40px 0 32px -0.045em; font-size: 56px; line-height: 1; font-weight: 700; letter-spacing: -0.05em; white-space: nowrap; color: #000000;">{code}</p>{note}"#,
            heading = self.heading,
            text = paragraph_html(self.text, 12),
            code = escape_html(code),
            note = note.unwrap_or_default(),
        )
    }

    fn headline_html(&self) -> String {
        // An alert has a line for each problem.
        let note = self
            .note
            .as_deref()
            .map(|note| paragraph_html(&escape_html(note).replace('\n', "<br>"), 16));

        format!(
            r#"<h1 class="headline text-body" style="margin: 0; font-size: 36px; line-height: 40px; font-weight: 700; letter-spacing: -0.04em; text-wrap: balance; color: #000000;">{heading}</h1>{text}{note}"#,
            heading = hyphenated(self.heading),
            text = paragraph_html(self.text, 28),
            note = note.unwrap_or_default(),
        )
    }
}

fn hyphenated(heading: &str) -> String {
    HYPHENATED
        .iter()
        .fold(heading.to_owned(), |heading, (word, with_breaks)| {
            heading.replace(word, with_breaks)
        })
}

fn paragraph_html(text: &str, margin_top: u8) -> String {
    format!(
        r#"<p class="text-body" style="margin: {margin_top}px 0 0; font-size: 17px; line-height: 26px; letter-spacing: -0.01em; color: #000000;">{text}</p>"#
    )
}

impl Advice {
    fn to_html(&self) -> String {
        let contact_link = format!(
            r#"<a class="text-body" href="mailto:{CONTACT_EMAIL}" style="color: #000000; text-decoration: underline; text-underline-offset: 3px;">{CONTACT_EMAIL}</a>"#
        );

        format!(
            r#"<p class="text-body" style="margin: 56px 0 0; font-size: 15px; line-height: 22px; font-weight: 600; color: #000000;">{question}</p><p class="text-muted" style="margin: 4px 0 0; font-size: 15px; line-height: 22px; color: #666666;">{answer}</p>"#,
            question = self.question,
            answer = self.answer.replace(CONTACT_EMAIL, &contact_link),
        )
    }
}

impl LegalFooter {
    fn to_html(&self) -> String {
        let link = |label: &str, href: &str| {
            format!(
                r#"<a class="text-body" href="{href}" target="_blank" rel="noopener" style="color: #000000; text-decoration: none; white-space: nowrap;">{label}</a>"#
            )
        };
        // Ends in a plain space, so narrow screens wrap between two links.
        let separator = "&nbsp;&nbsp;&nbsp;&nbsp; ";
        let links = [
            link(self.privacy_label, self.privacy_url),
            link(self.imprint_label, self.imprint_url),
            link(self.contact_label, &format!("mailto:{CONTACT_EMAIL}")),
        ]
        .join(separator);

        format!(
            r#"<tr><td class="footer" style="padding: 96px 0 0;"><p class="text-body" style="margin: 0; font-size: 13px; line-height: 20px; font-weight: 500; color: #000000;">{links}</p><p class="text-muted" style="margin: 12px 0 0; font-size: 13px; line-height: 20px; color: #666666;">{notice}<br>{sender}</p></td></tr>"#,
            notice = self.automated_notice,
            sender = self.sender,
        )
    }

    fn to_text(&self) -> String {
        format!(
            "---\n{}: {}\n{}: {}\n{}: {CONTACT_EMAIL}\n\n{}\n{}",
            self.privacy_label,
            self.privacy_url,
            self.imprint_label,
            self.imprint_url,
            self.contact_label,
            self.automated_notice,
            self.sender,
        )
    }
}

fn escape_html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::{email::SecurityNotice, locale::Locale};

    const ALL_LOCALES: [Locale; 5] = [Locale::De, Locale::En, Locale::Es, Locale::Fr, Locale::Tr];

    const SECURITY_NOTICES: [SecurityNotice; 16] = [
        SecurityNotice::EmailChanged,
        SecurityNotice::PasswordChanged,
        SecurityNotice::PasswordSet,
        SecurityNotice::PasswordRemoved,
        SecurityNotice::PasswordReset,
        SecurityNotice::TwoFactorEnabled,
        SecurityNotice::TwoFactorDisabled,
        SecurityNotice::TwoFactorResetBySupport,
        SecurityNotice::RecoveryCodesRegenerated,
        SecurityNotice::RecoveryCodeUsed { remaining: 7 },
        SecurityNotice::PasskeyAdded,
        SecurityNotice::PasskeyRemoved,
        SecurityNotice::GoogleLinked,
        SecurityNotice::GoogleUnlinked,
        SecurityNotice::AppleLinked,
        SecurityNotice::AppleUnlinked,
    ];

    fn every_message(locale: Locale) -> impl Iterator<Item = Message> {
        [
            Message::verification(locale, "123456", 48),
            Message::password_reset(locale, "123456", 30),
            Message::password_setup(locale, "123456", 30),
            Message::email_change(locale, "123456", 30),
            Message::email_in_use(locale),
        ]
        .into_iter()
        .chain((locale == Locale::En).then(|| Message::alert(&["Disk is at 93%".to_owned()])))
        .chain(
            SECURITY_NOTICES
                .into_iter()
                .chain([SecurityNotice::RecoveryCodeUsed { remaining: 0 }])
                .chain([SecurityNotice::RecoveryCodeUsed { remaining: 1 }])
                .map(move |event| Message::security_notice(locale, event)),
        )
    }

    /// Turkish `İ` lowercases to `i\u{0307}` in locale-independent Unicode,
    /// whose combining dot splits words on `!char::is_alphanumeric`. Fold
    /// Turkish `İ`/`I` explicitly before lowercasing.
    fn lowercase_for_locale(text: &str, locale: Locale) -> String {
        if locale == Locale::Tr {
            text.replace('İ', "i").replace('I', "ı").to_lowercase()
        } else {
            text.to_lowercase()
        }
    }

    fn french_punctuation_uses_nbsp(text: &str) -> bool {
        let chars: Vec<char> = text.chars().collect();
        for (i, &ch) in chars.iter().enumerate() {
            let prev = i.checked_sub(1).map(|p| chars[p]);
            let next = chars.get(i + 1).copied();
            match ch {
                '?' | ';' | '»' if prev != Some('\u{00A0}') => return false,
                '«' if next != Some('\u{00A0}') => return false,
                ':' => {
                    let is_url = next == Some('/') && chars.get(i + 2) == Some(&'/');
                    let is_time = prev.is_some_and(|c| c.is_ascii_digit())
                        && next.is_some_and(|c| c.is_ascii_digit());
                    if !is_url && !is_time && prev != Some('\u{00A0}') {
                        return false;
                    }
                }
                _ => {}
            }
        }
        true
    }

    /// The part of docs/style-guide.md a machine can check, for every email text.
    #[test]
    fn wording_follows_the_style_guide() {
        let rules: [(Locale, &[&str], &[&str]); 5] = [
            (
                Locale::En,
                &[
                    "we", "us", "our", "please", "will", "error", "failed", "invalid", "server",
                    "token", "enable", "enabled", "disable", "disabled",
                ],
                &[],
            ),
            (
                Locale::De,
                &[
                    "wir",
                    "uns",
                    "unser",
                    "unsere",
                    "bitte",
                    "fehler",
                    "fehlgeschlagen",
                    "ungültig",
                    "server",
                    "token",
                    "aktiviert",
                    "deaktiviert",
                ],
                &[],
            ),
            (
                Locale::Es,
                &[
                    "nosotros",
                    "nosotras",
                    "nos",
                    "nuestro",
                    "nuestra",
                    "nuestros",
                    "nuestras",
                    "usted",
                    "error",
                    "errores",
                    "fallido",
                    "fallida",
                    "falló",
                    "solicitud",
                    "servidor",
                    "token",
                    "elemento",
                    "inválido",
                    "inválida",
                    "habilitar",
                    "habilitado",
                    "habilitada",
                    "deshabilitar",
                    "deshabilitado",
                    "deshabilitada",
                    "exitosamente",
                ],
                &["por favor", "con éxito"],
            ),
            (
                Locale::Fr,
                &[
                    "nous",
                    "notre",
                    "nos",
                    "vous",
                    "votre",
                    "vos",
                    "veuillez",
                    "erreur",
                    "erreurs",
                    "échoué",
                    "échouée",
                    "échec",
                    "requête",
                    "serveur",
                    "jeton",
                    "token",
                    "élément",
                    "invalide",
                    "invalides",
                ],
                &["s’il te plaît", "s’il vous plaît", "avec succès"],
            ),
            (
                Locale::Tr,
                &[
                    "biz",
                    "bizi",
                    "bize",
                    "bizde",
                    "bizden",
                    "bizim",
                    "siz",
                    "sizi",
                    "size",
                    "sizde",
                    "sizden",
                    "sizin",
                    "lütfen",
                    "hata",
                    "hatalı",
                    "başarısız",
                    "başarıyla",
                    "istek",
                    "isteği",
                    "sunucu",
                    "belirteç",
                    "token",
                    "öğe",
                    "öge",
                    "geçersiz",
                    "etkinleştir",
                    "etkinleştirildi",
                    "etkinleştirme",
                ],
                &["devre dışı"],
            ),
        ];

        for (locale, banned_words, banned_phrases) in rules {
            let footer = LegalFooter::for_locale(locale);
            for message in every_message(locale) {
                let texts = [
                    message.subject.as_str(),
                    message.preheader,
                    message.heading,
                    footer.automated_notice,
                    footer.sender,
                    message.text,
                    message.advice.question,
                    message.advice.answer,
                ]
                .into_iter()
                .chain(message.note.as_deref());

                for text in texts {
                    assert!(
                        !text.contains('!') && !text.contains('¡'),
                        "exclamation mark in: {text}"
                    );
                    assert!(!text.contains('\''), "straight apostrophe in: {text}");
                    assert!(!text.contains(['·', '•']), "dot between details in: {text}");
                    if locale == Locale::Es && text.contains('?') {
                        assert!(
                            text.contains('¿'),
                            "missing inverted question mark in: {text}"
                        );
                    }
                    if locale == Locale::Fr {
                        assert!(
                            french_punctuation_uses_nbsp(text),
                            "missing French non-breaking space in: {text}"
                        );
                    }
                    let lower = lowercase_for_locale(text, locale);
                    let word = lower
                        .split(|c: char| !c.is_alphanumeric())
                        .find(|word| banned_words.contains(word));
                    assert!(word.is_none(), "{word:?} in: {text}");
                    let phrase = banned_phrases.iter().find(|&&p| lower.contains(p));
                    assert!(phrase.is_none(), "{phrase:?} in: {text}");
                }
            }
        }
    }

    #[test]
    fn html_fills_every_placeholder() {
        for locale in ALL_LOCALES {
            for message in every_message(locale) {
                let html = message.to_html();
                assert!(
                    !html.contains("{{"),
                    "unfilled placeholder in {}",
                    message.subject
                );
                assert!(html.contains(&format!(r#"lang="{}""#, locale.as_str())));

                let legal = LegalFooter::for_locale(locale);
                assert!(html.contains(legal.privacy_url));
                assert!(message.to_text().contains(legal.privacy_url));
            }
        }
    }

    /// A word that cannot break is cut off once it is wider than the screen;
    /// 14 letters of the headline fit a 280px wide one.
    #[test]
    fn headlines_fit_narrow_screens() {
        for locale in ALL_LOCALES {
            for message in every_message(locale) {
                let heading = hyphenated(message.heading).replace("&shy;", " ");
                let word = heading
                    .split([' ', '-'])
                    .find(|word| word.chars().count() > 14);
                assert!(
                    word.is_none(),
                    "{word:?} needs a break in HYPHENATED: {}",
                    message.heading
                );
            }
        }
    }

    #[test]
    fn a_used_recovery_code_reports_how_many_are_left() {
        let event = SecurityNotice::RecoveryCodeUsed { remaining: 7 };
        for locale in ALL_LOCALES {
            let message = Message::security_notice(locale, event);
            assert!(message.to_html().contains('7'));
            assert!(message.to_text().contains('7'));
        }
    }

    #[test]
    fn the_last_recovery_codes_are_counted_in_words() {
        let expected = [
            (
                Locale::De,
                "ein Wiederherstellungscode",
                "keine Wiederherstellungscodes mehr",
            ),
            (
                Locale::En,
                "one recovery code left",
                "no recovery codes left",
            ),
            (
                Locale::Es,
                "un código de recuperación",
                "No te quedan códigos de recuperación",
            ),
            (
                Locale::Fr,
                "un code de récupération",
                "plus aucun code de récupération",
            ),
            (
                Locale::Tr,
                "Bir kurtarma kodun kaldı",
                "Hiç kurtarma kodun kalmadı",
            ),
        ];
        for (locale, one, zero) in expected {
            let note = |remaining| {
                Message::security_notice(locale, SecurityNotice::RecoveryCodeUsed { remaining })
                    .note
                    .unwrap_or_default()
            };
            assert!(note(1).contains(one), "{locale:?} (1): {}", note(1));
            assert!(note(0).contains(zero), "{locale:?} (0): {}", note(0));
        }
    }

    #[test]
    fn an_alert_has_a_line_for_each_problem() {
        let lines = ["Disk is at 93%", "No <backup> was recorded yet"].map(str::to_owned);
        let message = Message::alert(&lines);
        assert_eq!(message.subject, "2 things need attention");
        assert!(message.to_text().contains(&lines.join("\n")));
        assert!(
            message
                .to_html()
                .contains("Disk is at 93%<br>No &lt;backup&gt; was recorded yet")
        );
        assert_eq!(Message::alert(&lines[..1]).subject, lines[0]);
    }

    #[test]
    fn codes_reach_both_bodies() {
        for locale in ALL_LOCALES {
            for message in [
                Message::verification(locale, "042817", 48),
                Message::password_reset(locale, "042817", 30),
                Message::password_setup(locale, "042817", 30),
                Message::email_change(locale, "042817", 30),
            ] {
                assert!(message.to_html().contains("042817"));
                assert!(message.to_text().contains("042817"));
            }
        }
    }
}
