package com.tecnocampus.LS2.protube_back.subscriptions;

import com.tecnocampus.LS2.protube_back.profile.adapter.out.persistence.UserJpaEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.*;

public interface Subscriptions extends JpaRepository<Subscription, Long> {
    boolean existsBySubscriberIdAndChannelId(Long subscriberId, Long channelId);
    long countByChannelId(Long channelId);
    long deleteBySubscriberIdAndChannelId(Long subscriberId, Long channelId);
    @Query("select s.channel.username from Subscription s where s.subscriber.id = :id order by s.channel.username")
    List<String> channels(@Param("id") Long id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from UserJpaEntity u where u.username = :username")
    Optional<UserJpaEntity> lockChannel(@Param("username") String username);
}
