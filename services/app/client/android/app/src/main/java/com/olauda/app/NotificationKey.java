package com.olauda.app;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * The key the API encrypts this device's notifications to, with the secret the two share (RFC
 * 8291). The app hands the API its public half (PushNotificationsPlugin.java); the messaging
 * service decrypts with it (MessagingService.java). Signing out deletes it, so notifications still
 * on their way can no longer be read.
 *
 * <p>It is stored encrypted with a key of the Android Keystore that never leaves it, in a file that
 * is never backed up, so the key stays on this device. The Keystore keeps P-256 keys for key
 * agreement only from Android 12 on, so the key itself is kept this way on every version.
 */
final class NotificationKey {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String WRAPPING_KEY = "notification-key";
    private static final String FILE_NAME = "notification-key";
    private static final int GCM_TAG_BITS = 128;

    final ECPrivateKey privateKey;
    /** Uncompressed, as RFC 8291 sends it. */
    final byte[] publicKey;
    final byte[] authSecret;

    private NotificationKey(ECPrivateKey privateKey, byte[] publicKey, byte[] authSecret) {
        this.privateKey = privateKey;
        this.publicKey = publicKey;
        this.authSecret = authSecret;
    }

    /** The stored key, or {@code null} without one or when it cannot be read anymore. */
    static synchronized NotificationKey stored(Context context) {
        File file = file(context);
        if (!file.exists()) return null;
        try {
            byte[] wrapped = new AtomicFile(file).readFully();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, wrappingKey(), new GCMParameterSpec(GCM_TAG_BITS, wrapped, 0, 12));
            byte[] stored = cipher.doFinal(wrapped, 12, wrapped.length - 12);

            byte[] authSecret = Arrays.copyOfRange(stored, 0, NotificationCipher.AUTH_SECRET_LENGTH);
            int keyStart = NotificationCipher.AUTH_SECRET_LENGTH + NotificationCipher.PUBLIC_KEY_LENGTH;
            byte[] publicKey = Arrays.copyOfRange(stored, NotificationCipher.AUTH_SECRET_LENGTH, keyStart);
            ECPrivateKey privateKey = (ECPrivateKey) KeyFactory.getInstance("EC").generatePrivate(
                new PKCS8EncodedKeySpec(Arrays.copyOfRange(stored, keyStart, stored.length))
            );
            return new NotificationKey(privateKey, publicKey, authSecret);
        } catch (GeneralSecurityException | IOException | RuntimeException e) {
            return null;
        }
    }

    /** The stored key, or a new one, stored before it is returned. */
    static synchronized NotificationKey storedOrNew(Context context) throws GeneralSecurityException, IOException {
        NotificationKey stored = stored(context);
        if (stored != null) return stored;

        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(NotificationCipher.p256());
        KeyPair pair = generator.generateKeyPair();
        byte[] authSecret = new byte[NotificationCipher.AUTH_SECRET_LENGTH];
        new SecureRandom().nextBytes(authSecret);
        NotificationKey key = new NotificationKey(
            (ECPrivateKey) pair.getPrivate(),
            NotificationCipher.uncompressedPoint((ECPublicKey) pair.getPublic()),
            authSecret
        );

        byte[] privateKey = pair.getPrivate().getEncoded();
        byte[] plain = ByteBuffer.allocate(authSecret.length + key.publicKey.length + privateKey.length)
            .put(authSecret)
            .put(key.publicKey)
            .put(privateKey)
            .array();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, wrappingKey());
        byte[] iv = cipher.getIV();
        byte[] sealed = cipher.doFinal(plain);
        Arrays.fill(plain, (byte) 0);

        AtomicFile file = new AtomicFile(file(context));
        FileOutputStream out = file.startWrite();
        try {
            out.write(iv);
            out.write(sealed);
            file.finishWrite(out);
        } catch (IOException e) {
            file.failWrite(out);
            throw e;
        }
        return key;
    }

    static synchronized void delete(Context context) {
        new AtomicFile(file(context)).delete();
    }

    /** Outside what Android backs up, so the key stays on this device. */
    private static File file(Context context) {
        return new File(context.getNoBackupFilesDir(), FILE_NAME);
    }

    /** Usable while the device is locked, as notifications arrive then. */
    private static SecretKey wrappingKey() throws GeneralSecurityException, IOException {
        KeyStore keyStore = KeyStore.getInstance(KEYSTORE);
        keyStore.load(null);
        if (keyStore.getKey(WRAPPING_KEY, null) instanceof SecretKey existing) return existing;

        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        generator.init(
            new KeyGenParameterSpec.Builder(WRAPPING_KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }
}
