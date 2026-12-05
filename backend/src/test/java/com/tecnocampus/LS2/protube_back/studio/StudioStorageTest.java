package com.tecnocampus.LS2.protube_back.studio;
import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.HexFormat;
import javax.imageio.ImageIO;
import static org.junit.jupiter.api.Assertions.*;

class StudioStorageTest {
    @TempDir Path temp;
    StudioStorage storage() { return new StudioStorage(temp.resolve("media").toString(), temp.resolve("private").toString()); }
    @Test void privateStorageCannotBeNestedUnderPublicMedia() {
        assertThrows(IllegalArgumentException.class, () -> new StudioStorage(temp.toString(), temp.resolve("private").toString()));
        var automatic = new StudioStorage(temp.resolve("media").toString(), "");
        assertEquals(temp.resolve("media.studio").resolve("id"), automatic.directory("id"));
    }
    @Test void appendsOnlyAtAcknowledgedOffsetsAndTruncatesUncommittedTail() throws Exception {
        var storage = storage(); storage.append("id", 0, new byte[]{1,2,3,4});
        storage.append("id", 2, new byte[]{8});
        assertArrayEquals(new byte[]{1,2,8}, Files.readAllBytes(storage.source("id")));
        assertThrows(IOException.class, () -> storage.append("id", 9, new byte[]{1}));
        assertEquals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(new byte[]{1,2,8})),
                storage.checksum(storage.source("id")));
        storage.remove("id"); assertFalse(Files.exists(storage.directory("id")));
        assertDoesNotThrow(() -> storage.remove("id"));
    }
    @Test void reencodesValidatedPngAndJpegIntoJpegAndRejectsBadImages() throws Exception {
        var storage = storage();
        storage.thumbnail("id", image(640, 360, "png"));
        assertEquals(640, ImageIO.read(storage.directory("id").resolve("custom.jpg").toFile()).getWidth());
        storage.thumbnail("id", image(1280, 720, "jpg"));
        assertEquals(720, ImageIO.read(storage.directory("id").resolve("custom.jpg").toFile()).getHeight());
        for (int[] size : new int[][]{{320,180},{3856,2169},{640,400},{640,2161}}) {
            assertThrows(AuthFailure.class, () -> storage.thumbnail("id", image(size[0],size[1],"png")));
        }
        assertThrows(AuthFailure.class, () -> storage.thumbnail("id", image(640,360,"gif")));
        assertThrows(AuthFailure.class, () -> storage.thumbnail("id", new byte[]{1,2,3}));
        byte[] truncated = java.util.Arrays.copyOf(image(640,360,"png"), 50);
        assertThrows(AuthFailure.class, () -> storage.thumbnail("id", truncated));
    }
    static byte[] image(int width, int height, String format) throws IOException {
        var output = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(width,height,BufferedImage.TYPE_INT_RGB), format, output);
        return output.toByteArray();
    }
}
