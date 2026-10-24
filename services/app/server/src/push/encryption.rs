//! Encrypts a notification for the one device it goes to, as Web Push does
//! (RFC 8291): an ephemeral P-256 key agreed with the device's key, mixed with
//! the secret the device shares with the API, keys AES-128-GCM in the
//! `aes128gcm` content coding (RFC 8188). Only the device can read it; the
//! push service that carries it sees how large it is, which the padding
//! rounds off. The apps decrypt it the same way (NotificationKey.swift,
//! NotificationCipher.java).

use aes_gcm::{
    Aes128Gcm, KeyInit, Nonce,
    aead::{Aead, OsRng, rand_core::RngCore},
};
use hkdf::Hkdf;
use p256::{PublicKey, SecretKey, ecdh::diffie_hellman, elliptic_curve::sec1::ToEncodedPoint};
use sha2::Sha256;

/// An uncompressed P-256 point.
pub const PUBLIC_KEY_LEN: usize = 65;
pub const AUTH_SECRET_LEN: usize = 16;

const SALT_LEN: usize = 16;
const TAG_LEN: usize = 16;
/// Room for the largest notification in one record, which is all the apps
/// read.
const RECORD_SIZE: u32 = 4096;
/// Ends the last (and only) record before its padding.
const LAST_RECORD_DELIMITER: u8 = 2;
/// What a notification says is padded to a multiple of this, so its length
/// tells the push service little about it.
const PADDING_BLOCK: usize = 256;

const KEY_INFO: &[u8] = b"WebPush: info\0";
const CEK_INFO: &[u8] = b"Content-Encoding: aes128gcm\0";
const NONCE_INFO: &[u8] = b"Content-Encoding: nonce\0";

/// The public half of a device's notification key and the secret it shares
/// with the API.
#[derive(Debug, Clone)]
pub struct DeviceKey {
    public_key: PublicKey,
    auth_secret: [u8; AUTH_SECRET_LEN],
}

impl DeviceKey {
    /// `None` unless `public_key` is a point on P-256 in uncompressed form
    /// and `auth_secret` has its 16 bytes.
    pub fn new(public_key: &[u8], auth_secret: &[u8]) -> Option<Self> {
        if public_key.len() != PUBLIC_KEY_LEN {
            return None;
        }
        Some(Self {
            public_key: PublicKey::from_sec1_bytes(public_key).ok()?,
            auth_secret: auth_secret.try_into().ok()?,
        })
    }
}

/// `plaintext` encrypted for `device`, with a key and salt of its own.
pub fn encrypt(device: &DeviceKey, plaintext: &[u8]) -> Vec<u8> {
    let sender = SecretKey::random(&mut OsRng);
    let mut salt = [0u8; SALT_LEN];
    OsRng.fill_bytes(&mut salt);

    encrypt_with(
        device,
        &sender,
        &salt,
        plaintext,
        padding_for(plaintext.len()),
    )
}

/// Zeros that round the record up to the next block, delimiter included.
fn padding_for(len: usize) -> usize {
    let padded = (len + 1).div_ceil(PADDING_BLOCK) * PADDING_BLOCK;
    padded - len - 1
}

fn encrypt_with(
    device: &DeviceKey,
    sender: &SecretKey,
    salt: &[u8; SALT_LEN],
    plaintext: &[u8],
    padding: usize,
) -> Vec<u8> {
    let sender_public = sender.public_key().to_encoded_point(false);
    let device_public = device.public_key.to_encoded_point(false);
    let shared = diffie_hellman(sender.to_nonzero_scalar(), device.public_key.as_affine());

    // RFC 8291, section 3.4: the shared secret, bound to both keys and the
    // device's auth secret, becomes the input of RFC 8188's key derivation.
    let key_info = [KEY_INFO, device_public.as_bytes(), sender_public.as_bytes()].concat();
    let mut ikm = [0u8; 32];
    Hkdf::<Sha256>::new(Some(&device.auth_secret), shared.raw_secret_bytes())
        .expand(&key_info, &mut ikm)
        .expect("32 bytes is a valid HKDF-SHA-256 length");

    let content = Hkdf::<Sha256>::new(Some(salt), &ikm);
    let mut cek = [0u8; 16];
    let mut nonce = [0u8; 12];
    content
        .expand(CEK_INFO, &mut cek)
        .expect("16 bytes is a valid HKDF-SHA-256 length");
    content
        .expand(NONCE_INFO, &mut nonce)
        .expect("12 bytes is a valid HKDF-SHA-256 length");

    let mut record = Vec::with_capacity(plaintext.len() + 1 + padding);
    record.extend_from_slice(plaintext);
    record.push(LAST_RECORD_DELIMITER);
    record.resize(plaintext.len() + 1 + padding, 0);
    debug_assert!(record.len() + TAG_LEN <= RECORD_SIZE as usize);

    let ciphertext = Aes128Gcm::new(&cek.into())
        .encrypt(&Nonce::from(nonce), record.as_slice())
        .expect("AES-GCM encrypts any record of this size");

    // RFC 8188, section 2.1: salt, record size and the sender's key, which
    // the device needs to agree on the same secret.
    let mut message = Vec::with_capacity(SALT_LEN + 5 + PUBLIC_KEY_LEN + ciphertext.len());
    message.extend_from_slice(salt);
    message.extend_from_slice(&RECORD_SIZE.to_be_bytes());
    message.push(PUBLIC_KEY_LEN as u8);
    message.extend_from_slice(sender_public.as_bytes());
    message.extend_from_slice(&ciphertext);
    message
}

#[cfg(test)]
mod tests {
    use super::*;

    // The example of RFC 8291, section 5.
    const SENDER_PRIVATE: &str = "c9f58f89813e9f8e872e71f42aa64e1757c9254dcc62b72ddc010bb4043ea11c";
    const DEVICE_PUBLIC: &str = "042571b2becdfde360551aaf1ed0f4cd366c11cebe555f89bcb7b186a53339173168ece2ebe018597bd30479b86e3c8f8eced577ca59187e9246990db682008b0e";
    const DEVICE_PRIVATE: &str = "ab5757a70dd4a53e553a6bbf71ffefea2874ec07a6b379e3c48f895a02dc33de";
    const AUTH_SECRET: &str = "05305932a1c7eabe13b6cec9fda48882";
    const SALT: &str = "0c6bfaadad67958803092d454676f397";
    const PLAINTEXT: &[u8] = b"When I grow up, I want to be a watermelon";
    const MESSAGE: &str = "0c6bfaadad67958803092d454676f397000010004104fe33f4ab0dea71914db55823f73b54948f41306d920732dbb9a59a53286482200e597a7b7bc260ba1c227998580992e93973002f3012a28ae8f06bbb78e5ec0ff297de5b429bba7153d3a4ae0caa091fd425f3b4b5414add8ab37a19c1bbb05cf5cb5b2a2e0562d558635641ec52812c6c8ff42e95ccb86be7cd";

    fn device() -> DeviceKey {
        DeviceKey::new(
            &hex::decode(DEVICE_PUBLIC).unwrap(),
            &hex::decode(AUTH_SECRET).unwrap(),
        )
        .unwrap()
    }

    /// What the apps do: RFC 8291 decryption with the device's private key.
    fn decrypt(device_private: &SecretKey, auth_secret: &[u8], message: &[u8]) -> Vec<u8> {
        let (salt, rest) = message.split_at(SALT_LEN);
        let (record_size, rest) = rest.split_at(4);
        let (id_len, rest) = rest.split_at(1);
        let (sender, ciphertext) = rest.split_at(id_len[0] as usize);
        assert!(ciphertext.len() <= u32::from_be_bytes(record_size.try_into().unwrap()) as usize);

        let sender = PublicKey::from_sec1_bytes(sender).unwrap();
        let device_public = device_private.public_key().to_encoded_point(false);
        let shared = diffie_hellman(device_private.to_nonzero_scalar(), sender.as_affine());
        let key_info = [
            KEY_INFO,
            device_public.as_bytes(),
            sender.to_encoded_point(false).as_bytes(),
        ]
        .concat();
        let mut ikm = [0u8; 32];
        Hkdf::<Sha256>::new(Some(auth_secret), shared.raw_secret_bytes())
            .expand(&key_info, &mut ikm)
            .unwrap();
        let content = Hkdf::<Sha256>::new(Some(salt), &ikm);
        let (mut cek, mut nonce) = ([0u8; 16], [0u8; 12]);
        content.expand(CEK_INFO, &mut cek).unwrap();
        content.expand(NONCE_INFO, &mut nonce).unwrap();

        let mut record = Aes128Gcm::new(&cek.into())
            .decrypt(&Nonce::from(nonce), ciphertext)
            .unwrap();
        while record.last() == Some(&0) {
            record.pop();
        }
        assert_eq!(record.pop(), Some(LAST_RECORD_DELIMITER));
        record
    }

    #[test]
    fn encrypts_the_example_of_rfc_8291() {
        let sender = SecretKey::from_slice(&hex::decode(SENDER_PRIVATE).unwrap()).unwrap();
        let salt: [u8; SALT_LEN] = hex::decode(SALT).unwrap().try_into().unwrap();

        let message = encrypt_with(&device(), &sender, &salt, PLAINTEXT, 0);

        assert_eq!(hex::encode(message), MESSAGE);
    }

    #[test]
    fn the_device_reads_what_was_encrypted_for_it() {
        let device_private = SecretKey::from_slice(&hex::decode(DEVICE_PRIVATE).unwrap()).unwrap();
        let auth_secret = hex::decode(AUTH_SECRET).unwrap();

        assert_eq!(
            decrypt(
                &device_private,
                &auth_secret,
                &hex::decode(MESSAGE).unwrap()
            ),
            PLAINTEXT
        );

        let message = encrypt(&device(), "Mathe fällt aus".as_bytes());
        assert_eq!(
            decrypt(&device_private, &auth_secret, &message),
            "Mathe fällt aus".as_bytes()
        );
    }

    #[test]
    fn every_message_gets_its_own_key_and_salt() {
        let first = encrypt(&device(), PLAINTEXT);
        let second = encrypt(&device(), PLAINTEXT);

        assert_ne!(
            first[..SALT_LEN + 5 + PUBLIC_KEY_LEN],
            second[..SALT_LEN + 5 + PUBLIC_KEY_LEN]
        );
    }

    #[test]
    fn padding_rounds_every_message_up_to_a_block() {
        let header = SALT_LEN + 5 + PUBLIC_KEY_LEN;
        for len in [0, 1, 254, 255, 256, 600] {
            let message = encrypt(&device(), &vec![b'a'; len]);
            assert_eq!(
                (message.len() - header - TAG_LEN) % PADDING_BLOCK,
                0,
                "{len}"
            );
        }
        assert_eq!(padding_for(255), 0);
        assert_eq!(padding_for(256), 255);
    }

    #[test]
    fn only_a_point_on_the_curve_with_a_full_secret_is_a_key() {
        let public = hex::decode(DEVICE_PUBLIC).unwrap();
        let secret = hex::decode(AUTH_SECRET).unwrap();

        assert!(DeviceKey::new(&public, &secret).is_some());
        assert!(DeviceKey::new(&public, &secret[..15]).is_none());
        assert!(DeviceKey::new(&public[..33], &secret).is_none());

        let mut off_curve = public.clone();
        off_curve[64] ^= 1;
        assert!(DeviceKey::new(&off_curve, &secret).is_none());
    }
}
