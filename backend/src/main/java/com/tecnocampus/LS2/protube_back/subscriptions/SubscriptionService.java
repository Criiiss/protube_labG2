package com.tecnocampus.LS2.protube_back.subscriptions;

import com.tecnocampus.LS2.protube_back.auth.AuthFailure;
import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.SpringDataUserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
public class SubscriptionService {
    private final Subscriptions subscriptions;
    private final SpringDataUserRepository users;
    public record State(long subscribersCount, boolean subscribed, boolean ownChannel, boolean authenticated) {}
    public SubscriptionService(Subscriptions subscriptions, SpringDataUserRepository users) {
        this.subscriptions = subscriptions; this.users = users;
    }
    public State state(String username, Long viewer) {
        var channel = users.findByUsername(username).orElseThrow(() -> new AuthFailure(404, "No se encontró el canal."));
        return state(channel.getId(), viewer);
    }
    private State state(Long channel, Long viewer) {
        return new State(subscriptions.countByChannelId(channel),
                viewer != null && subscriptions.existsBySubscriberIdAndChannelId(viewer, channel),
                channel.equals(viewer), viewer != null);
    }
    public List<String> list(Long viewer) { return subscriptions.channels(viewer); }
    @Transactional
    public State change(String username, Long viewer, boolean subscribe) {
        var channel = subscriptions.lockChannel(username).orElseThrow(() -> new AuthFailure(404, "No se encontró el canal."));
        if (channel.getId().equals(viewer)) throw new AuthFailure(400, "No puedes suscribirte a tu propio canal.");
        var subscriber = users.findById(viewer).orElseThrow(() -> new AuthFailure(401, "Inicia sesión para continuar."));
        if (subscribe) {
            if (!subscriptions.existsBySubscriberIdAndChannelId(viewer, channel.getId())) subscriptions.saveAndFlush(new Subscription(subscriber, channel));
        } else subscriptions.deleteBySubscriberIdAndChannelId(viewer, channel.getId());
        return state(channel.getId(), viewer);
    }
}
