use super::messages::{CONTACT_EMAIL, LegalFooter, Message};

const LAYOUT: &str = include_str!("layout.html");

impl Message {
    pub fn to_html(&self) -> String {
        LAYOUT
            .replace("{{lang}}", self.locale.as_str())
            .replace("{{title}}", &self.subject)
            .replace("{{preheader}}", self.preheader)
            .replace("{{content}}", &self.content_html())
            .replace(
                "{{disclaimer}}",
                &self.disclaimer.map(disclaimer_html).unwrap_or_default(),
            )
            .replace("{{legal}}", &self.legal_footer().to_html())
    }

    fn legal_footer(&self) -> LegalFooter {
        LegalFooter::for_locale(self.locale)
    }

    pub fn to_text(&self) -> String {
        let mut blocks = vec![self.heading.to_owned()];
        blocks.extend(self.paragraphs.iter().map(|p| (*p).to_owned()));

        blocks.extend(self.code.clone());
        blocks.extend(self.note.clone());
        blocks.extend(self.disclaimer.map(str::to_owned));
        blocks.push(self.legal_footer().to_text());

        blocks.join("\n\n") + "\n"
    }

    fn content_html(&self) -> String {
        let mut html = format!(
            r#"<h1 class="text-body" style="margin: 0; font-size: 24px; line-height: 32px; font-weight: 700; letter-spacing: -0.02em; color: #333333;">{}</h1>"#,
            self.heading
        );

        for paragraph in self.paragraphs {
            html.push_str(&format!(
                r#"<p class="text-body" style="margin: 12px 0 0; font-size: 17px; line-height: 25px; color: #333333;">{paragraph}</p>"#
            ));
        }

        if let Some(code) = &self.code {
            html.push_str(&code_html(code));
        }

        if let Some(note) = &self.note {
            html.push_str(&format!(
                r#"<p class="text-muted" style="margin: 0; font-size: 13px; line-height: 20px; color: #555555;">{note}</p>"#
            ));
        }

        html
    }
}

fn code_html(code: &str) -> String {
    let code = escape_html(code);
    format!(
        r#"<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td align="center""><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="text-body" style="text-align: center; padding: 32px 0; font-size: 28px; line-height: 36px; font-weight: 700; letter-spacing: 0.1em; color: #333333;">{code}</td></tr></table></td></tr></table>"#
    )
}

fn disclaimer_html(disclaimer: &str) -> String {
    format!(
        r#"<tr><td style="padding: 24px 8px 0;"><p class="text-subtle" style="margin: 0; font-size: 12px; line-height: 18px; color: #888888;">{disclaimer}</p></td></tr>"#
    )
}

impl LegalFooter {
    fn to_html(&self) -> String {
        let link = |label: &str, href: &str| {
            format!(
                r#"<a class="text-muted" href="{href}" target="_blank" rel="noopener" style="color: #555555; text-decoration: underline;">{label}</a>"#
            )
        };
        // Ends in a plain space, so narrow screens wrap between two links.
        let separator = "&nbsp;&nbsp;&nbsp; ";
        let links = [
            link(self.privacy_label, self.privacy_url),
            link(self.imprint_label, self.imprint_url),
            link(self.contact_label, &format!("mailto:{CONTACT_EMAIL}")),
        ]
        .join(separator);

        format!(
            r#"<tr><td style="padding: 32px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="divider" style="padding-top: 24px; border-top: 1px solid #e6e6e6;"><p class="text-muted" style="margin: 0; font-size: 12px; line-height: 18px; color: #555555;">{links}</p><p class="text-subtle" style="margin: 12px 0 0; font-size: 12px; line-height: 18px; color: #888888;">{notice}<br>{sender}</p></td></tr></table></td></tr>"#,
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

    const SECURITY_NOTICES: [SecurityNotice; 15] = [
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
        ]
        .into_iter()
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
                ]
                .into_iter()
                .chain(message.paragraphs.iter().copied())
                .chain(message.note.as_deref())
                .chain(message.disclaimer);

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
    fn codes_reach_both_bodies() {
        for locale in ALL_LOCALES {
            for message in [
                Message::verification(locale, "042817", 48),
                Message::password_reset(locale, "042817", 30),
                Message::password_setup(locale, "042817", 30),
            ] {
                assert!(message.to_html().contains("042817"));
                assert!(message.to_text().contains("042817"));
            }
        }
    }
}
