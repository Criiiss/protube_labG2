package com.tecnocampus.LS2.protube_back.studio;
import com.tecnocampus.LS2.protube_back.auth.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.*;
import org.springframework.core.io.FileSystemResource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import java.nio.file.*;
import java.time.Instant;
import java.util.*;
import static com.tecnocampus.LS2.protube_back.studio.StudioTestData.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class StudioControllerTest {
    @TempDir Path temp;
    StudioService studio=mock(StudioService.class);
    AuthService auth=mock(AuthService.class);
    StudioController controller=new StudioController(studio,auth);
    MockMvc mvc;
    MockHttpSession session() {
        var s=new MockHttpSession(); s.setAttribute("authUser",1L); s.setAttribute("authVersion",0);
        s.setAttribute("authDeadline",Instant.now().plusSeconds(120)); return s;
    }
    @BeforeEach void setup() {
        mvc=MockMvcBuilders.standaloneSetup(controller).build();
        when(auth.version(1L)).thenReturn(0);
    }
    @Test void permanentDeletionRequiresAuthentication() throws Exception {
        mvc.perform(delete("/api/studio/videos/u/permanent")).andExpect(status().isUnauthorized());
        verify(studio, never()).delete(any(), any());
        mvc.perform(delete("/api/studio/videos/u/permanent").session(session())).andExpect(status().isNoContent());
        verify(studio).delete(1L, "u");
    }
    @Test void authenticatesManagementEndpointsAndPreservesMetadata() throws Exception {
        var request=new StudioService.Start("clip.mp4",4,"a".repeat(64),metadata());
        when(studio.limits()).thenReturn(new StudioService.Limits(100,30,2,8));
        when(studio.list(1L)).thenReturn(List.of());
        mvc.perform(get("/api/studio/limits")).andExpect(jsonPath("$.maxBytes").value(100));
        mvc.perform(get("/api/studio/videos").session(session())).andExpect(status().isOk());
        mvc.perform(post("/api/studio/videos").session(session()).contentType("application/json").content(JSON.writeValueAsString(request))).andExpect(status().isOk());
        verify(studio).start(1L,request);
        mvc.perform(get("/api/studio/videos/u").session(session())).andExpect(status().isOk()); verify(studio).get(1L,"u");
        mvc.perform(patch("/api/studio/videos/u").session(session()).contentType("application/json").content(JSON.writeValueAsString(metadata())))
                .andExpect(status().isOk()); verify(studio).edit(1L,"u",metadata());
        mvc.perform(post("/api/studio/videos/u/finish").session(session())).andExpect(status().isOk()); verify(studio).finish(1L,"u");
        mvc.perform(delete("/api/studio/videos/u").session(session())).andExpect(status().isNoContent()); verify(studio).cancel(1L,"u");
        mvc.perform(get("/api/studio/videos")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/studio/videos").session(session()).contentType("application/json").content("{bad")).andExpect(status().isBadRequest());
    }
    @Test void forwardsBoundedBinaryBodiesAndReportsStorageFailures() throws Exception {
        mvc.perform(put("/api/studio/videos/u/chunk?offset=2").session(session()).contentType("application/octet-stream").content(new byte[]{1,2}))
                .andExpect(status().isOk());
        verify(studio).chunk(eq(1L),eq("u"),eq(2L),aryEq(new byte[]{1,2}));
        mvc.perform(put("/api/studio/videos/u/thumbnail").session(session()).contentType("application/octet-stream").content(new byte[]{3,4}))
                .andExpect(status().isOk());
        verify(studio).thumbnail(eq(1L),eq("u"),aryEq(new byte[]{3,4}));
        doThrow(new java.io.IOException("disk details")).when(studio).cancel(1L,"u");
        mvc.perform(delete("/api/studio/videos/u").session(session())).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("No se pudo guardar")));
    }
    @Test void mediaSupportsRangeRequestsAndPreviewsArePrivate() throws Exception {
        Path video=temp.resolve("360.mp4"); Files.write(video,new byte[]{1,2,3,4});
        Path thumbnail=temp.resolve("custom.jpg"); Files.write(thumbnail,new byte[]{5,6});
        when(studio.publicFile(null,"u","360.mp4")).thenReturn(new FileSystemResource(video));
        when(studio.preview(1L,"u","custom.jpg")).thenReturn(new FileSystemResource(thumbnail));
        mvc.perform(get("/api/studio/play/u/360.mp4").header("Range","bytes=0-1")).andExpect(status().isPartialContent())
                .andExpect(content().bytes(new byte[]{1,2})).andExpect(header().string("Cache-Control","no-store"));
        mvc.perform(get("/api/studio/videos/u/thumbnail/custom.jpg").session(session())).andExpect(content().contentType("image/jpeg"))
                .andExpect(header().string("X-Content-Type-Options","nosniff"));
        mvc.perform(get("/api/studio/play/u").session(session())).andExpect(status().isOk()); verify(studio).playback(1L,"u");
    }
    @Test void optionalIdentityNeverSilencesNonAuthenticationErrors() {
        var request=new MockHttpServletRequest(); assertNull(StudioController.viewer(request,auth));
        request.setSession(session()); assertEquals(1L,StudioController.viewer(request,auth));
        when(auth.version(1L)).thenThrow(new AuthFailure(403,"Forbidden"));
        assertEquals(403,assertThrows(AuthFailure.class, () -> StudioController.viewer(request,auth)).status);
    }
    private static byte[] aryEq(byte[] bytes) { return org.mockito.AdditionalMatchers.aryEq(bytes); }
}
