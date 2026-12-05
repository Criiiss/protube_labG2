package com.tecnocampus.LS2.protube_back.studio;

import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import java.nio.file.*;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;

/** Actual media smoke tests, independent of PostgreSQL; no mocked encoders in this class. */
@EnabledIfEnvironmentVariable(named = "PROTUBE_STUDIO_FFMPEG", matches = ".+")
@EnabledIfEnvironmentVariable(named = "PROTUBE_STUDIO_FFPROBE", matches = ".+")
class VideoProcessorCodecTest {
    @TempDir Path temp;
    @ParameterizedTest
    @ValueSource(strings = {"mp4","mov","webm"})
    void realToolsProduceThreeQualitiesAndThreeJpegPreviews(String extension) throws Exception {
        String ffmpeg=System.getenv("PROTUBE_STUDIO_FFMPEG"), ffprobe=System.getenv("PROTUBE_STUDIO_FFPROBE");
        Path fixture=temp.resolve("fixture."+extension);
        var generate=new ProcessBuilder(ffmpeg,"-nostdin","-y","-v","error","-f","lavfi","-i","color=c=blue:s=320x180:r=12:d=1",
                "-c:v",extension.equals("webm")?"libvpx-vp9":"libx264","-pix_fmt","yuv420p",fixture.toString()).redirectErrorStream(true).start();
        try {
            assertTrue(generate.waitFor(30,TimeUnit.SECONDS));
            assertEquals(0,generate.exitValue(),new String(generate.getInputStream().readAllBytes()));
        } finally { if(generate.isAlive()) generate.destroyForcibly(); }
        var storage=new StudioStorage(temp.resolve("media").toString(),temp.resolve("private").toString());
        var video=video(metadata()); video.filename="clip."+extension;
        byte[] bytes=Files.readAllBytes(fixture); video.totalBytes=bytes.length;
        storage.append(video.id,0,bytes); video.checksum=storage.checksum(storage.source(video.id));
        var processor=new VideoProcessor(storage,JSON,ffmpeg,ffprobe,30);
        assertEquals(1,processor.process(video),0.2);
        for(String height:java.util.List.of("360","720","1080")) {
            var probe=new ProcessBuilder(ffprobe,"-v","error","-select_streams","v:0","-show_entries","stream=height",
                    "-of","csv=p=0",storage.directory(video.id).resolve(height+".mp4").toString()).start();
            try {
                assertTrue(probe.waitFor(15,TimeUnit.SECONDS));
                assertEquals(0,probe.exitValue());
                assertEquals(height,new String(probe.getInputStream().readAllBytes()).strip());
            } finally { if(probe.isAlive()) probe.destroyForcibly(); }
        }
        for(int i=1;i<=3;i++) {
            var image=ImageIO.read(storage.directory(video.id).resolve("auto-"+i+".jpg").toFile());
            assertEquals(640,image.getWidth()); assertEquals(360,image.getHeight());
        }
    }
}
