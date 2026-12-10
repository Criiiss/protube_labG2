package com.tecnocampus.LS2.protube_back.subscriptions;

import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.UserJpaEntity;
import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Table(name = "channel_subscriptions", uniqueConstraints = @UniqueConstraint(columnNames = {"subscriber_id", "channel_id"}))
public class Subscription {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @ManyToOne(optional = false) @JoinColumn(name = "subscriber_id") @OnDelete(action = OnDeleteAction.CASCADE)
    UserJpaEntity subscriber;
    @ManyToOne(optional = false) @JoinColumn(name = "channel_id") @OnDelete(action = OnDeleteAction.CASCADE)
    UserJpaEntity channel;
    protected Subscription() {}
    Subscription(UserJpaEntity subscriber, UserJpaEntity channel) { this.subscriber = subscriber; this.channel = channel; }
}
