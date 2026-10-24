package com.olauda.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.interfaces.ECPrivateKey;
import java.security.spec.ECPrivateKeySpec;
import java.util.Base64;
import org.junit.Test;

public class NotificationCipherTest {

    // The example of RFC 8291, section 5.
    private static final String DEVICE_PRIVATE = "ab5757a70dd4a53e553a6bbf71ffefea2874ec07a6b379e3c48f895a02dc33de";
    private static final String DEVICE_PUBLIC =
        "042571b2becdfde360551aaf1ed0f4cd366c11cebe555f89bcb7b186a53339173168ece2ebe018597bd30479b86e3c8f8eced577ca59187e9246990db682008b0e";
    private static final String AUTH_SECRET = "05305932a1c7eabe13b6cec9fda48882";
    private static final String MESSAGE =
        "0c6bfaadad67958803092d454676f397000010004104fe33f4ab0dea71914db55823f73b54948f41306d920732dbb9a59a53286482200e597a7b7bc260ba1c227998580992e93973002f3012a28ae8f06bbb78e5ec0ff297de5b429bba7153d3a4ae0caa091fd425f3b4b5414add8ab37a19c1bbb05cf5cb5b2a2e0562d558635641ec52812c6c8ff42e95ccb86be7cd";
    /** What the API's encryption made of a notification, padded to a block. */
    private static final String PADDED_FROM_THE_API =
        "kk6Zk6LiQT9W-9t6XqvtswAAEABBBCfJSg3FfLaJ4ZfO0l8UrpY9w4Y8Kfky5WT0bYVJvNHz3qWBSn8Hij5v4jILR57FJHLDZ1NCG_SMcXgld3Khn1uEYiZ8_RAsLhQspu5azGN0yy_8cM1r_B31oQomSjdo6tuz6ykC6HSkenGtT0JjCf9gY1kyhi2k31apgjSUoeNc0H7JsDCc0kvnlRSZ61liw6Jc0FbDzEVrkT52UhSYE2i45RChkX9j9J2ibz4Ubbr_JizloO0xaBPUcEC0QfZZiwUbs9EErTdulzb8P4OFtvzx2vtJVJSAlHvXrXA6_dtH8hhk6i7WjtZf__mhDMe9bOAI1wwhZMbimq4u2coSERAIj8_FFrlXjvoOCIt1GzG69TPemJ-uv1U_87XDXnnvFqB7GKcZDQXX_vbS85D67SC-vuewxBc3DOjl5uRbTgl5NcEENtWG-IGtR-amV4exYQ";

    @Test
    public void decryptsTheExampleOfRfc8291() throws Exception {
        byte[] plaintext = NotificationCipher.decrypt(devicePrivate(), hex(DEVICE_PUBLIC), hex(AUTH_SECRET), hex(MESSAGE));

        assertEquals("When I grow up, I want to be a watermelon", new String(plaintext, StandardCharsets.UTF_8));
    }

    @Test
    public void decryptsWhatTheApiEncryptedWithItsPadding() throws Exception {
        byte[] message = Base64.getUrlDecoder().decode(PADDED_FROM_THE_API);
        String plaintext = new String(
            NotificationCipher.decrypt(devicePrivate(), hex(DEVICE_PUBLIC), hex(AUTH_SECRET), message),
            StandardCharsets.UTF_8
        );

        assertEquals(true, plaintext.startsWith("{\"title\":\"Mathe fällt aus\""));
        assertEquals(true, plaintext.endsWith("}"));
    }

    @Test
    public void refusesWhatWasTamperedWith() throws Exception {
        byte[] message = hex(MESSAGE);
        message[message.length - 1] ^= 1;

        assertThrows(
            GeneralSecurityException.class,
            () -> NotificationCipher.decrypt(devicePrivate(), hex(DEVICE_PUBLIC), hex(AUTH_SECRET), message)
        );
    }

    @Test
    public void refusesAnotherSecret() {
        byte[] otherSecret = hex(AUTH_SECRET);
        otherSecret[0] ^= 1;

        assertThrows(
            GeneralSecurityException.class,
            () -> NotificationCipher.decrypt(devicePrivate(), hex(DEVICE_PUBLIC), otherSecret, hex(MESSAGE))
        );
    }

    @Test
    public void writesThePublicKeyUncompressed() throws Exception {
        java.security.KeyPairGenerator generator = java.security.KeyPairGenerator.getInstance("EC");
        generator.initialize(NotificationCipher.p256());
        for (int i = 0; i < 20; i++) {
            byte[] point = NotificationCipher.uncompressedPoint(
                (java.security.interfaces.ECPublicKey) generator.generateKeyPair().getPublic()
            );
            assertEquals(NotificationCipher.PUBLIC_KEY_LENGTH, point.length);
            assertEquals(4, point[0]);
        }
    }

    private static ECPrivateKey devicePrivate() throws GeneralSecurityException {
        ECPrivateKeySpec spec = new ECPrivateKeySpec(new BigInteger(1, hex(DEVICE_PRIVATE)), NotificationCipher.p256());
        return (ECPrivateKey) KeyFactory.getInstance("EC").generatePrivate(spec);
    }

    private static byte[] hex(String text) {
        byte[] bytes = new byte[text.length() / 2];
        for (int i = 0; i < bytes.length; i++) {
            bytes[i] = (byte) Integer.parseInt(text.substring(2 * i, 2 * i + 2), 16);
        }
        return bytes;
    }
}
