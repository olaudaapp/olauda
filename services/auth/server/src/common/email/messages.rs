use crate::common::locale::Locale;

pub(super) const CONTACT_EMAIL: &str = "contact@olauda.com";

/// Links point at the public homepage in every environment: the legal pages
/// only exist there. Their paths mirror its i18n customRoutes in
/// services/homepage/client/nuxt.config.ts.
pub(super) struct LegalFooter {
    pub privacy_label: &'static str,
    pub privacy_url: &'static str,
    pub imprint_label: &'static str,
    pub imprint_url: &'static str,
    pub contact_label: &'static str,
    pub automated_notice: &'static str,
    pub sender: &'static str,
}

impl LegalFooter {
    pub fn for_locale(locale: Locale) -> Self {
        match locale {
            Locale::De => Self {
                privacy_label: "Datenschutzerklärung",
                privacy_url: "https://olauda.com/de/legal/datenschutz",
                imprint_label: "Impressum",
                imprint_url: "https://olauda.com/de/legal/impressum",
                contact_label: "Kontakt",
                automated_notice: "Diese E-Mail wurde automatisch versendet. Antworten darauf werden nicht gelesen.",
                sender: "Olauda, Berlin, Deutschland",
            },
            Locale::En => Self {
                privacy_label: "Privacy Policy",
                privacy_url: "https://olauda.com/legal/privacy-policy",
                imprint_label: "Legal Notice",
                imprint_url: "https://olauda.com/legal/imprint",
                contact_label: "Contact",
                automated_notice: "This email was sent automatically. Replies to it aren’t read.",
                sender: "Olauda, Berlin, Germany",
            },
            Locale::Es => Self {
                privacy_label: "Política de privacidad",
                privacy_url: "https://olauda.com/es/legal/privacidad",
                imprint_label: "Aviso legal",
                imprint_url: "https://olauda.com/es/legal/aviso-legal",
                contact_label: "Contacto",
                automated_notice: "Este correo electrónico se envió automáticamente. Las respuestas no se leen.",
                sender: "Olauda, Berlín, Alemania",
            },
            Locale::Fr => Self {
                privacy_label: "Politique de confidentialité",
                privacy_url: "https://olauda.com/fr/legal/confidentialite",
                imprint_label: "Mentions légales",
                imprint_url: "https://olauda.com/fr/legal/mentions-legales",
                contact_label: "Contact",
                automated_notice: "Cet e-mail a été envoyé automatiquement. Les réponses à ce message ne sont pas lues.",
                sender: "Olauda, Berlin, Allemagne",
            },
            Locale::Tr => Self {
                privacy_label: "Gizlilik politikası",
                privacy_url: "https://olauda.com/tr/legal/gizlilik",
                imprint_label: "Yasal bildirim",
                imprint_url: "https://olauda.com/tr/legal/kunye",
                contact_label: "İletişim",
                automated_notice: "Bu e-posta otomatik olarak gönderildi. Buna verilen yanıtlar okunmaz.",
                sender: "Olauda, Berlin, Almanya",
            },
        }
    }
}

pub(super) struct Message {
    pub locale: Locale,
    pub subject: String,
    pub preheader: &'static str,
    pub heading: &'static str,
    pub text: &'static str,
    pub code: Option<String>,
    pub note: Option<String>,
    pub advice: Advice,
}

/// What to do for a reader who did not cause the email.
pub(super) struct Advice {
    pub question: &'static str,
    pub answer: &'static str,
}

impl Message {
    pub fn verification(locale: Locale, code: &str, valid_hours: u64) -> Self {
        match locale {
            Locale::De => Self {
                locale,
                subject: format!("{code} ist dein Olauda-Bestätigungscode"),
                preheader: "Dein Code, um deine E-Mail-Adresse zu bestätigen.",
                heading: "E-Mail bestätigen",
                text: "Willkommen bei Olauda. Gib diesen Code in Olauda ein, um deine E-Mail-Adresse zu bestätigen:",
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_hours} Stunden gültig.")),
                advice: Advice {
                    question: "Du hast dich nicht bei Olauda registriert?",
                    answer: "Dann kannst du diese E-Mail einfach ignorieren.",
                },
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your Olauda confirmation code"),
                preheader: "Your code to confirm your email address.",
                heading: "Confirm Your Email",
                text: "Welcome to Olauda. Enter this code in Olauda to confirm your email address:",
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_hours} hours.")),
                advice: Advice {
                    question: "Didn’t sign up for Olauda?",
                    answer: "You can safely ignore this email.",
                },
            },
            Locale::Es => Self {
                locale,
                subject: format!("{code} es tu código de confirmación de Olauda"),
                preheader: "Tu código para confirmar tu dirección de correo electrónico.",
                heading: "Confirmar correo electrónico",
                text: "Gracias por registrarte en Olauda. Ingresa este código en Olauda para confirmar tu dirección de correo electrónico:",
                code: Some(code.to_owned()),
                note: Some(format!("El código es válido durante {valid_hours} horas.")),
                advice: Advice {
                    question: "¿No te registraste en Olauda?",
                    answer: "Puedes ignorar este correo electrónico.",
                },
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code de confirmation Olauda"),
                preheader: "Ton code pour confirmer ton adresse e-mail.",
                heading: "Confirmer ton adresse e-mail",
                text: "Bienvenue sur Olauda. Entre ce code dans Olauda pour confirmer ton adresse e-mail\u{00A0}:",
                code: Some(code.to_owned()),
                note: Some(format!("Ce code est valide pendant {valid_hours} heures.")),
                advice: Advice {
                    question: "Tu n’as pas créé de compte sur Olauda\u{00A0}?",
                    answer: "Tu peux simplement ignorer cet e-mail.",
                },
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, Olauda onay kodun"),
                preheader: "E-posta adresini onaylamak için kodun.",
                heading: "E-postanı onayla",
                text: "Olauda’ya hoş geldin. E-posta adresini onaylamak için bu kodu Olauda’da gir:",
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_hours} saat boyunca geçerli.")),
                advice: Advice {
                    question: "Olauda’ya kaydolmadın mı?",
                    answer: "Bu e-postayı güvenle yok sayabilirsin.",
                },
            },
        }
    }

    pub fn password_reset(locale: Locale, code: &str, valid_minutes: u64) -> Self {
        match locale {
            Locale::De => Self {
                locale,
                subject: format!("{code} ist dein Code zum Zurücksetzen deines Passworts"),
                preheader: "Dein Code, um dein Passwort zurückzusetzen.",
                heading: "Passwort zurücksetzen",
                text: "Gib diesen Code in Olauda ein, um ein neues Passwort festzulegen:",
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_minutes} Minuten gültig.")),
                advice: Advice {
                    question: "Du hast kein neues Passwort angefordert?",
                    answer: "Dann ignoriere diese E-Mail. Dein Passwort bleibt unverändert.",
                },
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your password reset code"),
                preheader: "Your code to reset your password.",
                heading: "Reset Password",
                text: "Enter this code in Olauda to choose a new password:",
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_minutes} minutes.")),
                advice: Advice {
                    question: "Didn’t request a new password?",
                    answer: "Then ignore this email. Your password stays the same.",
                },
            },
            Locale::Es => Self {
                locale,
                subject: format!("{code} es tu código para restablecer tu contraseña"),
                preheader: "Tu código para restablecer tu contraseña.",
                heading: "Restablecer contraseña",
                text: "Ingresa este código en Olauda para elegir una nueva contraseña:",
                code: Some(code.to_owned()),
                note: Some(format!(
                    "El código es válido durante {valid_minutes} minutos."
                )),
                advice: Advice {
                    question: "¿No pediste una nueva contraseña?",
                    answer: "Ignora este correo electrónico. Tu contraseña sigue siendo la misma.",
                },
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code de réinitialisation de mot de passe"),
                preheader: "Ton code pour réinitialiser ton mot de passe.",
                heading: "Réinitialiser le mot de passe",
                text: "Entre ce code dans Olauda pour choisir un nouveau mot de passe\u{00A0}:",
                code: Some(code.to_owned()),
                note: Some(format!(
                    "Ce code est valide pendant {valid_minutes} minutes."
                )),
                advice: Advice {
                    question: "Tu n’as pas demandé de nouveau mot de passe\u{00A0}?",
                    answer: "Ignore cet e-mail. Ton mot de passe reste inchangé.",
                },
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, şifre sıfırlama kodun"),
                preheader: "Şifreni sıfırlamak için kodun.",
                heading: "Şifreyi sıfırla",
                text: "Yeni bir şifre belirlemek için bu kodu Olauda’da gir:",
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_minutes} dakika boyunca geçerli.")),
                advice: Advice {
                    question: "Yeni şifre istemedin mi?",
                    answer: "Öyleyse bu e-postayı yok say. Şifren aynı kalır.",
                },
            },
        }
    }

    pub fn password_setup(locale: Locale, code: &str, valid_minutes: u64) -> Self {
        match locale {
            Locale::De => Self {
                locale,
                subject: format!("{code} ist dein Code zum Festlegen deines Passworts"),
                preheader: "Dein Code, um ein Passwort für dein Konto festzulegen.",
                heading: "Passwort festlegen",
                text: "Gib diesen Code in Olauda ein, um ein Passwort für dein Konto festzulegen:",
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_minutes} Minuten gültig.")),
                advice: Advice {
                    question: "Du hast das nicht angefordert?",
                    answer: "Dann kannst du diese E-Mail einfach ignorieren.",
                },
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your code to set a password"),
                preheader: "Your code to set a password for your account.",
                heading: "Set Password",
                text: "Enter this code in Olauda to set a password for your account:",
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_minutes} minutes.")),
                advice: Advice {
                    question: "Didn’t request this?",
                    answer: "You can safely ignore this email.",
                },
            },
            Locale::Es => Self {
                locale,
                subject: format!("{code} es tu código para establecer una contraseña"),
                preheader: "Tu código para establecer una contraseña para tu cuenta.",
                heading: "Establecer contraseña",
                text: "Ingresa este código en Olauda para establecer una contraseña para tu cuenta:",
                code: Some(code.to_owned()),
                note: Some(format!(
                    "El código es válido durante {valid_minutes} minutos."
                )),
                advice: Advice {
                    question: "¿No pediste esto?",
                    answer: "Puedes ignorar este correo electrónico.",
                },
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code pour définir un mot de passe"),
                preheader: "Ton code pour définir un mot de passe pour ton compte.",
                heading: "Définir un mot de passe",
                text: "Entre ce code dans Olauda pour définir un mot de passe pour ton compte\u{00A0}:",
                code: Some(code.to_owned()),
                note: Some(format!(
                    "Ce code est valide pendant {valid_minutes} minutes."
                )),
                advice: Advice {
                    question: "Tu n’as pas demandé cela\u{00A0}?",
                    answer: "Tu peux simplement ignorer cet e-mail.",
                },
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, şifre belirleme kodun"),
                preheader: "Hesabın için şifre belirleme kodun.",
                heading: "Şifre belirle",
                text: "Hesabın için bir şifre belirlemek üzere bu kodu Olauda’da gir:",
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_minutes} dakika boyunca geçerli.")),
                advice: Advice {
                    question: "Bunu sen istemedin mi?",
                    answer: "Bu e-postayı güvenle yok sayabilirsin.",
                },
            },
        }
    }

    pub fn email_change(locale: Locale, code: &str, valid_minutes: u64) -> Self {
        match locale {
            Locale::De => Self {
                locale,
                subject: format!("{code} ist dein Code zum Ändern deiner E-Mail-Adresse"),
                preheader: "Dein Code, um diese Adresse für dein Olauda-Konto zu verwenden.",
                heading: "Neue Adresse bestätigen",
                text: "Gib diesen Code in Olauda ein, um diese E-Mail-Adresse für dein Konto zu verwenden:",
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_minutes} Minuten gültig.")),
                advice: Advice {
                    question: "Du hast das nicht angefordert?",
                    answer: "Dann kannst du diese E-Mail einfach ignorieren.",
                },
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your code to change your email address"),
                preheader: "Your code to use this address for your Olauda account.",
                heading: "Confirm New Address",
                text: "Enter this code in Olauda to use this email address for your account:",
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_minutes} minutes.")),
                advice: Advice {
                    question: "Didn’t request this?",
                    answer: "You can safely ignore this email.",
                },
            },
            Locale::Es => Self {
                locale,
                subject: format!(
                    "{code} es tu código para cambiar tu dirección de correo electrónico"
                ),
                preheader: "Tu código para usar esta dirección en tu cuenta de Olauda.",
                heading: "Confirmar nueva dirección",
                text: "Ingresa este código en Olauda para usar esta dirección de correo electrónico en tu cuenta:",
                code: Some(code.to_owned()),
                note: Some(format!(
                    "El código es válido durante {valid_minutes} minutos."
                )),
                advice: Advice {
                    question: "¿No pediste esto?",
                    answer: "Puedes ignorar este correo electrónico.",
                },
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code pour changer d’adresse e-mail"),
                preheader: "Ton code pour utiliser cette adresse avec ton compte Olauda.",
                heading: "Confirmer la nouvelle adresse",
                text: "Entre ce code dans Olauda pour utiliser cette adresse e-mail avec ton compte\u{00A0}:",
                code: Some(code.to_owned()),
                note: Some(format!(
                    "Ce code est valide pendant {valid_minutes} minutes."
                )),
                advice: Advice {
                    question: "Tu n’as pas demandé cela\u{00A0}?",
                    answer: "Tu peux simplement ignorer cet e-mail.",
                },
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, e-posta adresini değiştirme kodun"),
                preheader: "Bu adresi Olauda hesabında kullanmak için kodun.",
                heading: "Yeni adresi onayla",
                text: "Bu e-posta adresini hesabında kullanmak için bu kodu Olauda’da gir:",
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_minutes} dakika boyunca geçerli.")),
                advice: Advice {
                    question: "Bunu sen istemedin mi?",
                    answer: "Bu e-postayı güvenle yok sayabilirsin.",
                },
            },
        }
    }

    pub fn email_in_use(locale: Locale) -> Self {
        match locale {
            Locale::De => Self {
                locale,
                subject: "Diese E-Mail-Adresse hat schon ein Olauda-Konto".to_owned(),
                preheader: "Sie kann nicht für ein zweites Konto verwendet werden.",
                heading: "Adresse schon vergeben",
                text: "In einem anderen Olauda-Konto sollte diese E-Mail-Adresse verwendet werden. Sie gehört schon zu deinem Konto, deshalb wurde nichts geändert.",
                code: None,
                note: Some("Um sie dort zu verwenden, ändere zuerst die Adresse dieses Kontos oder lösche das Konto.".to_owned()),
                advice: Advice {
                    question: "Warst du das nicht?",
                    answer: "Dann kannst du diese E-Mail einfach ignorieren.",
                },
            },
            Locale::En => Self {
                locale,
                subject: "This email address already has an Olauda account".to_owned(),
                preheader: "It can’t be used for a second account.",
                heading: "Address Already in Use",
                text: "Another Olauda account tried to switch to this email address. It already belongs to your account, so nothing changed.",
                code: None,
                note: Some("To use it there, first change the address of this account or delete the account.".to_owned()),
                advice: Advice {
                    question: "Wasn’t you?",
                    answer: "You can safely ignore this email.",
                },
            },
            Locale::Es => Self {
                locale,
                subject: "Esta dirección de correo electrónico ya tiene una cuenta de Olauda".to_owned(),
                preheader: "No se puede usar para una segunda cuenta.",
                heading: "Dirección en uso",
                text: "Desde otra cuenta de Olauda se quiso usar esta dirección de correo electrónico. Ya pertenece a tu cuenta, así que no cambió nada.",
                code: None,
                note: Some("Para usarla allí, primero cambia la dirección de esta cuenta o elimina la cuenta.".to_owned()),
                advice: Advice {
                    question: "¿No fuiste tú?",
                    answer: "Puedes ignorar este correo electrónico.",
                },
            },
            Locale::Fr => Self {
                locale,
                subject: "Cette adresse e-mail a déjà un compte Olauda".to_owned(),
                preheader: "Elle ne peut pas servir à un deuxième compte.",
                heading: "Adresse déjà utilisée",
                text: "Un autre compte Olauda a voulu utiliser cette adresse e-mail. Elle appartient déjà à ton compte, donc rien n’a changé.",
                code: None,
                note: Some("Pour l’utiliser là-bas, change d’abord l’adresse de ce compte ou supprime le compte.".to_owned()),
                advice: Advice {
                    question: "Ce n’était pas toi\u{00A0}?",
                    answer: "Tu peux simplement ignorer cet e-mail.",
                },
            },
            Locale::Tr => Self {
                locale,
                subject: "Bu e-posta adresiyle zaten bir Olauda hesabı var".to_owned(),
                preheader: "İkinci bir hesap için kullanılamaz.",
                heading: "Adres kullanımda",
                text: "Başka bir Olauda hesabında bu e-posta adresi kullanılmak istendi. Adres zaten senin hesabına ait, bu yüzden hiçbir şey değişmedi.",
                code: None,
                note: Some("Orada kullanmak için önce bu hesabın adresini değiştir veya hesabı sil.".to_owned()),
                advice: Advice {
                    question: "Bunu sen yapmadın mı?",
                    answer: "Bu e-postayı güvenle yok sayabilirsin.",
                },
            },
        }
    }

    /// In English, like everything for superadmins.
    pub fn alert(lines: &[String]) -> Self {
        Self {
            locale: Locale::En,
            subject: match lines {
                [line] => line.clone(),
                _ => format!("{} things need attention", lines.len()),
            },
            preheader: "From the superadmin overview.",
            heading: "Needs Attention",
            text: "This came up in the superadmin overview:",
            code: None,
            note: Some(lines.join("\n")),
            advice: Advice {
                question: "Where to look?",
                answer: "Open https://app.olauda.com/admin. There is a reminder every day for as long as a problem lasts.",
            },
        }
    }

    pub fn security_notice(locale: Locale, event: SecurityNotice) -> Self {
        let notice = event.notice(locale);

        Self {
            locale,
            subject: notice.subject.to_owned(),
            preheader: notice.preheader,
            heading: notice.subject,
            text: notice.text,
            code: None,
            note: event.note(locale),
            advice: event.advice(locale),
        }
    }
}

/// A change to how an account is secured. The owner is told about every one,
/// so a change they did not make cannot go unnoticed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecurityNotice {
    /// Sent to the address the account no longer has.
    EmailChanged,
    PasswordChanged,
    PasswordSet,
    PasswordRemoved,
    PasswordReset,
    TwoFactorEnabled,
    TwoFactorDisabled,
    TwoFactorResetBySupport,
    RecoveryCodesRegenerated,
    RecoveryCodeUsed {
        remaining: usize,
    },
    PasskeyAdded,
    PasskeyRemoved,
    GoogleLinked,
    GoogleUnlinked,
    AppleLinked,
    AppleUnlinked,
}

struct NoticeText {
    subject: &'static str,
    preheader: &'static str,
    text: &'static str,
}

const ADVICE_DE: Advice = Advice {
    question: "Warst du das nicht?",
    answer: "Setze dein Passwort zurück, melde in den Kontoeinstellungen unter Sicherheit alle anderen Geräte ab und schreib an contact@olauda.com.",
};
const ADVICE_EN: Advice = Advice {
    question: "Wasn’t you?",
    answer: "Reset your password, sign out all other devices under Security in your account settings, and write to contact@olauda.com.",
};
const ADVICE_ES: Advice = Advice {
    question: "¿No fuiste tú?",
    answer: "Restablece tu contraseña, cierra la sesión en todos los demás dispositivos en Seguridad dentro de la configuración de tu cuenta y escribe a contact@olauda.com.",
};
const ADVICE_FR: Advice = Advice {
    question: "Ce n’était pas toi\u{00A0}?",
    answer: "Réinitialise ton mot de passe, déconnecte tous les autres appareils dans les paramètres de ton compte sous Sécurité et écris à contact@olauda.com.",
};
const ADVICE_TR: Advice = Advice {
    question: "Bunu sen yapmadın mı?",
    answer: "Şifreni sıfırla, hesap ayarlarında Güvenlik altında diğer tüm cihazların oturumunu kapat ve contact@olauda.com adresine yaz.",
};

/// The old address can no longer reset anything, so only support can help.
const FORMER_ADDRESS_ADVICE_DE: Advice = Advice {
    question: "Warst du das nicht?",
    answer: "Schreib sofort an contact@olauda.com. Diese Adresse kann dein Passwort nicht mehr zurücksetzen.",
};
const FORMER_ADDRESS_ADVICE_EN: Advice = Advice {
    question: "Wasn’t you?",
    answer: "Write to contact@olauda.com right away. This address can no longer reset your password.",
};
const FORMER_ADDRESS_ADVICE_ES: Advice = Advice {
    question: "¿No fuiste tú?",
    answer: "Escribe de inmediato a contact@olauda.com. Esta dirección ya no sirve para restablecer tu contraseña.",
};
const FORMER_ADDRESS_ADVICE_FR: Advice = Advice {
    question: "Ce n’était pas toi\u{00A0}?",
    answer: "Écris tout de suite à contact@olauda.com. Cette adresse ne permet plus de réinitialiser ton mot de passe.",
};
const FORMER_ADDRESS_ADVICE_TR: Advice = Advice {
    question: "Bunu sen yapmadın mı?",
    answer: "Hemen contact@olauda.com adresine yaz. Bu adresle artık şifreni sıfırlayamazsın.",
};

const SUPPORT_ADVICE_DE: Advice = Advice {
    question: "Du hast das nicht beim Olauda-Support angefragt?",
    answer: "Dann schreib sofort an contact@olauda.com.",
};
const SUPPORT_ADVICE_EN: Advice = Advice {
    question: "Didn’t ask Olauda support for this?",
    answer: "Then write to contact@olauda.com right away.",
};
const SUPPORT_ADVICE_ES: Advice = Advice {
    question: "¿No le pediste esto al soporte de Olauda?",
    answer: "Escribe de inmediato a contact@olauda.com.",
};
const SUPPORT_ADVICE_FR: Advice = Advice {
    question: "Tu n’as pas demandé cela à l’assistance Olauda\u{00A0}?",
    answer: "Écris tout de suite à contact@olauda.com.",
};
const SUPPORT_ADVICE_TR: Advice = Advice {
    question: "Bunu Olauda desteğinden sen istemedin mi?",
    answer: "Öyleyse hemen contact@olauda.com adresine yaz.",
};

impl SecurityNotice {
    fn notice(self, locale: Locale) -> NoticeText {
        let (subject, preheader, text) = match (self, locale) {
            (Self::EmailChanged, Locale::De) => (
                "Deine E-Mail-Adresse wurde geändert",
                "Die E-Mail-Adresse deines Olauda-Kontos wurde geändert.",
                "Soeben wurde die E-Mail-Adresse deines Kontos geändert. Mit dieser Adresse und deinem Passwort kannst du dich nicht mehr anmelden.",
            ),
            (Self::EmailChanged, Locale::En) => (
                "Your email address was changed",
                "The email address of your Olauda account was changed.",
                "The email address of your account was just changed. You can no longer sign in with this address and your password.",
            ),
            (Self::EmailChanged, Locale::Es) => (
                "Se cambió tu dirección de correo electrónico",
                "Se cambió la dirección de correo electrónico de tu cuenta de Olauda.",
                "Se acaba de cambiar la dirección de correo electrónico de tu cuenta. Ya no puedes iniciar sesión con esta dirección y tu contraseña.",
            ),
            (Self::EmailChanged, Locale::Fr) => (
                "Ton adresse e-mail a été modifiée",
                "L’adresse e-mail de ton compte Olauda a été modifiée.",
                "L’adresse e-mail de ton compte vient d’être modifiée. Tu ne peux plus te connecter avec cette adresse et ton mot de passe.",
            ),
            (Self::EmailChanged, Locale::Tr) => (
                "E-posta adresin değiştirildi",
                "Olauda hesabının e-posta adresi değiştirildi.",
                "Hesabının e-posta adresi az önce değiştirildi. Artık bu adres ve şifrenle oturum açamazsın.",
            ),
            (Self::PasswordChanged, Locale::De) => (
                "Dein Passwort wurde geändert",
                "Das Passwort deines Olauda-Kontos wurde geändert.",
                "Soeben wurde das Passwort deines Kontos geändert. Alle anderen Geräte wurden abgemeldet.",
            ),
            (Self::PasswordChanged, Locale::En) => (
                "Your password was changed",
                "The password of your Olauda account was changed.",
                "The password of your account was just changed. All other devices were signed out.",
            ),
            (Self::PasswordChanged, Locale::Es) => (
                "Se cambió tu contraseña",
                "Se cambió la contraseña de tu cuenta de Olauda.",
                "Se acaba de cambiar la contraseña de tu cuenta. Se cerró la sesión en todos los demás dispositivos.",
            ),
            (Self::PasswordChanged, Locale::Fr) => (
                "Ton mot de passe a été modifié",
                "Le mot de passe de ton compte Olauda a été modifié.",
                "Le mot de passe de ton compte vient d’être modifié. Tous les autres appareils ont été déconnectés.",
            ),
            (Self::PasswordChanged, Locale::Tr) => (
                "Şifren değiştirildi",
                "Olauda hesabının şifresi değiştirildi.",
                "Hesabının şifresi az önce değiştirildi. Diğer tüm cihazların oturumu kapatıldı.",
            ),
            (Self::PasswordSet, Locale::De) => (
                "Für dein Konto wurde ein Passwort festgelegt",
                "Dein Olauda-Konto hat jetzt ein Passwort.",
                "Soeben wurde für dein Konto ein Passwort festgelegt. Du kannst dich jetzt auch mit E-Mail-Adresse und Passwort anmelden.",
            ),
            (Self::PasswordSet, Locale::En) => (
                "A password was set for your account",
                "Your Olauda account now has a password.",
                "A password was just set for your account. You can now also sign in with your email address and password.",
            ),
            (Self::PasswordSet, Locale::Es) => (
                "Se estableció una contraseña para tu cuenta",
                "Tu cuenta de Olauda ahora tiene una contraseña.",
                "Se acaba de establecer una contraseña para tu cuenta. Ahora también puedes iniciar sesión con tu dirección de correo electrónico y contraseña.",
            ),
            (Self::PasswordSet, Locale::Fr) => (
                "Un mot de passe a été défini pour ton compte",
                "Ton compte Olauda dispose maintenant d’un mot de passe.",
                "Un mot de passe vient d’être défini pour ton compte. Tu peux maintenant aussi te connecter avec ton adresse e-mail et ton mot de passe.",
            ),
            (Self::PasswordSet, Locale::Tr) => (
                "Hesabın için bir şifre belirlendi",
                "Olauda hesabında artık bir şifre var.",
                "Hesabın için az önce bir şifre belirlendi. Artık e-posta adresin ve şifrenle de oturum açabilirsin.",
            ),
            (Self::PasswordRemoved, Locale::De) => (
                "Das Passwort deines Kontos wurde entfernt",
                "Dein Olauda-Konto hat kein Passwort mehr.",
                "Soeben wurde das Passwort deines Kontos entfernt. Du meldest dich jetzt mit einem Passkey, mit Google oder mit Apple an. Alle anderen Geräte wurden abgemeldet.",
            ),
            (Self::PasswordRemoved, Locale::En) => (
                "The password of your account was removed",
                "Your Olauda account no longer has a password.",
                "The password of your account was just removed. You now sign in with a passkey, with Google, or with Apple. All other devices were signed out.",
            ),
            (Self::PasswordRemoved, Locale::Es) => (
                "Se quitó la contraseña de tu cuenta",
                "Tu cuenta de Olauda ya no tiene contraseña.",
                "Se acaba de quitar la contraseña de tu cuenta. Ahora inicias sesión con una llave de acceso, con Google o con Apple. Se cerró la sesión en todos los demás dispositivos.",
            ),
            (Self::PasswordRemoved, Locale::Fr) => (
                "Le mot de passe de ton compte a été retiré",
                "Ton compte Olauda n’a plus de mot de passe.",
                "Le mot de passe de ton compte vient d’être retiré. Tu te connectes maintenant avec une clé d’accès, avec Google ou avec Apple. Tous les autres appareils ont été déconnectés.",
            ),
            (Self::PasswordRemoved, Locale::Tr) => (
                "Hesabının şifresi kaldırıldı",
                "Olauda hesabında artık şifre yok.",
                "Hesabının şifresi az önce kaldırıldı. Artık bir geçiş anahtarıyla, Google ile veya Apple ile oturum açarsın. Diğer tüm cihazların oturumu kapatıldı.",
            ),
            (Self::PasswordReset, Locale::De) => (
                "Dein Passwort wurde zurückgesetzt",
                "Das Passwort deines Olauda-Kontos wurde zurückgesetzt.",
                "Soeben wurde das Passwort deines Kontos mit einem per E-Mail gesendeten Code zurückgesetzt. Alle Geräte wurden abgemeldet. Zwei-Faktor-Authentifizierung und Passkeys bleiben unverändert.",
            ),
            (Self::PasswordReset, Locale::En) => (
                "Your password was reset",
                "The password of your Olauda account was reset.",
                "The password of your account was just reset with a code sent by email. All devices were signed out. Two-factor authentication and passkeys stay as they were.",
            ),
            (Self::PasswordReset, Locale::Es) => (
                "Se restableció tu contraseña",
                "Se restableció la contraseña de tu cuenta de Olauda.",
                "Se acaba de restablecer la contraseña de tu cuenta con un código enviado por correo electrónico. Se cerró la sesión en todos los dispositivos. La autenticación de dos factores y las llaves de acceso siguen igual.",
            ),
            (Self::PasswordReset, Locale::Fr) => (
                "Ton mot de passe a été réinitialisé",
                "Le mot de passe de ton compte Olauda a été réinitialisé.",
                "Le mot de passe de ton compte vient d’être réinitialisé à l’aide d’un code envoyé par e-mail. Tous les appareils ont été déconnectés. L’authentification à deux facteurs et les clés d’accès restent inchangées.",
            ),
            (Self::PasswordReset, Locale::Tr) => (
                "Şifren sıfırlandı",
                "Olauda hesabının şifresi sıfırlandı.",
                "Hesabının şifresi az önce e-postayla gönderilen bir kodla sıfırlandı. Tüm cihazların oturumu kapatıldı. İki faktörlü kimlik doğrulama ve geçiş anahtarları olduğu gibi kalır.",
            ),
            (Self::TwoFactorEnabled, Locale::De) => (
                "Zwei-Faktor-Authentifizierung eingeschaltet",
                "Dein Olauda-Konto ist jetzt mit einem zweiten Faktor geschützt.",
                "Soeben wurde für dein Konto die Zwei-Faktor-Authentifizierung eingeschaltet. Bewahre deine Wiederherstellungscodes sicher auf: Mit ihnen meldest du dich an, falls du deine Authenticator-App nicht verwenden kannst.",
            ),
            (Self::TwoFactorEnabled, Locale::En) => (
                "Two-factor authentication turned on",
                "Your Olauda account is now protected by a second factor.",
                "Two-factor authentication was just turned on for your account. Keep your recovery codes somewhere safe: they let you sign in if you can’t use your authenticator app.",
            ),
            (Self::TwoFactorEnabled, Locale::Es) => (
                "Autenticación de dos factores activada",
                "Tu cuenta de Olauda ahora está protegida con un segundo factor.",
                "Se acaba de activar la autenticación de dos factores en tu cuenta. Guarda tus códigos de recuperación en un lugar seguro: te permiten iniciar sesión si no puedes usar tu app de autenticación.",
            ),
            (Self::TwoFactorEnabled, Locale::Fr) => (
                "Authentification à deux facteurs activée",
                "Ton compte Olauda est maintenant protégé par un deuxième facteur.",
                "L’authentification à deux facteurs vient d’être activée pour ton compte. Conserve tes codes de récupération en lieu sûr\u{00A0}: ils te permettent de te connecter si tu ne peux pas utiliser ton application d’authentification.",
            ),
            (Self::TwoFactorEnabled, Locale::Tr) => (
                "İki faktörlü kimlik doğrulama açıldı",
                "Olauda hesabın artık ikinci bir faktörle korunuyor.",
                "Hesabın için iki faktörlü kimlik doğrulama az önce açıldı. Kurtarma kodlarını güvenli bir yerde sakla: Kimlik doğrulama uygulamanı kullanamazsan bu kodlarla oturum açabilirsin.",
            ),
            (Self::TwoFactorDisabled, Locale::De) => (
                "Zwei-Faktor-Authentifizierung ausgeschaltet",
                "Dein Olauda-Konto ist nicht mehr mit einem zweiten Faktor geschützt.",
                "Soeben wurde die Zwei-Faktor-Authentifizierung deines Kontos ausgeschaltet. Deine Wiederherstellungscodes funktionieren nicht mehr.",
            ),
            (Self::TwoFactorDisabled, Locale::En) => (
                "Two-factor authentication turned off",
                "Your Olauda account is no longer protected by a second factor.",
                "Two-factor authentication was just turned off for your account. Your recovery codes no longer work.",
            ),
            (Self::TwoFactorDisabled, Locale::Es) => (
                "Autenticación de dos factores desactivada",
                "Tu cuenta de Olauda ya no está protegida con un segundo factor.",
                "Se acaba de desactivar la autenticación de dos factores en tu cuenta. Tus códigos de recuperación ya no funcionan.",
            ),
            (Self::TwoFactorDisabled, Locale::Fr) => (
                "Authentification à deux facteurs désactivée",
                "Ton compte Olauda n’est plus protégé par un deuxième facteur.",
                "L’authentification à deux facteurs de ton compte vient d’être désactivée. Tes codes de récupération ne fonctionnent plus.",
            ),
            (Self::TwoFactorDisabled, Locale::Tr) => (
                "İki faktörlü kimlik doğrulama kapatıldı",
                "Olauda hesabın artık ikinci bir faktörle korunmuyor.",
                "Hesabın için iki faktörlü kimlik doğrulama az önce kapatıldı. Kurtarma kodların artık çalışmaz.",
            ),
            (Self::TwoFactorResetBySupport, Locale::De) => (
                "Zwei-Faktor-Authentifizierung zurückgesetzt",
                "Der Olauda-Support hat die Zwei-Faktor-Authentifizierung deines Kontos zurückgesetzt.",
                "Der Olauda-Support hat die Zwei-Faktor-Authentifizierung deines Kontos zurückgesetzt. Du kannst sie in den Kontoeinstellungen unter Sicherheit neu einrichten.",
            ),
            (Self::TwoFactorResetBySupport, Locale::En) => (
                "Two-factor authentication reset",
                "Olauda support reset the two-factor authentication of your account.",
                "Olauda support reset the two-factor authentication of your account. You can set it up again under Security in your account settings.",
            ),
            (Self::TwoFactorResetBySupport, Locale::Es) => (
                "Autenticación de dos factores restablecida",
                "El soporte de Olauda restableció la autenticación de dos factores de tu cuenta.",
                "El soporte de Olauda restableció la autenticación de dos factores de tu cuenta. Puedes volver a configurarla en Seguridad dentro de la configuración de tu cuenta.",
            ),
            (Self::TwoFactorResetBySupport, Locale::Fr) => (
                "Authentification à deux facteurs réinitialisée",
                "L’assistance Olauda a réinitialisé l’authentification à deux facteurs de ton compte.",
                "L’assistance Olauda a réinitialisé l’authentification à deux facteurs de ton compte. Tu peux la configurer de nouveau dans les paramètres de ton compte sous Sécurité.",
            ),
            (Self::TwoFactorResetBySupport, Locale::Tr) => (
                "İki faktörlü kimlik doğrulama sıfırlandı",
                "Olauda desteği hesabının iki faktörlü kimlik doğrulamasını sıfırladı.",
                "Olauda desteği hesabının iki faktörlü kimlik doğrulamasını sıfırladı. Hesap ayarlarında Güvenlik altında yeniden kurabilirsin.",
            ),
            (Self::RecoveryCodesRegenerated, Locale::De) => (
                "Neue Wiederherstellungscodes erstellt",
                "Für dein Olauda-Konto wurden neue Wiederherstellungscodes erstellt.",
                "Soeben wurden für dein Konto neue Wiederherstellungscodes erstellt. Die bisherigen Codes funktionieren nicht mehr.",
            ),
            (Self::RecoveryCodesRegenerated, Locale::En) => (
                "New recovery codes created",
                "New recovery codes were created for your Olauda account.",
                "New recovery codes were just created for your account. Your previous codes no longer work.",
            ),
            (Self::RecoveryCodesRegenerated, Locale::Es) => (
                "Se crearon nuevos códigos de recuperación",
                "Se crearon nuevos códigos de recuperación para tu cuenta de Olauda.",
                "Se acaban de crear nuevos códigos de recuperación para tu cuenta. Tus códigos anteriores ya no funcionan.",
            ),
            (Self::RecoveryCodesRegenerated, Locale::Fr) => (
                "Nouveaux codes de récupération créés",
                "De nouveaux codes de récupération ont été créés pour ton compte Olauda.",
                "De nouveaux codes de récupération viennent d’être créés pour ton compte. Tes anciens codes ne fonctionnent plus.",
            ),
            (Self::RecoveryCodesRegenerated, Locale::Tr) => (
                "Yeni kurtarma kodları oluşturuldu",
                "Olauda hesabın için yeni kurtarma kodları oluşturuldu.",
                "Hesabın için az önce yeni kurtarma kodları oluşturuldu. Önceki kodların artık çalışmaz.",
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::De) => (
                "Wiederherstellungscode verwendet",
                "Für dein Olauda-Konto wurde ein Wiederherstellungscode verwendet.",
                "Soeben wurde für dein Konto ein Wiederherstellungscode anstelle der Authenticator-App verwendet. Jeder Code funktioniert nur einmal.",
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::En) => (
                "Recovery code used",
                "A recovery code was used for your Olauda account.",
                "A recovery code was just used for your account instead of the authenticator app. Each code works only once.",
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::Es) => (
                "Código de recuperación usado",
                "Se usó un código de recuperación en tu cuenta de Olauda.",
                "Se acaba de usar un código de recuperación en tu cuenta en lugar de la app de autenticación. Cada código funciona una sola vez.",
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::Fr) => (
                "Code de récupération utilisé",
                "Un code de récupération a été utilisé pour ton compte Olauda.",
                "Un code de récupération vient d’être utilisé pour ton compte à la place de l’application d’authentification. Chaque code ne fonctionne qu’une seule fois.",
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::Tr) => (
                "Kurtarma kodu kullanıldı",
                "Olauda hesabın için bir kurtarma kodu kullanıldı.",
                "Hesabın için kimlik doğrulama uygulaması yerine az önce bir kurtarma kodu kullanıldı. Her kod yalnızca bir kez çalışır.",
            ),
            (Self::PasskeyAdded, Locale::De) => (
                "Neuer Passkey hinzugefügt",
                "Deinem Olauda-Konto wurde ein Passkey hinzugefügt.",
                "Soeben wurde deinem Konto ein neuer Passkey hinzugefügt. Mit ihm kann man sich ohne Passwort anmelden.",
            ),
            (Self::PasskeyAdded, Locale::En) => (
                "New passkey added",
                "A passkey was added to your Olauda account.",
                "A new passkey was just added to your account. It can be used to sign in without a password.",
            ),
            (Self::PasskeyAdded, Locale::Es) => (
                "Nueva llave de acceso agregada",
                "Se agregó una llave de acceso a tu cuenta de Olauda.",
                "Se acaba de agregar una nueva llave de acceso a tu cuenta. Se puede usar para iniciar sesión sin contraseña.",
            ),
            (Self::PasskeyAdded, Locale::Fr) => (
                "Nouvelle clé d’accès ajoutée",
                "Une clé d’accès a été ajoutée à ton compte Olauda.",
                "Une nouvelle clé d’accès vient d’être ajoutée à ton compte. Elle permet de se connecter sans mot de passe.",
            ),
            (Self::PasskeyAdded, Locale::Tr) => (
                "Yeni geçiş anahtarı eklendi",
                "Olauda hesabına bir geçiş anahtarı eklendi.",
                "Hesabına az önce yeni bir geçiş anahtarı eklendi. Bu anahtarla şifre olmadan oturum açılabilir.",
            ),
            (Self::PasskeyRemoved, Locale::De) => (
                "Passkey entfernt",
                "Aus deinem Olauda-Konto wurde ein Passkey entfernt.",
                "Soeben wurde ein Passkey aus deinem Konto entfernt. Mit ihm ist keine Anmeldung mehr möglich.",
            ),
            (Self::PasskeyRemoved, Locale::En) => (
                "Passkey removed",
                "A passkey was removed from your Olauda account.",
                "A passkey was just removed from your account. It can no longer be used to sign in.",
            ),
            (Self::PasskeyRemoved, Locale::Es) => (
                "Llave de acceso quitada",
                "Se quitó una llave de acceso de tu cuenta de Olauda.",
                "Se acaba de quitar una llave de acceso de tu cuenta. Ya no se puede usar para iniciar sesión.",
            ),
            (Self::PasskeyRemoved, Locale::Fr) => (
                "Clé d’accès retirée",
                "Une clé d’accès a été retirée de ton compte Olauda.",
                "Une clé d’accès vient d’être retirée de ton compte. Elle ne permet plus de se connecter.",
            ),
            (Self::PasskeyRemoved, Locale::Tr) => (
                "Geçiş anahtarı kaldırıldı",
                "Olauda hesabından bir geçiş anahtarı kaldırıldı.",
                "Hesabından az önce bir geçiş anahtarı kaldırıldı. Bu anahtarla artık oturum açılamaz.",
            ),
            (Self::GoogleLinked, Locale::De) => (
                "Google-Konto verknüpft",
                "Dein Olauda-Konto wurde mit einem Google-Konto verknüpft.",
                "Soeben wurde dein Konto mit einem Google-Konto verknüpft. Damit kann man sich mit Google anmelden.",
            ),
            (Self::GoogleLinked, Locale::En) => (
                "Google account linked",
                "Your Olauda account was linked to a Google account.",
                "Your account was just linked to a Google account, which can now be used to sign in.",
            ),
            (Self::GoogleLinked, Locale::Es) => (
                "Cuenta de Google vinculada",
                "Tu cuenta de Olauda se vinculó a una cuenta de Google.",
                "Tu cuenta se acaba de vincular a una cuenta de Google, que ahora se puede usar para iniciar sesión.",
            ),
            (Self::GoogleLinked, Locale::Fr) => (
                "Compte Google associé",
                "Ton compte Olauda a été associé à un compte Google.",
                "Ton compte vient d’être associé à un compte Google, qui peut maintenant être utilisé pour se connecter.",
            ),
            (Self::GoogleLinked, Locale::Tr) => (
                "Google hesabı bağlandı",
                "Olauda hesabın bir Google hesabına bağlandı.",
                "Hesabın az önce bir Google hesabına bağlandı; artık Google ile oturum açılabilir.",
            ),
            (Self::GoogleUnlinked, Locale::De) => (
                "Google-Konto getrennt",
                "Die Verknüpfung deines Olauda-Kontos mit Google wurde aufgehoben.",
                "Soeben wurde die Verknüpfung deines Kontos mit Google aufgehoben. Eine Anmeldung mit Google ist nicht mehr möglich.",
            ),
            (Self::GoogleUnlinked, Locale::En) => (
                "Google account unlinked",
                "Your Olauda account was unlinked from Google.",
                "Your account was just unlinked from Google. Signing in with Google is no longer possible.",
            ),
            (Self::GoogleUnlinked, Locale::Es) => (
                "Cuenta de Google desvinculada",
                "Tu cuenta de Olauda se desvinculó de Google.",
                "Tu cuenta se acaba de desvincular de Google. Ya no es posible iniciar sesión con Google.",
            ),
            (Self::GoogleUnlinked, Locale::Fr) => (
                "Compte Google dissocié",
                "Ton compte Olauda a été dissocié de Google.",
                "Ton compte vient d’être dissocié de Google. La connexion avec Google n’est plus possible.",
            ),
            (Self::GoogleUnlinked, Locale::Tr) => (
                "Google hesabının bağlantısı kaldırıldı",
                "Olauda hesabının Google bağlantısı kaldırıldı.",
                "Hesabının Google bağlantısı az önce kaldırıldı. Artık Google ile oturum açılamaz.",
            ),
            (Self::AppleLinked, Locale::De) => (
                "Apple Account verknüpft",
                "Dein Olauda-Konto wurde mit einem Apple Account verknüpft.",
                "Soeben wurde dein Konto mit einem Apple Account verknüpft. Damit kann man sich mit Apple anmelden.",
            ),
            (Self::AppleLinked, Locale::En) => (
                "Apple Account linked",
                "Your Olauda account was linked to an Apple Account.",
                "Your account was just linked to an Apple Account, which can now be used to sign in.",
            ),
            (Self::AppleLinked, Locale::Es) => (
                "Cuenta de Apple vinculada",
                "Tu cuenta de Olauda se vinculó a una cuenta de Apple.",
                "Tu cuenta se acaba de vincular a una cuenta de Apple, que ahora se puede usar para iniciar sesión.",
            ),
            (Self::AppleLinked, Locale::Fr) => (
                "Compte Apple associé",
                "Ton compte Olauda a été associé à un compte Apple.",
                "Ton compte vient d’être associé à un compte Apple, qui peut maintenant être utilisé pour se connecter.",
            ),
            (Self::AppleLinked, Locale::Tr) => (
                "Apple hesabı bağlandı",
                "Olauda hesabın bir Apple hesabına bağlandı.",
                "Hesabın az önce bir Apple hesabına bağlandı; artık Apple ile oturum açılabilir.",
            ),
            (Self::AppleUnlinked, Locale::De) => (
                "Apple Account getrennt",
                "Die Verknüpfung deines Olauda-Kontos mit Apple wurde aufgehoben.",
                "Soeben wurde die Verknüpfung deines Kontos mit Apple aufgehoben. Eine Anmeldung mit Apple ist nicht mehr möglich.",
            ),
            (Self::AppleUnlinked, Locale::En) => (
                "Apple Account unlinked",
                "Your Olauda account was unlinked from Apple.",
                "Your account was just unlinked from Apple. Signing in with Apple is no longer possible.",
            ),
            (Self::AppleUnlinked, Locale::Es) => (
                "Cuenta de Apple desvinculada",
                "Tu cuenta de Olauda se desvinculó de Apple.",
                "Tu cuenta se acaba de desvincular de Apple. Ya no es posible iniciar sesión con Apple.",
            ),
            (Self::AppleUnlinked, Locale::Fr) => (
                "Compte Apple dissocié",
                "Ton compte Olauda a été dissocié d’Apple.",
                "Ton compte vient d’être dissocié d’Apple. La connexion avec Apple n’est plus possible.",
            ),
            (Self::AppleUnlinked, Locale::Tr) => (
                "Apple hesabının bağlantısı kaldırıldı",
                "Olauda hesabının Apple bağlantısı kaldırıldı.",
                "Hesabının Apple bağlantısı az önce kaldırıldı. Artık Apple ile oturum açılamaz.",
            ),
        };

        NoticeText {
            subject,
            preheader,
            text,
        }
    }

    fn advice(self, locale: Locale) -> Advice {
        match (self, locale) {
            (Self::EmailChanged, Locale::De) => FORMER_ADDRESS_ADVICE_DE,
            (Self::EmailChanged, Locale::En) => FORMER_ADDRESS_ADVICE_EN,
            (Self::EmailChanged, Locale::Es) => FORMER_ADDRESS_ADVICE_ES,
            (Self::EmailChanged, Locale::Fr) => FORMER_ADDRESS_ADVICE_FR,
            (Self::EmailChanged, Locale::Tr) => FORMER_ADDRESS_ADVICE_TR,
            (Self::TwoFactorResetBySupport, Locale::De) => SUPPORT_ADVICE_DE,
            (Self::TwoFactorResetBySupport, Locale::En) => SUPPORT_ADVICE_EN,
            (Self::TwoFactorResetBySupport, Locale::Es) => SUPPORT_ADVICE_ES,
            (Self::TwoFactorResetBySupport, Locale::Fr) => SUPPORT_ADVICE_FR,
            (Self::TwoFactorResetBySupport, Locale::Tr) => SUPPORT_ADVICE_TR,
            (_, Locale::De) => ADVICE_DE,
            (_, Locale::En) => ADVICE_EN,
            (_, Locale::Es) => ADVICE_ES,
            (_, Locale::Fr) => ADVICE_FR,
            (_, Locale::Tr) => ADVICE_TR,
        }
    }

    fn note(self, locale: Locale) -> Option<String> {
        let Self::RecoveryCodeUsed { remaining } = self else {
            return None;
        };

        Some(match (locale, remaining) {
            (Locale::De, 0) => "Du hast keine Wiederherstellungscodes mehr. Erstelle in den Kontoeinstellungen neue, damit du dich auch ohne Authenticator-App anmelden kannst.".to_owned(),
            (Locale::De, 1) => "Dir bleibt noch ein Wiederherstellungscode. In den Kontoeinstellungen kannst du jederzeit neue erstellen.".to_owned(),
            (Locale::De, _) => format!(
                "Dir bleiben noch {remaining} Wiederherstellungscodes. In den Kontoeinstellungen kannst du jederzeit neue erstellen."
            ),
            (Locale::En, 0) => "You have no recovery codes left. Create new ones in your account settings so you can sign in without your authenticator app.".to_owned(),
            (Locale::En, 1) => "You have one recovery code left. You can create new ones in your account settings at any time.".to_owned(),
            (Locale::En, _) => format!(
                "You have {remaining} recovery codes left. You can create new ones in your account settings at any time."
            ),
            (Locale::Es, 0) => "No te quedan códigos de recuperación. Crea nuevos en la configuración de tu cuenta para poder iniciar sesión sin tu app de autenticación.".to_owned(),
            (Locale::Es, 1) => "Te queda un código de recuperación. Puedes crear nuevos en la configuración de tu cuenta en cualquier momento.".to_owned(),
            (Locale::Es, _) => format!(
                "Te quedan {remaining} códigos de recuperación. Puedes crear nuevos en la configuración de tu cuenta en cualquier momento."
            ),
            (Locale::Fr, 0) => "Il ne te reste plus aucun code de récupération. Crées-en de nouveaux dans les paramètres de ton compte pour pouvoir te connecter sans ton application d’authentification.".to_owned(),
            (Locale::Fr, 1) => "Il te reste un code de récupération. Tu peux en créer de nouveaux à tout moment dans les paramètres de ton compte.".to_owned(),
            (Locale::Fr, _) => format!(
                "Il te reste {remaining} codes de récupération. Tu peux en créer de nouveaux à tout moment dans les paramètres de ton compte."
            ),
            (Locale::Tr, 0) => "Hiç kurtarma kodun kalmadı. Kimlik doğrulama uygulaman olmadan oturum açabilmek için hesap ayarlarında yenilerini oluştur.".to_owned(),
            (Locale::Tr, 1) => "Bir kurtarma kodun kaldı. Hesap ayarlarında istediğin zaman yenilerini oluşturabilirsin.".to_owned(),
            (Locale::Tr, _) => format!(
                "{remaining} kurtarma kodun kaldı. Hesap ayarlarında istediğin zaman yenilerini oluşturabilirsin."
            ),
        })
    }
}
