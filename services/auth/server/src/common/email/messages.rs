use crate::common::locale::Locale;

pub(super) const CONTACT_EMAIL: &str = "contact@olauda.com";

/// Links point at the public homepage in every environment: the legal pages
/// only exist there, and languages without localized homepage routes link to
/// the English legal pages.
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
                sender: "Olauda · Berlin, Deutschland",
            },
            Locale::En => Self {
                privacy_label: "Privacy Policy",
                privacy_url: "https://olauda.com/legal/privacy-policy",
                imprint_label: "Legal Notice",
                imprint_url: "https://olauda.com/legal/imprint",
                contact_label: "Contact",
                automated_notice: "This email was sent automatically. Replies to it aren’t read.",
                sender: "Olauda · Berlin, Germany",
            },
            Locale::Es => Self {
                privacy_label: "Política de privacidad",
                privacy_url: "https://olauda.com/legal/privacy-policy",
                imprint_label: "Aviso legal",
                imprint_url: "https://olauda.com/legal/imprint",
                contact_label: "Contacto",
                automated_notice: "Este correo electrónico se envió automáticamente. Las respuestas no se leen.",
                sender: "Olauda · Berlín, Alemania",
            },
            Locale::Fr => Self {
                privacy_label: "Politique de confidentialité",
                privacy_url: "https://olauda.com/legal/privacy-policy",
                imprint_label: "Mentions légales",
                imprint_url: "https://olauda.com/legal/imprint",
                contact_label: "Contact",
                automated_notice: "Cet e-mail a été envoyé automatiquement. Les réponses à ce message ne sont pas lues.",
                sender: "Olauda · Berlin, Allemagne",
            },
            Locale::Tr => Self {
                privacy_label: "Gizlilik politikası",
                privacy_url: "https://olauda.com/legal/privacy-policy",
                imprint_label: "Yasal bildirim",
                imprint_url: "https://olauda.com/legal/imprint",
                contact_label: "İletişim",
                automated_notice: "Bu e-posta otomatik olarak gönderildi. Buna verilen yanıtlar okunmaz.",
                sender: "Olauda · Berlin, Almanya",
            },
        }
    }
}

pub(super) struct Message {
    pub locale: Locale,
    pub subject: String,
    pub preheader: &'static str,
    pub heading: &'static str,
    pub paragraphs: &'static [&'static str],
    pub code: Option<String>,
    pub note: Option<String>,
    pub disclaimer: Option<&'static str>,
}

impl Message {
    pub fn verification(locale: Locale, code: &str, valid_hours: u64) -> Self {
        match locale {
            Locale::De => Self {
                locale,
                subject: format!("{code} ist dein Olauda-Bestätigungscode"),
                preheader: "Dein Code, um deine E-Mail-Adresse zu bestätigen.",
                heading: "E-Mail bestätigen",
                paragraphs: &[
                    "Willkommen bei Olauda. Gib diesen Code in Olauda ein, um deine E-Mail-Adresse zu bestätigen:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_hours} Stunden gültig.")),
                disclaimer: Some(
                    "Du hast dich nicht bei Olauda registriert? Dann kannst du diese E-Mail einfach ignorieren.",
                ),
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your Olauda confirmation code"),
                preheader: "Your code to confirm your email address.",
                heading: "Confirm Your Email",
                paragraphs: &[
                    "Welcome to Olauda. Enter this code in Olauda to confirm your email address:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_hours} hours.")),
                disclaimer: Some("Didn’t sign up for Olauda? You can safely ignore this email."),
            },
            Locale::Es => Self {
                locale,
                subject: format!("{code} es tu código de confirmación de Olauda"),
                preheader: "Tu código para confirmar tu dirección de correo electrónico.",
                heading: "Confirmar correo electrónico",
                paragraphs: &[
                    "Gracias por registrarte en Olauda. Ingresa este código en Olauda para confirmar tu dirección de correo electrónico:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!("El código es válido durante {valid_hours} horas.")),
                disclaimer: Some(
                    "¿No te registraste en Olauda? Puedes ignorar este correo electrónico.",
                ),
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code de confirmation Olauda"),
                preheader: "Ton code pour confirmer ton adresse e-mail.",
                heading: "Confirmer ton adresse e-mail",
                paragraphs: &[
                    "Bienvenue sur Olauda. Entre ce code dans Olauda pour confirmer ton adresse e-mail\u{00A0}:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!("Ce code est valide pendant {valid_hours} heures.")),
                disclaimer: Some(
                    "Tu n’as pas créé de compte sur Olauda\u{00A0}? Tu peux simplement ignorer cet e-mail.",
                ),
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, Olauda onay kodun"),
                preheader: "E-posta adresini onaylamak için kodun.",
                heading: "E-postanı onayla",
                paragraphs: &[
                    "Olauda’ya hoş geldin. E-posta adresini onaylamak için bu kodu Olauda’da gir:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_hours} saat boyunca geçerli.")),
                disclaimer: Some(
                    "Olauda’ya kaydolmadın mı? Bu e-postayı güvenle yok sayabilirsin.",
                ),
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
                paragraphs: &["Gib diesen Code in Olauda ein, um ein neues Passwort festzulegen:"],
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_minutes} Minuten gültig.")),
                disclaimer: Some(
                    "Du hast kein neues Passwort angefordert? Dann ignoriere diese E-Mail. Dein Passwort bleibt unverändert.",
                ),
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your password reset code"),
                preheader: "Your code to reset your password.",
                heading: "Reset Password",
                paragraphs: &["Enter this code in Olauda to choose a new password:"],
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_minutes} minutes.")),
                disclaimer: Some(
                    "Didn’t request a new password? Then ignore this email. Your password stays the same.",
                ),
            },
            Locale::Es => Self {
                locale,
                subject: format!("{code} es tu código para restablecer tu contraseña"),
                preheader: "Tu código para restablecer tu contraseña.",
                heading: "Restablecer contraseña",
                paragraphs: &["Ingresa este código en Olauda para elegir una nueva contraseña:"],
                code: Some(code.to_owned()),
                note: Some(format!(
                    "El código es válido durante {valid_minutes} minutos."
                )),
                disclaimer: Some(
                    "¿No pediste una nueva contraseña? Ignora este correo electrónico. Tu contraseña sigue siendo la misma.",
                ),
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code de réinitialisation de mot de passe"),
                preheader: "Ton code pour réinitialiser ton mot de passe.",
                heading: "Réinitialiser le mot de passe",
                paragraphs: &[
                    "Entre ce code dans Olauda pour choisir un nouveau mot de passe\u{00A0}:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!(
                    "Ce code est valide pendant {valid_minutes} minutes."
                )),
                disclaimer: Some(
                    "Tu n’as pas demandé de nouveau mot de passe\u{00A0}? Ignore cet e-mail. Ton mot de passe reste inchangé.",
                ),
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, şifre sıfırlama kodun"),
                preheader: "Şifreni sıfırlamak için kodun.",
                heading: "Şifreyi sıfırla",
                paragraphs: &["Yeni bir şifre belirlemek için bu kodu Olauda’da gir:"],
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_minutes} dakika boyunca geçerli.")),
                disclaimer: Some(
                    "Yeni şifre istemedin mi? Öyleyse bu e-postayı yok say. Şifren aynı kalır.",
                ),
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
                paragraphs: &[
                    "Gib diesen Code in Olauda ein, um ein Passwort für dein Konto festzulegen:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!("Der Code ist {valid_minutes} Minuten gültig.")),
                disclaimer: Some(
                    "Du hast das nicht angefordert? Dann kannst du diese E-Mail einfach ignorieren.",
                ),
            },
            Locale::En => Self {
                locale,
                subject: format!("{code} is your code to set a password"),
                preheader: "Your code to set a password for your account.",
                heading: "Set Password",
                paragraphs: &["Enter this code in Olauda to set a password for your account:"],
                code: Some(code.to_owned()),
                note: Some(format!("The code is valid for {valid_minutes} minutes.")),
                disclaimer: Some("Didn’t request this? You can safely ignore this email."),
            },
            Locale::Es => Self {
                locale,
                subject: format!("{code} es tu código para establecer una contraseña"),
                preheader: "Tu código para establecer una contraseña para tu cuenta.",
                heading: "Establecer contraseña",
                paragraphs: &[
                    "Ingresa este código en Olauda para establecer una contraseña para tu cuenta:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!(
                    "El código es válido durante {valid_minutes} minutos."
                )),
                disclaimer: Some("¿No pediste esto? Puedes ignorar este correo electrónico."),
            },
            Locale::Fr => Self {
                locale,
                subject: format!("{code} est ton code pour définir un mot de passe"),
                preheader: "Ton code pour définir un mot de passe pour ton compte.",
                heading: "Définir un mot de passe",
                paragraphs: &[
                    "Entre ce code dans Olauda pour définir un mot de passe pour ton compte\u{00A0}:",
                ],
                code: Some(code.to_owned()),
                note: Some(format!(
                    "Ce code est valide pendant {valid_minutes} minutes."
                )),
                disclaimer: Some(
                    "Tu n’as pas demandé cela\u{00A0}? Tu peux simplement ignorer cet e-mail.",
                ),
            },
            Locale::Tr => Self {
                locale,
                subject: format!("{code}, şifre belirleme kodun"),
                preheader: "Hesabın için şifre belirleme kodun.",
                heading: "Şifre belirle",
                paragraphs: &["Hesabın için bir şifre belirlemek üzere bu kodu Olauda’da gir:"],
                code: Some(code.to_owned()),
                note: Some(format!("Kod {valid_minutes} dakika boyunca geçerli.")),
                disclaimer: Some("Bunu sen istemedin mi? Bu e-postayı güvenle yok sayabilirsin."),
            },
        }
    }

    pub fn security_notice(locale: Locale, event: SecurityNotice) -> Self {
        let notice = event.notice(locale);

        Self {
            locale,
            subject: notice.subject.to_owned(),
            preheader: notice.preheader,
            heading: match locale {
                Locale::De => "Sicherheitshinweis",
                Locale::En => "Security Notice",
                Locale::Es => "Aviso de seguridad",
                Locale::Fr => "Avis de sécurité",
                Locale::Tr => "Güvenlik bildirimi",
            },
            paragraphs: notice.paragraphs,
            code: None,
            note: event.note(locale),
            disclaimer: None,
        }
    }
}

/// A change to how an account is secured. The owner is told about every one,
/// so a change they did not make cannot go unnoticed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecurityNotice {
    PasswordChanged,
    PasswordSet,
    PasswordRemoved,
    PasswordReset,
    TwoFactorEnabled,
    TwoFactorDisabled,
    TwoFactorResetBySupport,
    RecoveryCodesRegenerated,
    RecoveryCodeUsed { remaining: usize },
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
    paragraphs: &'static [&'static str],
}

const ADVICE_DE: &str = "Warst du das nicht? Setze dein Passwort zurück, melde in den Kontoeinstellungen unter Sicherheit alle anderen Geräte ab und schreib an contact@olauda.com.";
const ADVICE_EN: &str = "Wasn’t you? Reset your password, sign out all other devices under Security in your account settings, and write to contact@olauda.com.";
const ADVICE_ES: &str = "¿No fuiste tú? Restablece tu contraseña, cierra la sesión en todos los demás dispositivos en Seguridad dentro de la configuración de tu cuenta y escribe a contact@olauda.com.";
const ADVICE_FR: &str = "Ce n’était pas toi\u{00A0}? Réinitialise ton mot de passe, déconnecte tous les autres appareils dans les paramètres de ton compte sous Sécurité et écris à contact@olauda.com.";
const ADVICE_TR: &str = "Bunu sen yapmadın mı? Şifreni sıfırla, hesap ayarlarında Güvenlik altında diğer tüm cihazların oturumunu kapat ve contact@olauda.com adresine yaz.";

const SUPPORT_ADVICE_DE: &str =
    "Du hast das nicht beim Olauda-Support angefragt? Dann schreib sofort an contact@olauda.com.";
const SUPPORT_ADVICE_EN: &str =
    "Didn’t ask Olauda support for this? Then write to contact@olauda.com right away.";
const SUPPORT_ADVICE_ES: &str =
    "¿No le pediste esto al soporte de Olauda? Escribe de inmediato a contact@olauda.com.";
const SUPPORT_ADVICE_FR: &str = "Tu n’as pas demandé cela à l’assistance Olauda\u{00A0}? Écris tout de suite à contact@olauda.com.";
const SUPPORT_ADVICE_TR: &str =
    "Bunu Olauda desteğinden sen istemedin mi? Öyleyse hemen contact@olauda.com adresine yaz.";

impl SecurityNotice {
    fn notice(self, locale: Locale) -> NoticeText {
        let (subject, preheader, paragraphs): (_, _, &'static [&'static str]) = match (self, locale)
        {
            (Self::PasswordChanged, Locale::De) => (
                "Dein Passwort wurde geändert",
                "Das Passwort deines Olauda-Kontos wurde geändert.",
                &[
                    "Soeben wurde das Passwort deines Kontos geändert. Alle anderen Geräte wurden abgemeldet.",
                    ADVICE_DE,
                ],
            ),
            (Self::PasswordChanged, Locale::En) => (
                "Your password was changed",
                "The password of your Olauda account was changed.",
                &[
                    "The password of your account was just changed. All other devices were signed out.",
                    ADVICE_EN,
                ],
            ),
            (Self::PasswordChanged, Locale::Es) => (
                "Se cambió tu contraseña",
                "Se cambió la contraseña de tu cuenta de Olauda.",
                &[
                    "Se acaba de cambiar la contraseña de tu cuenta. Se cerró la sesión en todos los demás dispositivos.",
                    ADVICE_ES,
                ],
            ),
            (Self::PasswordChanged, Locale::Fr) => (
                "Ton mot de passe a été modifié",
                "Le mot de passe de ton compte Olauda a été modifié.",
                &[
                    "Le mot de passe de ton compte vient d’être modifié. Tous les autres appareils ont été déconnectés.",
                    ADVICE_FR,
                ],
            ),
            (Self::PasswordChanged, Locale::Tr) => (
                "Şifren değiştirildi",
                "Olauda hesabının şifresi değiştirildi.",
                &[
                    "Hesabının şifresi az önce değiştirildi. Diğer tüm cihazların oturumu kapatıldı.",
                    ADVICE_TR,
                ],
            ),
            (Self::PasswordSet, Locale::De) => (
                "Für dein Konto wurde ein Passwort festgelegt",
                "Dein Olauda-Konto hat jetzt ein Passwort.",
                &[
                    "Soeben wurde für dein Konto ein Passwort festgelegt. Du kannst dich jetzt auch mit E-Mail-Adresse und Passwort anmelden.",
                    ADVICE_DE,
                ],
            ),
            (Self::PasswordSet, Locale::En) => (
                "A password was set for your account",
                "Your Olauda account now has a password.",
                &[
                    "A password was just set for your account. You can now also sign in with your email address and password.",
                    ADVICE_EN,
                ],
            ),
            (Self::PasswordSet, Locale::Es) => (
                "Se estableció una contraseña para tu cuenta",
                "Tu cuenta de Olauda ahora tiene una contraseña.",
                &[
                    "Se acaba de establecer una contraseña para tu cuenta. Ahora también puedes iniciar sesión con tu dirección de correo electrónico y contraseña.",
                    ADVICE_ES,
                ],
            ),
            (Self::PasswordSet, Locale::Fr) => (
                "Un mot de passe a été défini pour ton compte",
                "Ton compte Olauda dispose maintenant d’un mot de passe.",
                &[
                    "Un mot de passe vient d’être défini pour ton compte. Tu peux maintenant aussi te connecter avec ton adresse e-mail et ton mot de passe.",
                    ADVICE_FR,
                ],
            ),
            (Self::PasswordSet, Locale::Tr) => (
                "Hesabın için bir şifre belirlendi",
                "Olauda hesabında artık bir şifre var.",
                &[
                    "Hesabın için az önce bir şifre belirlendi. Artık e-posta adresin ve şifrenle de oturum açabilirsin.",
                    ADVICE_TR,
                ],
            ),
            (Self::PasswordRemoved, Locale::De) => (
                "Das Passwort deines Kontos wurde entfernt",
                "Dein Olauda-Konto hat kein Passwort mehr.",
                &[
                    "Soeben wurde das Passwort deines Kontos entfernt. Du meldest dich jetzt mit einem Passkey, mit Google oder mit Apple an. Alle anderen Geräte wurden abgemeldet.",
                    ADVICE_DE,
                ],
            ),
            (Self::PasswordRemoved, Locale::En) => (
                "The password of your account was removed",
                "Your Olauda account no longer has a password.",
                &[
                    "The password of your account was just removed. You now sign in with a passkey, with Google, or with Apple. All other devices were signed out.",
                    ADVICE_EN,
                ],
            ),
            (Self::PasswordRemoved, Locale::Es) => (
                "Se quitó la contraseña de tu cuenta",
                "Tu cuenta de Olauda ya no tiene contraseña.",
                &[
                    "Se acaba de quitar la contraseña de tu cuenta. Ahora inicias sesión con una llave de acceso, con Google o con Apple. Se cerró la sesión en todos los demás dispositivos.",
                    ADVICE_ES,
                ],
            ),
            (Self::PasswordRemoved, Locale::Fr) => (
                "Le mot de passe de ton compte a été retiré",
                "Ton compte Olauda n’a plus de mot de passe.",
                &[
                    "Le mot de passe de ton compte vient d’être retiré. Tu te connectes maintenant avec une clé d’accès, avec Google ou avec Apple. Tous les autres appareils ont été déconnectés.",
                    ADVICE_FR,
                ],
            ),
            (Self::PasswordRemoved, Locale::Tr) => (
                "Hesabının şifresi kaldırıldı",
                "Olauda hesabında artık şifre yok.",
                &[
                    "Hesabının şifresi az önce kaldırıldı. Artık bir geçiş anahtarıyla, Google ile veya Apple ile oturum açarsın. Diğer tüm cihazların oturumu kapatıldı.",
                    ADVICE_TR,
                ],
            ),
            (Self::PasswordReset, Locale::De) => (
                "Dein Passwort wurde zurückgesetzt",
                "Das Passwort deines Olauda-Kontos wurde zurückgesetzt.",
                &[
                    "Soeben wurde das Passwort deines Kontos mit einem per E-Mail gesendeten Code zurückgesetzt. Alle Geräte wurden abgemeldet. Zwei-Faktor-Authentifizierung und Passkeys bleiben unverändert.",
                    ADVICE_DE,
                ],
            ),
            (Self::PasswordReset, Locale::En) => (
                "Your password was reset",
                "The password of your Olauda account was reset.",
                &[
                    "The password of your account was just reset with a code sent by email. All devices were signed out. Two-factor authentication and passkeys stay as they were.",
                    ADVICE_EN,
                ],
            ),
            (Self::PasswordReset, Locale::Es) => (
                "Se restableció tu contraseña",
                "Se restableció la contraseña de tu cuenta de Olauda.",
                &[
                    "Se acaba de restablecer la contraseña de tu cuenta con un código enviado por correo electrónico. Se cerró la sesión en todos los dispositivos. La autenticación de dos factores y las llaves de acceso siguen igual.",
                    ADVICE_ES,
                ],
            ),
            (Self::PasswordReset, Locale::Fr) => (
                "Ton mot de passe a été réinitialisé",
                "Le mot de passe de ton compte Olauda a été réinitialisé.",
                &[
                    "Le mot de passe de ton compte vient d’être réinitialisé à l’aide d’un code envoyé par e-mail. Tous les appareils ont été déconnectés. L’authentification à deux facteurs et les clés d’accès restent inchangées.",
                    ADVICE_FR,
                ],
            ),
            (Self::PasswordReset, Locale::Tr) => (
                "Şifren sıfırlandı",
                "Olauda hesabının şifresi sıfırlandı.",
                &[
                    "Hesabının şifresi az önce e-postayla gönderilen bir kodla sıfırlandı. Tüm cihazların oturumu kapatıldı. İki faktörlü kimlik doğrulama ve geçiş anahtarları olduğu gibi kalır.",
                    ADVICE_TR,
                ],
            ),
            (Self::TwoFactorEnabled, Locale::De) => (
                "Zwei-Faktor-Authentifizierung eingeschaltet",
                "Dein Olauda-Konto ist jetzt mit einem zweiten Faktor geschützt.",
                &[
                    "Soeben wurde für dein Konto die Zwei-Faktor-Authentifizierung eingeschaltet. Bewahre deine Wiederherstellungscodes sicher auf: Mit ihnen meldest du dich an, falls du deine Authenticator-App nicht verwenden kannst.",
                    ADVICE_DE,
                ],
            ),
            (Self::TwoFactorEnabled, Locale::En) => (
                "Two-factor authentication turned on",
                "Your Olauda account is now protected by a second factor.",
                &[
                    "Two-factor authentication was just turned on for your account. Keep your recovery codes somewhere safe: they let you sign in if you can’t use your authenticator app.",
                    ADVICE_EN,
                ],
            ),
            (Self::TwoFactorEnabled, Locale::Es) => (
                "Autenticación de dos factores activada",
                "Tu cuenta de Olauda ahora está protegida con un segundo factor.",
                &[
                    "Se acaba de activar la autenticación de dos factores en tu cuenta. Guarda tus códigos de recuperación en un lugar seguro: te permiten iniciar sesión si no puedes usar tu app de autenticación.",
                    ADVICE_ES,
                ],
            ),
            (Self::TwoFactorEnabled, Locale::Fr) => (
                "Authentification à deux facteurs activée",
                "Ton compte Olauda est maintenant protégé par un deuxième facteur.",
                &[
                    "L’authentification à deux facteurs vient d’être activée pour ton compte. Conserve tes codes de récupération en lieu sûr\u{00A0}: ils te permettent de te connecter si tu ne peux pas utiliser ton application d’authentification.",
                    ADVICE_FR,
                ],
            ),
            (Self::TwoFactorEnabled, Locale::Tr) => (
                "İki faktörlü kimlik doğrulama açıldı",
                "Olauda hesabın artık ikinci bir faktörle korunuyor.",
                &[
                    "Hesabın için iki faktörlü kimlik doğrulama az önce açıldı. Kurtarma kodlarını güvenli bir yerde sakla: Kimlik doğrulama uygulamanı kullanamazsan bu kodlarla oturum açabilirsin.",
                    ADVICE_TR,
                ],
            ),
            (Self::TwoFactorDisabled, Locale::De) => (
                "Zwei-Faktor-Authentifizierung ausgeschaltet",
                "Dein Olauda-Konto ist nicht mehr mit einem zweiten Faktor geschützt.",
                &[
                    "Soeben wurde die Zwei-Faktor-Authentifizierung deines Kontos ausgeschaltet. Deine Wiederherstellungscodes funktionieren nicht mehr.",
                    ADVICE_DE,
                ],
            ),
            (Self::TwoFactorDisabled, Locale::En) => (
                "Two-factor authentication turned off",
                "Your Olauda account is no longer protected by a second factor.",
                &[
                    "Two-factor authentication was just turned off for your account. Your recovery codes no longer work.",
                    ADVICE_EN,
                ],
            ),
            (Self::TwoFactorDisabled, Locale::Es) => (
                "Autenticación de dos factores desactivada",
                "Tu cuenta de Olauda ya no está protegida con un segundo factor.",
                &[
                    "Se acaba de desactivar la autenticación de dos factores en tu cuenta. Tus códigos de recuperación ya no funcionan.",
                    ADVICE_ES,
                ],
            ),
            (Self::TwoFactorDisabled, Locale::Fr) => (
                "Authentification à deux facteurs désactivée",
                "Ton compte Olauda n’est plus protégé par un deuxième facteur.",
                &[
                    "L’authentification à deux facteurs de ton compte vient d’être désactivée. Tes codes de récupération ne fonctionnent plus.",
                    ADVICE_FR,
                ],
            ),
            (Self::TwoFactorDisabled, Locale::Tr) => (
                "İki faktörlü kimlik doğrulama kapatıldı",
                "Olauda hesabın artık ikinci bir faktörle korunmuyor.",
                &[
                    "Hesabın için iki faktörlü kimlik doğrulama az önce kapatıldı. Kurtarma kodların artık çalışmaz.",
                    ADVICE_TR,
                ],
            ),
            (Self::TwoFactorResetBySupport, Locale::De) => (
                "Zwei-Faktor-Authentifizierung zurückgesetzt",
                "Der Olauda-Support hat die Zwei-Faktor-Authentifizierung deines Kontos zurückgesetzt.",
                &[
                    "Der Olauda-Support hat die Zwei-Faktor-Authentifizierung deines Kontos zurückgesetzt. Du kannst sie in den Kontoeinstellungen unter Sicherheit neu einrichten.",
                    SUPPORT_ADVICE_DE,
                ],
            ),
            (Self::TwoFactorResetBySupport, Locale::En) => (
                "Two-factor authentication reset",
                "Olauda support reset the two-factor authentication of your account.",
                &[
                    "Olauda support reset the two-factor authentication of your account. You can set it up again under Security in your account settings.",
                    SUPPORT_ADVICE_EN,
                ],
            ),
            (Self::TwoFactorResetBySupport, Locale::Es) => (
                "Autenticación de dos factores restablecida",
                "El soporte de Olauda restableció la autenticación de dos factores de tu cuenta.",
                &[
                    "El soporte de Olauda restableció la autenticación de dos factores de tu cuenta. Puedes volver a configurarla en Seguridad dentro de la configuración de tu cuenta.",
                    SUPPORT_ADVICE_ES,
                ],
            ),
            (Self::TwoFactorResetBySupport, Locale::Fr) => (
                "Authentification à deux facteurs réinitialisée",
                "L’assistance Olauda a réinitialisé l’authentification à deux facteurs de ton compte.",
                &[
                    "L’assistance Olauda a réinitialisé l’authentification à deux facteurs de ton compte. Tu peux la configurer de nouveau dans les paramètres de ton compte sous Sécurité.",
                    SUPPORT_ADVICE_FR,
                ],
            ),
            (Self::TwoFactorResetBySupport, Locale::Tr) => (
                "İki faktörlü kimlik doğrulama sıfırlandı",
                "Olauda desteği hesabının iki faktörlü kimlik doğrulamasını sıfırladı.",
                &[
                    "Olauda desteği hesabının iki faktörlü kimlik doğrulamasını sıfırladı. Hesap ayarlarında Güvenlik altında yeniden kurabilirsin.",
                    SUPPORT_ADVICE_TR,
                ],
            ),
            (Self::RecoveryCodesRegenerated, Locale::De) => (
                "Neue Wiederherstellungscodes erstellt",
                "Für dein Olauda-Konto wurden neue Wiederherstellungscodes erstellt.",
                &[
                    "Soeben wurden für dein Konto neue Wiederherstellungscodes erstellt. Die bisherigen Codes funktionieren nicht mehr.",
                    ADVICE_DE,
                ],
            ),
            (Self::RecoveryCodesRegenerated, Locale::En) => (
                "New recovery codes created",
                "New recovery codes were created for your Olauda account.",
                &[
                    "New recovery codes were just created for your account. Your previous codes no longer work.",
                    ADVICE_EN,
                ],
            ),
            (Self::RecoveryCodesRegenerated, Locale::Es) => (
                "Se crearon nuevos códigos de recuperación",
                "Se crearon nuevos códigos de recuperación para tu cuenta de Olauda.",
                &[
                    "Se acaban de crear nuevos códigos de recuperación para tu cuenta. Tus códigos anteriores ya no funcionan.",
                    ADVICE_ES,
                ],
            ),
            (Self::RecoveryCodesRegenerated, Locale::Fr) => (
                "Nouveaux codes de récupération créés",
                "De nouveaux codes de récupération ont été créés pour ton compte Olauda.",
                &[
                    "De nouveaux codes de récupération viennent d’être créés pour ton compte. Tes anciens codes ne fonctionnent plus.",
                    ADVICE_FR,
                ],
            ),
            (Self::RecoveryCodesRegenerated, Locale::Tr) => (
                "Yeni kurtarma kodları oluşturuldu",
                "Olauda hesabın için yeni kurtarma kodları oluşturuldu.",
                &[
                    "Hesabın için az önce yeni kurtarma kodları oluşturuldu. Önceki kodların artık çalışmaz.",
                    ADVICE_TR,
                ],
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::De) => (
                "Wiederherstellungscode verwendet",
                "Für dein Olauda-Konto wurde ein Wiederherstellungscode verwendet.",
                &[
                    "Soeben wurde für dein Konto ein Wiederherstellungscode anstelle der Authenticator-App verwendet. Jeder Code funktioniert nur einmal.",
                    ADVICE_DE,
                ],
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::En) => (
                "Recovery code used",
                "A recovery code was used for your Olauda account.",
                &[
                    "A recovery code was just used for your account instead of the authenticator app. Each code works only once.",
                    ADVICE_EN,
                ],
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::Es) => (
                "Código de recuperación usado",
                "Se usó un código de recuperación en tu cuenta de Olauda.",
                &[
                    "Se acaba de usar un código de recuperación en tu cuenta en lugar de la app de autenticación. Cada código funciona una sola vez.",
                    ADVICE_ES,
                ],
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::Fr) => (
                "Code de récupération utilisé",
                "Un code de récupération a été utilisé pour ton compte Olauda.",
                &[
                    "Un code de récupération vient d’être utilisé pour ton compte à la place de l’application d’authentification. Chaque code ne fonctionne qu’une seule fois.",
                    ADVICE_FR,
                ],
            ),
            (Self::RecoveryCodeUsed { .. }, Locale::Tr) => (
                "Kurtarma kodu kullanıldı",
                "Olauda hesabın için bir kurtarma kodu kullanıldı.",
                &[
                    "Hesabın için kimlik doğrulama uygulaması yerine az önce bir kurtarma kodu kullanıldı. Her kod yalnızca bir kez çalışır.",
                    ADVICE_TR,
                ],
            ),
            (Self::PasskeyAdded, Locale::De) => (
                "Neuer Passkey hinzugefügt",
                "Deinem Olauda-Konto wurde ein Passkey hinzugefügt.",
                &[
                    "Soeben wurde deinem Konto ein neuer Passkey hinzugefügt. Mit ihm kann man sich ohne Passwort anmelden.",
                    ADVICE_DE,
                ],
            ),
            (Self::PasskeyAdded, Locale::En) => (
                "New passkey added",
                "A passkey was added to your Olauda account.",
                &[
                    "A new passkey was just added to your account. It can be used to sign in without a password.",
                    ADVICE_EN,
                ],
            ),
            (Self::PasskeyAdded, Locale::Es) => (
                "Nueva llave de acceso agregada",
                "Se agregó una llave de acceso a tu cuenta de Olauda.",
                &[
                    "Se acaba de agregar una nueva llave de acceso a tu cuenta. Se puede usar para iniciar sesión sin contraseña.",
                    ADVICE_ES,
                ],
            ),
            (Self::PasskeyAdded, Locale::Fr) => (
                "Nouvelle clé d’accès ajoutée",
                "Une clé d’accès a été ajoutée à ton compte Olauda.",
                &[
                    "Une nouvelle clé d’accès vient d’être ajoutée à ton compte. Elle permet de se connecter sans mot de passe.",
                    ADVICE_FR,
                ],
            ),
            (Self::PasskeyAdded, Locale::Tr) => (
                "Yeni geçiş anahtarı eklendi",
                "Olauda hesabına bir geçiş anahtarı eklendi.",
                &[
                    "Hesabına az önce yeni bir geçiş anahtarı eklendi. Bu anahtarla şifre olmadan oturum açılabilir.",
                    ADVICE_TR,
                ],
            ),
            (Self::PasskeyRemoved, Locale::De) => (
                "Passkey entfernt",
                "Aus deinem Olauda-Konto wurde ein Passkey entfernt.",
                &[
                    "Soeben wurde ein Passkey aus deinem Konto entfernt. Mit ihm ist keine Anmeldung mehr möglich.",
                    ADVICE_DE,
                ],
            ),
            (Self::PasskeyRemoved, Locale::En) => (
                "Passkey removed",
                "A passkey was removed from your Olauda account.",
                &[
                    "A passkey was just removed from your account. It can no longer be used to sign in.",
                    ADVICE_EN,
                ],
            ),
            (Self::PasskeyRemoved, Locale::Es) => (
                "Llave de acceso quitada",
                "Se quitó una llave de acceso de tu cuenta de Olauda.",
                &[
                    "Se acaba de quitar una llave de acceso de tu cuenta. Ya no se puede usar para iniciar sesión.",
                    ADVICE_ES,
                ],
            ),
            (Self::PasskeyRemoved, Locale::Fr) => (
                "Clé d’accès retirée",
                "Une clé d’accès a été retirée de ton compte Olauda.",
                &[
                    "Une clé d’accès vient d’être retirée de ton compte. Elle ne permet plus de se connecter.",
                    ADVICE_FR,
                ],
            ),
            (Self::PasskeyRemoved, Locale::Tr) => (
                "Geçiş anahtarı kaldırıldı",
                "Olauda hesabından bir geçiş anahtarı kaldırıldı.",
                &[
                    "Hesabından az önce bir geçiş anahtarı kaldırıldı. Bu anahtarla artık oturum açılamaz.",
                    ADVICE_TR,
                ],
            ),
            (Self::GoogleLinked, Locale::De) => (
                "Google-Konto verknüpft",
                "Dein Olauda-Konto wurde mit einem Google-Konto verknüpft.",
                &[
                    "Soeben wurde dein Konto mit einem Google-Konto verknüpft. Damit kann man sich mit Google anmelden.",
                    ADVICE_DE,
                ],
            ),
            (Self::GoogleLinked, Locale::En) => (
                "Google account linked",
                "Your Olauda account was linked to a Google account.",
                &[
                    "Your account was just linked to a Google account, which can now be used to sign in.",
                    ADVICE_EN,
                ],
            ),
            (Self::GoogleLinked, Locale::Es) => (
                "Cuenta de Google vinculada",
                "Tu cuenta de Olauda se vinculó a una cuenta de Google.",
                &[
                    "Tu cuenta se acaba de vincular a una cuenta de Google, que ahora se puede usar para iniciar sesión.",
                    ADVICE_ES,
                ],
            ),
            (Self::GoogleLinked, Locale::Fr) => (
                "Compte Google associé",
                "Ton compte Olauda a été associé à un compte Google.",
                &[
                    "Ton compte vient d’être associé à un compte Google, qui peut maintenant être utilisé pour se connecter.",
                    ADVICE_FR,
                ],
            ),
            (Self::GoogleLinked, Locale::Tr) => (
                "Google hesabı bağlandı",
                "Olauda hesabın bir Google hesabına bağlandı.",
                &[
                    "Hesabın az önce bir Google hesabına bağlandı; artık Google ile oturum açılabilir.",
                    ADVICE_TR,
                ],
            ),
            (Self::GoogleUnlinked, Locale::De) => (
                "Google-Konto getrennt",
                "Die Verknüpfung deines Olauda-Kontos mit Google wurde aufgehoben.",
                &[
                    "Soeben wurde die Verknüpfung deines Kontos mit Google aufgehoben. Eine Anmeldung mit Google ist nicht mehr möglich.",
                    ADVICE_DE,
                ],
            ),
            (Self::GoogleUnlinked, Locale::En) => (
                "Google account unlinked",
                "Your Olauda account was unlinked from Google.",
                &[
                    "Your account was just unlinked from Google. Signing in with Google is no longer possible.",
                    ADVICE_EN,
                ],
            ),
            (Self::GoogleUnlinked, Locale::Es) => (
                "Cuenta de Google desvinculada",
                "Tu cuenta de Olauda se desvinculó de Google.",
                &[
                    "Tu cuenta se acaba de desvincular de Google. Ya no es posible iniciar sesión con Google.",
                    ADVICE_ES,
                ],
            ),
            (Self::GoogleUnlinked, Locale::Fr) => (
                "Compte Google dissocié",
                "Ton compte Olauda a été dissocié de Google.",
                &[
                    "Ton compte vient d’être dissocié de Google. La connexion avec Google n’est plus possible.",
                    ADVICE_FR,
                ],
            ),
            (Self::GoogleUnlinked, Locale::Tr) => (
                "Google hesabının bağlantısı kaldırıldı",
                "Olauda hesabının Google bağlantısı kaldırıldı.",
                &[
                    "Hesabının Google bağlantısı az önce kaldırıldı. Artık Google ile oturum açılamaz.",
                    ADVICE_TR,
                ],
            ),
            (Self::AppleLinked, Locale::De) => (
                "Apple Account verknüpft",
                "Dein Olauda-Konto wurde mit einem Apple Account verknüpft.",
                &[
                    "Soeben wurde dein Konto mit einem Apple Account verknüpft. Damit kann man sich mit Apple anmelden.",
                    ADVICE_DE,
                ],
            ),
            (Self::AppleLinked, Locale::En) => (
                "Apple Account linked",
                "Your Olauda account was linked to an Apple Account.",
                &[
                    "Your account was just linked to an Apple Account, which can now be used to sign in.",
                    ADVICE_EN,
                ],
            ),
            (Self::AppleLinked, Locale::Es) => (
                "Cuenta de Apple vinculada",
                "Tu cuenta de Olauda se vinculó a una cuenta de Apple.",
                &[
                    "Tu cuenta se acaba de vincular a una cuenta de Apple, que ahora se puede usar para iniciar sesión.",
                    ADVICE_ES,
                ],
            ),
            (Self::AppleLinked, Locale::Fr) => (
                "Compte Apple associé",
                "Ton compte Olauda a été associé à un compte Apple.",
                &[
                    "Ton compte vient d’être associé à un compte Apple, qui peut maintenant être utilisé pour se connecter.",
                    ADVICE_FR,
                ],
            ),
            (Self::AppleLinked, Locale::Tr) => (
                "Apple hesabı bağlandı",
                "Olauda hesabın bir Apple hesabına bağlandı.",
                &[
                    "Hesabın az önce bir Apple hesabına bağlandı; artık Apple ile oturum açılabilir.",
                    ADVICE_TR,
                ],
            ),
            (Self::AppleUnlinked, Locale::De) => (
                "Apple Account getrennt",
                "Die Verknüpfung deines Olauda-Kontos mit Apple wurde aufgehoben.",
                &[
                    "Soeben wurde die Verknüpfung deines Kontos mit Apple aufgehoben. Eine Anmeldung mit Apple ist nicht mehr möglich.",
                    ADVICE_DE,
                ],
            ),
            (Self::AppleUnlinked, Locale::En) => (
                "Apple Account unlinked",
                "Your Olauda account was unlinked from Apple.",
                &[
                    "Your account was just unlinked from Apple. Signing in with Apple is no longer possible.",
                    ADVICE_EN,
                ],
            ),
            (Self::AppleUnlinked, Locale::Es) => (
                "Cuenta de Apple desvinculada",
                "Tu cuenta de Olauda se desvinculó de Apple.",
                &[
                    "Tu cuenta se acaba de desvincular de Apple. Ya no es posible iniciar sesión con Apple.",
                    ADVICE_ES,
                ],
            ),
            (Self::AppleUnlinked, Locale::Fr) => (
                "Compte Apple dissocié",
                "Ton compte Olauda a été dissocié d’Apple.",
                &[
                    "Ton compte vient d’être dissocié d’Apple. La connexion avec Apple n’est plus possible.",
                    ADVICE_FR,
                ],
            ),
            (Self::AppleUnlinked, Locale::Tr) => (
                "Apple hesabının bağlantısı kaldırıldı",
                "Olauda hesabının Apple bağlantısı kaldırıldı.",
                &[
                    "Hesabının Apple bağlantısı az önce kaldırıldı. Artık Apple ile oturum açılamaz.",
                    ADVICE_TR,
                ],
            ),
        };

        NoticeText {
            subject,
            preheader,
            paragraphs,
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
