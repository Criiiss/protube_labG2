package com.tecnocampus.LS2.protube_back.studio;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.mockito.MockedConstruction;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class VideoProcessorTest {
    @TempDir Path temp;
    StudioStorage storage;
    StudioVideo video;
    String info;
    boolean unavailableProbe,unavailableEncoder,timeout,alive,interrupted,firstThumbnailMissing;
    int encoderExit;
    String omittedOutput,emptyOutput;
    List<List<String>> commands;
    List<Process> children;

    @BeforeEach void setup() throws Exception {
        storage=new StudioStorage(temp.resolve("media").toString(),temp.resolve("private").toString());
        video=video(metadata());
        storage.append(video.id,0,new byte[]{1,2,3,4});
        video.checksum=storage.checksum(storage.source(video.id));
        info=probe("2","{\"codec_type\":\"video\",\"width\":640,\"height\":360}");
        commands=new ArrayList<>(); children=new ArrayList<>();
    }
    private String probe(String duration,String stream) {
        return "{\"format\":{\"duration\":\"" + duration + "\"},\"streams\":[" + stream + "]}";
    }
    private VideoProcessor processor() { return new VideoProcessor(storage,JSON,"ffmpeg","ffprobe",30); }

    private MockedConstruction<ProcessBuilder> boundaries() {
        return mockConstruction(ProcessBuilder.class,(builder,context) -> {
            String[] args=(String[])context.arguments().getFirst();
            List<String> command=Arrays.asList(args); commands.add(command);
            AtomicReference<Path> output=new AtomicReference<>();
            when(builder.redirectErrorStream(true)).thenReturn(builder);
            when(builder.redirectOutput(any(File.class))).thenAnswer(call -> { output.set(call.getArgument(0,File.class).toPath()); return builder; });
            var child=mock(Process.class); children.add(child);
            when(child.waitFor(anyLong(),any(TimeUnit.class))).thenReturn(!timeout);
            when(child.exitValue()).thenReturn(command.getFirst().equals("ffprobe") ? 0 : encoderExit);
            when(child.isAlive()).thenReturn(alive);
            if (interrupted) when(child.waitFor(eq(15L),eq(TimeUnit.MINUTES))).thenThrow(new InterruptedException("test interrupt"));
            when(builder.start()).thenAnswer(call -> {
                boolean probe=command.getFirst().equals("ffprobe");
                if ((probe && unavailableProbe) || (!probe && unavailableEncoder)) throw new IOException("missing tool");
                Files.writeString(output.get(),probe ? info : "");
                if (!probe) {
                    Path result=Path.of(command.getLast());
                    if (!(firstThumbnailMissing && command.contains("-ss")) && !result.getFileName().toString().equals(omittedOutput))
                        Files.write(result,result.getFileName().toString().equals(emptyOutput) ? new byte[0] : new byte[]{1});
                }
                return child;
            });
        });
    }

    @Test void verifiesByteCountAndChecksumBeforeStartingAnyExternalTool() throws Exception {
        video.totalBytes=5;
        try (var processes=boundaries()) {
            assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video));
            video.totalBytes=4; video.checksum="bad";
            assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video));
            assertTrue(processes.constructed().isEmpty());
        }
    }

    @Test void requestsThreeQualitiesAndIndependentThumbnailFallbacksAndDeletesLogs() throws Exception {
        firstThumbnailMissing=true;
        try (var ignored=boundaries()) {
            assertEquals(2,processor().process(video));
            assertEquals(10,commands.size());
            assertTrue(commands.getFirst().contains("-format_whitelist"));
            for(String height:List.of("360","720","1080")) {
                var command=commands.stream().filter(c -> c.getLast().endsWith(height+".mp4")).findFirst().orElseThrow();
                assertTrue(command.contains("libx264")); assertTrue(command.contains("0:V:0"));
                assertTrue(Files.size(storage.directory(video.id).resolve(height+".mp4"))>0);
            }
            try (var files=Files.list(storage.directory(video.id))) { assertFalse(files.anyMatch(file -> file.getFileName().toString().startsWith("process-"))); }
        }
    }

    @Test void acceptsGenuineWebmSignatureAndRejectsRenamedNonWebmContent() throws Exception {
        video.filename="clip.webm";
        try (var ignored=boundaries()) {
            assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video));
            byte[] bytes="webm".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1);
            storage.append(video.id,0,bytes); video.checksum=storage.checksum(storage.source(video.id));
            assertEquals(2,processor().process(video));
            assertTrue(commands.getFirst().contains("matroska,webm"));
        }
    }

    @Test void rejectsUnknownNonFiniteZeroNegativeOrOverLimitDurations() throws Exception {
        for (String duration:List.of("NaN","Infinity","0","-1","31")) {
            info=probe(duration,"{\"codec_type\":\"video\",\"width\":640,\"height\":360}");
            try (var ignored=boundaries()) { assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video),duration); }
        }
        info="{}";
        try (var ignored=boundaries()) { assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)); }
    }

    @Test void rejectsMissingOrInvalidVideoStreamsIncludingOversizedDimensions() throws Exception {
        for(String stream:List.of(
                "{\"codec_type\":\"audio\"}",
                "{\"codec_type\":\"video\",\"width\":0,\"height\":360}",
                "{\"codec_type\":\"video\",\"width\":8000,\"height\":360}",
                "{\"codec_type\":\"video\",\"width\":640,\"height\":0}",
                "{\"codec_type\":\"video\",\"width\":640,\"height\":5000}")) {
            info=probe("2",stream);
            try (var ignored=boundaries()) { assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video),stream); }
        }
    }

    @Test void reportsMissingProbeAndEncoderSeparately() throws Exception {
        unavailableProbe=true;
        try(var ignored=boundaries()) { assertTrue(assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)).getMessage().contains("FFprobe")); }
        unavailableProbe=false; unavailableEncoder=true;
        try(var ignored=boundaries()) { assertTrue(assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)).getMessage().contains("FFmpeg")); }
    }

    @Test void rejectsEncoderFailuresTimeoutsAndEmptyOrMissingResults() throws Exception {
        encoderExit=1;
        try(var ignored=boundaries()) { assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)); }
        encoderExit=0; timeout=true; alive=true;
        try(var ignored=boundaries()) {
            assertTrue(assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)).getMessage().contains("tiempo"));
            verify(children.getLast()).destroyForcibly();
        }
        timeout=false; alive=false; omittedOutput="720.mp4";
        try(var ignored=boundaries()) { assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)); }
        omittedOutput=null; emptyOutput="720.mp4";
        try(var ignored=boundaries()) { assertThrows(VideoProcessor.InvalidVideo.class, () -> processor().process(video)); }
    }

    @Test void propagatesInterruptionAndStopsRunningChildProcess() throws Exception {
        interrupted=true; alive=true;
        try(var ignored=boundaries()) {
            assertThrows(InterruptedException.class, () -> processor().process(video));
            verify(children.getLast()).destroyForcibly();
            verify(children.getLast()).waitFor(5,TimeUnit.SECONDS);
        }
    }
}
