use petname::Petnames;
use rand::{SeedableRng, rngs::StdRng};
use sha2::{Digest, Sha256};
use uuid::Uuid;

/// The name an account starts out with, until its user chooses another. It is
/// stored with the account and never derived again: a word list that changes
/// with the crate would otherwise rename everyone.
pub fn generate_user_name(user_id: Uuid) -> String {
    let mut hasher = Sha256::new();

    hasher.update(user_id.to_string().as_bytes());

    let hash_result = hasher.finalize();

    let mut seed_bytes = [0u8; 8];
    seed_bytes.copy_from_slice(&hash_result[..8]);
    let seed = u64::from_le_bytes(seed_bytes);

    let mut rng = StdRng::seed_from_u64(seed);
    let petnames = Petnames::default();

    let raw_name = petnames
        .namer(2, "-")
        .iter(&mut rng)
        .next()
        .unwrap_or_else(|| "anonymous-user".to_string());

    let mut result = String::with_capacity(raw_name.len());

    for (i, word) in raw_name.split('-').enumerate() {
        if i > 0 {
            result.push(' ');
        }
        let mut chars = word.chars();

        if let Some(first) = chars.next() {
            result.extend(first.to_uppercase());
            result.push_str(chars.as_str());
        }
    }

    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::common::names::{DisplayName, USER_NAME_MAX_CHARS};

    #[test]
    fn an_account_keeps_the_name_it_was_shown_with_before_names_were_stored() {
        let user_id = Uuid::from_u128(0x0192_5f0c_7d3a_7cc1_8a52_3b1f_0c9d_44e7);
        assert_eq!(generate_user_name(user_id), "Immortal Bream");
    }

    #[test]
    fn generated_names_pass_as_chosen_ones() {
        for n in 0..500 {
            let name = generate_user_name(Uuid::from_u128(n));
            assert!(DisplayName::parse(&name, USER_NAME_MAX_CHARS, "name").is_ok());
        }
    }
}
