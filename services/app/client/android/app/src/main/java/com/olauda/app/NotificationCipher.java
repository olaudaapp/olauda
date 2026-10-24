package com.olauda.app;

import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Decrypts what the API encrypted for this device, as Web Push does (RFC 8291): one {@code
 * aes128gcm} record (RFC 8188) whose key comes from the sender's ephemeral P-256 key, this device's
 * key and the secret the two share (services/app/server/src/push/encryption.rs). Plain Java, so the
 * unit tests check it against the RFC's example.
 */
final class NotificationCipher {

    static final int PUBLIC_KEY_LENGTH = 65;
    static final int AUTH_SECRET_LENGTH = 16;
    private static final int COORDINATE_LENGTH = 32;
    /** Salt, record size and the length of the sender's key. */
    private static final int HEADER_LENGTH = 21;
    private static final int TAG_LENGTH = 16;
    /** Ends the last record before its padding. */
    private static final byte LAST_RECORD_DELIMITER = 2;

    private NotificationCipher() {}

    static byte[] decrypt(ECPrivateKey privateKey, byte[] publicKey, byte[] authSecret, byte[] message)
        throws GeneralSecurityException {
        if (message.length <= HEADER_LENGTH) throw new GeneralSecurityException("Too short");
        byte[] salt = Arrays.copyOfRange(message, 0, 16);
        int recordSize = ByteBuffer.wrap(message, 16, 4).getInt();
        int ciphertextStart = HEADER_LENGTH + (message[20] & 0xff);
        if (message.length < ciphertextStart + TAG_LENGTH || message.length - ciphertextStart > recordSize) {
            throw new GeneralSecurityException("Not a single record");
        }
        byte[] senderKey = Arrays.copyOfRange(message, HEADER_LENGTH, ciphertextStart);

        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(privateKey);
        agreement.doPhase(publicKeyFrom(senderKey, privateKey.getParams()), true);
        byte[] sharedSecret = agreement.generateSecret();

        byte[] keyInfo = concat(ascii("WebPush: info\0"), publicKey, senderKey);
        byte[] inputKey = expand(extract(authSecret, sharedSecret), keyInfo, 32);
        byte[] contentPrk = extract(salt, inputKey);
        byte[] contentKey = expand(contentPrk, ascii("Content-Encoding: aes128gcm\0"), 16);
        byte[] nonce = expand(contentPrk, ascii("Content-Encoding: nonce\0"), 12);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(contentKey, "AES"), new GCMParameterSpec(TAG_LENGTH * 8, nonce));
        byte[] record = cipher.doFinal(message, ciphertextStart, message.length - ciphertextStart);

        // What follows the delimiter is padding.
        int end = record.length - 1;
        while (end >= 0 && record[end] == 0) end--;
        if (end < 0 || record[end] != LAST_RECORD_DELIMITER) throw new GeneralSecurityException("No delimiter");
        return Arrays.copyOf(record, end);
    }

    /** The key's point, uncompressed, as RFC 8291 sends it. */
    static byte[] uncompressedPoint(ECPublicKey key) {
        byte[] point = new byte[PUBLIC_KEY_LENGTH];
        point[0] = 4;
        writeCoordinate(key.getW().getAffineX(), point, 1);
        writeCoordinate(key.getW().getAffineY(), point, 1 + COORDINATE_LENGTH);
        return point;
    }

    static ECParameterSpec p256() throws GeneralSecurityException {
        AlgorithmParameters parameters = AlgorithmParameters.getInstance("EC");
        parameters.init(new ECGenParameterSpec("secp256r1"));
        return parameters.getParameterSpec(ECParameterSpec.class);
    }

    private static ECPublicKey publicKeyFrom(byte[] point, ECParameterSpec curve) throws GeneralSecurityException {
        if (point.length != PUBLIC_KEY_LENGTH || point[0] != 4) throw new GeneralSecurityException("Not an uncompressed point");
        BigInteger x = new BigInteger(1, Arrays.copyOfRange(point, 1, 1 + COORDINATE_LENGTH));
        BigInteger y = new BigInteger(1, Arrays.copyOfRange(point, 1 + COORDINATE_LENGTH, PUBLIC_KEY_LENGTH));
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), curve));
    }

    private static void writeCoordinate(BigInteger value, byte[] into, int offset) {
        byte[] bytes = value.toByteArray();
        // Big-endian, without the sign byte BigInteger may add, padded to the curve's size.
        int length = Math.min(bytes.length, COORDINATE_LENGTH);
        System.arraycopy(bytes, bytes.length - length, into, offset + COORDINATE_LENGTH - length, length);
    }

    /** HKDF-Extract with SHA-256 (RFC 5869). */
    private static byte[] extract(byte[] salt, byte[] inputKey) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(salt, "HmacSHA256"));
        return mac.doFinal(inputKey);
    }

    /** HKDF-Expand with SHA-256 for up to one block, all RFC 8291 needs. */
    private static byte[] expand(byte[] prk, byte[] info, int length) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(prk, "HmacSHA256"));
        mac.update(info);
        mac.update((byte) 1);
        return Arrays.copyOf(mac.doFinal(), length);
    }

    private static byte[] ascii(String text) {
        return text.getBytes(StandardCharsets.US_ASCII);
    }

    private static byte[] concat(byte[]... parts) {
        int length = 0;
        for (byte[] part : parts) length += part.length;
        ByteBuffer buffer = ByteBuffer.allocate(length);
        for (byte[] part : parts) buffer.put(part);
        return buffer.array();
    }
}
