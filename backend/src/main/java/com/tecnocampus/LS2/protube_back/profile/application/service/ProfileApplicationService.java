package com.tecnocampus.LS2.protube_back.profile.application.service;

import com.tecnocampus.LS2.protube_back.profile.application.command.ChangeUserNameCommand;
import com.tecnocampus.LS2.protube_back.profile.application.command.UpdatePrivacySettingsCommand;
import com.tecnocampus.LS2.protube_back.profile.application.command.UpdateProfileCommand;
import com.tecnocampus.LS2.protube_back.profile.application.port.in.*;
import com.tecnocampus.LS2.protube_back.profile.application.port.out.ProfileRepository;
import com.tecnocampus.LS2.protube_back.profile.domain.exception.ProfileNotFoundException;
import com.tecnocampus.LS2.protube_back.profile.domain.exception.UserNameAlreadyExistException;
import com.tecnocampus.LS2.protube_back.profile.domain.model.ProfilePrivacySettings;
import com.tecnocampus.LS2.protube_back.profile.domain.model.UserProfile;
import com.tecnocampus.LS2.protube_back.profile.domain.service.ProfileValidator;
import org.springframework.stereotype.Service;
import java.util.Locale;

@Service
public class ProfileApplicationService implements GetMyProfileUseCase, GetPublicProfileUseCase, UpdateProfileUseCase, ChangeUserNameUseCase, UpdatePrivacySettingsUseCase, RemoveAvatarUseCase, RemoveBannerUseCase {

    private final ProfileRepository profileRepository;
    private final ProfileValidator profileValidator;


    public ProfileApplicationService(ProfileRepository profileRepository, ProfileValidator profileValidator) {
        this.profileRepository = profileRepository;
        this.profileValidator = profileValidator;
    }

    @Override
    public UserProfile changeUserName(long userId, ChangeUserNameCommand command) {
        UserProfile profile = findUserProfileById(userId);
        String normalizeUsername = profileValidator.normalizeUsername(command.username());
        boolean exists = profileRepository.existsByUsernameNotID(normalizeUsername, userId);
        if(exists) throw new UserNameAlreadyExistException(normalizeUsername);
        profile.changeUserName(normalizeUsername);
        return profileRepository.save(profile);
    }

    @Override
    public UserProfile getMyProfile(Long userId) {
        return profileRepository.findById(userId).orElseThrow(() -> new ProfileNotFoundException(userId)) ;
    }

    @Override
    public UserProfile getPublicProfile(String username) {
        String wanted = username == null ? "" : username.trim();
        if (wanted.isEmpty()) throw new ProfileNotFoundException(wanted);
        return profileRepository.findByUsername(wanted)
                .or(() -> profileRepository.findByUsername(wanted.toLowerCase(Locale.ROOT)))
                .orElseThrow(() -> new ProfileNotFoundException(wanted));
    }

    @Override
    public UserProfile updatePrivacySettings(long userId, UpdatePrivacySettingsCommand command) {
        UserProfile profile = findUserProfileById(userId);
        ProfilePrivacySettings newSettings = new ProfilePrivacySettings(command.subscriptionsVisibility(),command.likedVideosVisibility());
        profile.updatePrivacySettings(newSettings);
        return profileRepository.save(profile);
    }

    @Override
    public UserProfile updateProfile(long userId, UpdateProfileCommand command) {
        UserProfile profile = findUserProfileById(userId);
        profile.updateProfile(command.displayName(), command.biography(), command.avatarUrl(), command.bannerUrl());
        return profileRepository.save(profile);
    }

    private UserProfile findUserProfileById(Long userId) {
        return profileRepository.findById(userId).orElseThrow(() -> new ProfileNotFoundException(userId));
    }

    @Override
    public UserProfile removeAvatar(long userId) {
        UserProfile profile = findUserProfileById(userId);
        profile.removeAvatar();
        return profileRepository.save(profile);
    }

    @Override
    public UserProfile removeBanner(long userId) {
        UserProfile profile = findUserProfileById(userId);
        profile.removeBanner();
        return profileRepository.save(profile);
    }
}
