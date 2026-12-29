//! What messengers show under a link someone shared, as Open Graph tags.
//! Messengers read them from the link's page without running the app, so the
//! web app's nginx puts them into the page's head
//! (`services/app/client/nginx/default.conf`).

/// The app icon, for groups without a picture; its size is in its name.
const APP_ICON_PATH: &str = "/icon-512.png?v=2";

/// A chat keeps a preview the way it was when the link was sent, so it leaves
/// out what changes from one day to the next.
#[derive(Debug)]
pub struct LinkPreview {
    pub title: String,
    pub description: String,
    /// The group's.
    pub picture_url: Option<String>,
}

impl LinkPreview {
    /// The tags as HTML. Members choose what a group, a task or a note is
    /// called, so every value is escaped.
    pub fn to_html(&self, app_origin: &str) -> String {
        let picture = self
            .picture_url
            .clone()
            .unwrap_or_else(|| format!("{app_origin}{APP_ICON_PATH}"));

        [
            ("property", "og:site_name", "Olauda"),
            ("property", "og:type", "website"),
            ("property", "og:title", &self.title),
            ("property", "og:description", &self.description),
            ("property", "og:image", &picture),
            // A small square beside the text, not a banner cut out of it.
            ("name", "twitter:card", "summary"),
        ]
        .map(|(key, name, content)| {
            format!(
                "<meta {key}=\"{name}\" content=\"{}\" />\n",
                escape_attribute(content)
            )
        })
        .concat()
    }
}

fn escape_attribute(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => escaped.push_str("&amp;"),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '"' => escaped.push_str("&quot;"),
            '\'' => escaped.push_str("&#39;"),
            c => escaped.push(c),
        }
    }
    escaped
}

#[cfg(test)]
mod tests {
    use super::*;

    const APP: &str = "https://app.example.com";

    fn preview(title: &str, picture_url: Option<&str>) -> String {
        LinkPreview {
            title: title.to_owned(),
            description: "Join this group".to_owned(),
            picture_url: picture_url.map(str::to_owned),
        }
        .to_html(APP)
    }

    #[test]
    fn shows_the_title_and_picture() {
        let html = preview("Class 10b", Some("https://files.example.com/a,b/c"));

        assert!(html.contains(r#"<meta property="og:title" content="Class 10b" />"#));
        assert!(
            html.contains(
                r#"<meta property="og:image" content="https://files.example.com/a,b/c" />"#
            )
        );
    }

    #[test]
    fn a_group_without_a_picture_shows_the_app_icon() {
        assert!(preview("10b", None).contains(
            r#"<meta property="og:image" content="https://app.example.com/icon-512.png?v=2" />"#
        ));
    }

    #[test]
    fn a_title_cannot_leave_its_tag() {
        let html = preview(r#""><script>alert('1')</script><!--# echo & -->"#, None);

        assert!(html.contains(
            r#"content="&quot;&gt;&lt;script&gt;alert(&#39;1&#39;)&lt;/script&gt;&lt;!--# echo &amp; --&gt;""#
        ));
        assert_eq!(html.matches('<').count(), html.matches("<meta ").count());
    }
}
