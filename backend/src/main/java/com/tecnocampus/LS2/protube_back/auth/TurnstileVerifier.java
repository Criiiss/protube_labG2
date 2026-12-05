package com.tecnocampus.LS2.protube_back.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;

@Component
public class TurnstileVerifier {
    private final ObjectMapper json;
    private final HttpClient client;
    private final String siteKey;
    private final String secret;
    private final Set<String> hostnames;
    private final boolean testKeys;
    private final boolean configured;

    @Autowired
    public TurnstileVerifier(ObjectMapper json,
            @Value("${protube.auth.turnstile.site-key:}") String siteKey,
            @Value("${protube.auth.turnstile.secret-key:}") String secret,
            @Value("${protube.auth.turnstile.hostnames:}") String hostnames,
            @Value("${protube.auth.turnstile.allow-test-keys:false}") boolean allowTestKeys) {
        this(json, siteKey, secret, hostnames, allowTestKeys,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
    }

    TurnstileVerifier(ObjectMapper json, String siteKey, String secret, String hostnames, boolean allowTestKeys, HttpClient client) {
        this.json = json; this.client = client; this.siteKey = siteKey.strip(); this.secret = secret.strip();
        this.hostnames = trimmed(new HashSet<>(Arrays.asList(hostnames.split(","))));
        testKeys = this.siteKey.matches("[123]x000.*") || this.secret.matches("[123]x000.*");
        configured = !this.siteKey.isEmpty() && !this.secret.isEmpty() && !this.hostnames.isEmpty() && (!testKeys || allowTestKeys);
    }

    private static Set<String> trimmed(Set<String> names) {
        var clean = new HashSet<String>();
        for (String name : names) if (!name.isBlank()) clean.add(name.strip());
        return clean;
    }

    String siteKey() { return configured ? siteKey : ""; }

    void verify(String token) {
        if (!configured) throw new AuthFailure(503, "El registro no tiene configurada la comprobación de seguridad.");
        if (token == null || token.isBlank() || token.length() > 2048) throw invalid();
        try {
            var request = HttpRequest.newBuilder(URI.create("https://challenges.cloudflare.com/turnstile/v0/siteverify"))
                    .timeout(Duration.ofSeconds(7)).header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of("secret", secret, "response", token)))).build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw unavailable();
            var result = json.readTree(response.body());
            if (result == null || !result.path("success").isBoolean() || !result.path("success").booleanValue()) throw invalid();
            if (!testKeys && (!hostnames.contains(result.path("hostname").asText()) || !"register".equals(result.path("action").asText()))) throw invalid();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException ex) { throw unavailable(); }
    }

    private static AuthFailure invalid() {
        return new AuthFailure(400, "Completa de nuevo la comprobación de seguridad.", Map.of("captcha", "Comprobación inválida o caducada."));
    }
    private static AuthFailure unavailable() {
        return new AuthFailure(503, "No se pudo verificar la comprobación de seguridad. Inténtalo de nuevo.");
    }
}
