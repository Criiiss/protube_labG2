package com.tecnocampus.LS2.protube_back.analytics;

import com.tecnocampus.LS2.protube_back.auth.AttemptLimiter;
import com.tecnocampus.LS2.protube_back.auth.AuthController;
import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import com.tecnocampus.LS2.protube_back.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Collections;
import java.util.Map;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {
    private final AnalyticsTracker tracker;
    private final AnalyticsService analytics;
    private final AuthService auth;
    private final AttemptLimiter limiter;

    public AnalyticsController(AnalyticsTracker tracker, AnalyticsService analytics, AuthService auth, AttemptLimiter limiter) {
        this.tracker = tracker; this.analytics = analytics; this.auth = auth; this.limiter = limiter;
    }

    @PostMapping("/play")
    public Map<String, Long> play(@RequestBody AnalyticsTracker.Play body, HttpServletRequest request) {
        limit(request);
        Long id = tracker.play(body, AuthController.optionalUser(request, auth), request.getHeader("User-Agent"), request.getHeader("CF-IPCountry"));
        return Collections.singletonMap("playId", id);
    }

    @PostMapping("/progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void progress(@RequestBody AnalyticsTracker.Progress body, HttpServletRequest request) {
        limit(request);
        tracker.progress(body);
    }

    @PostMapping("/events")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void events(@RequestBody AnalyticsTracker.Events body, HttpServletRequest request) {
        limit(request);
        tracker.events(body, AuthController.optionalUser(request, auth));
    }

    @GetMapping("/channel")
    public AnalyticsService.ChannelReport channel(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                  HttpServletRequest request) {
        return analytics.channel(AuthController.requireUser(request, auth), from, to);
    }

    @GetMapping("/videos/{id}")
    public AnalyticsService.VideoReport video(@PathVariable long id,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                              HttpServletRequest request) {
        return analytics.video(AuthController.requireUser(request, auth), id, from, to);
    }

    @ExceptionHandler(AuthFailure.class)
    ResponseEntity<Map<String, String>> failure(AuthFailure ex) {
        return ResponseEntity.status(ex.status).body(Map.of("message", ex.getMessage()));
    }

    // ip only used for the rate limit, we don't save it
    private void limit(HttpServletRequest request) { limiter.check("analytics:" + request.getRemoteAddr(), 2000); }
}
