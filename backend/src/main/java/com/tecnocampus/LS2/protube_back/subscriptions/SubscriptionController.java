package com.tecnocampus.LS2.protube_back.subscriptions;

import com.tecnocampus.LS2.protube_back.auth.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/subscriptions")
public class SubscriptionController {
    private final SubscriptionService service;
    private final AuthService auth;
    public SubscriptionController(SubscriptionService service, AuthService auth) { this.service = service; this.auth = auth; }
    @GetMapping public List<String> list(HttpServletRequest request) { return service.list(AuthController.requireUser(request, auth)); }
    @GetMapping("/channels/{username}") public SubscriptionService.State state(@PathVariable String username, HttpServletRequest request) {
        return service.state(username, AuthController.optionalUser(request, auth));
    }
    @PutMapping("/channels/{username}") public SubscriptionService.State subscribe(@PathVariable String username, HttpServletRequest request) {
        return service.change(username, AuthController.requireUser(request, auth), true);
    }
    @DeleteMapping("/channels/{username}") public SubscriptionService.State unsubscribe(@PathVariable String username, HttpServletRequest request) {
        return service.change(username, AuthController.requireUser(request, auth), false);
    }
    @ExceptionHandler(AuthFailure.class)
    public org.springframework.http.ResponseEntity<?> failure(AuthFailure failure) {
        return org.springframework.http.ResponseEntity.status(failure.status).body(java.util.Map.of("message", failure.getMessage()));
    }
}
