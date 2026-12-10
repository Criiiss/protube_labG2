package com.tecnocampus.LS2.protube_back.profile.adapter.in;

import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.MyProfileResponseDTO;
import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.ProfileController;
import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.ProfileResponseDTO;
import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.ProfileWebMapper;
import com.tecnocampus.LS2.protube_back.profile.application.port.in.*;
import com.tecnocampus.LS2.protube_back.profile.domain.model.ProfilePrivacySettings;
import com.tecnocampus.LS2.protube_back.profile.domain.model.UserProfile;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.time.OffsetDateTime;

import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.UpdateProfileRequestDTO;
import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.ChangeUsernameRequestDTO;
import com.tecnocampus.LS2.protube_back.profile.adapter.in.web.UpdatePrivacySettingsRequestDTO;
import com.tecnocampus.LS2.protube_back.profile.application.command.UpdateProfileCommand;
import com.tecnocampus.LS2.protube_back.profile.application.command.ChangeUserNameCommand;
import com.tecnocampus.LS2.protube_back.profile.application.command.UpdatePrivacySettingsCommand;
import com.tecnocampus.LS2.protube_back.profile.domain.model.PrivacyVisibility;
import static org.junit.jupiter.api.Assertions.assertEquals;

@ExtendWith(MockitoExtension.class)
public class ProfileControllerTest {

    @Mock
    private GetMyProfileUseCase getMyProfileUseCase;
    @Mock
    private GetPublicProfileUseCase getPublicProfileUseCase;
    @Mock
    private UpdateProfileUseCase updateProfileUseCase;
    @Mock
    private ChangeUserNameUseCase changeUserNameUseCase;
    @Mock
    private UpdatePrivacySettingsUseCase updatePrivacySettingsUseCase;
    @Mock
    private RemoveBannerUseCase removeBannerUseCase;
    @Mock
    private RemoveAvatarUseCase removeAvatarUseCase;

    private ProfileController controller;
    private UserProfile profile;



    @BeforeEach
    void setUp(){
        controller = new ProfileController(getMyProfileUseCase,getPublicProfileUseCase,updateProfileUseCase,changeUserNameUseCase,updatePrivacySettingsUseCase,new ProfileWebMapper(),removeBannerUseCase,removeAvatarUseCase);
        profile = new UserProfile((long) 1D,"maria_23","Maria","/avatar.png","Biography","/banner.png", ProfilePrivacySettings.defaultSettings(), OffsetDateTime.parse("2026-10-19T12:00:00Z"));
    }

    @Test
    public void returnsMyProfile() {
        when(getMyProfileUseCase.getMyProfile((long) 1D)).thenReturn(profile);
        ResponseEntity<MyProfileResponseDTO> response = controller.getMyProfile((long) 1D);
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("maria_23", response.getBody().username());
    }

    @Test
    public void returnsPublicProfileWithoutPrivacyFields(){
        when(getPublicProfileUseCase.getPublicProfile("maria_23")).thenReturn(profile);
        ResponseEntity<ProfileResponseDTO> response = controller.getPublicProfile("maria_23");
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("maria_23", response.getBody().username());
        assertEquals("/avatar.png",response.getBody().avatarUrl());
    }

    @Test
    public void removesAvatar(){
        when(removeAvatarUseCase.removeAvatar((long) 1D)).thenReturn(profile);
        ResponseEntity<MyProfileResponseDTO> response = controller.removeAvatar((long) 1D);
        assertEquals(HttpStatus.OK, response.getStatusCode());
    }
    @Test
    public void removesBanner(){
        when(removeBannerUseCase.removeBanner((long) 1D)).thenReturn(profile);
        ResponseEntity<MyProfileResponseDTO> response = controller.removeBanner((long) 1D);
        assertEquals(HttpStatus.OK, response.getStatusCode());
    }

    @Test
    void updatesMetadataAndReturnsTheMappedProfile() {
        var command = new UpdateProfileCommand("New name", "New biography", "/new-avatar.png", "/new-banner.png");
        profile.updateProfile(command.displayName(), command.biography(), command.avatarUrl(), command.bannerUrl());
        when(updateProfileUseCase.updateProfile(1L, command)).thenReturn(profile);
        var response = controller.updateProfile(1L,
                new UpdateProfileRequestDTO("New name", "New biography", "/new-avatar.png", "/new-banner.png"));
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("New name", response.getBody().displayName());
        assertEquals("New biography", response.getBody().biography());
        assertEquals("/new-avatar.png", response.getBody().avatarUrl());
        assertEquals("/new-banner.png", response.getBody().bannerUrl());
        verify(updateProfileUseCase).updateProfile(1L, command);
    }

    @Test
    void changesUsernameAndReturnsTheUpdatedName() {
        var command = new ChangeUserNameCommand("new_owner");
        profile.changeUserName("new_owner");
        when(changeUserNameUseCase.changeUserName(1L, command)).thenReturn(profile);
        var response = controller.changeUserName(1L, new ChangeUsernameRequestDTO("new_owner"));
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("new_owner", response.getBody().username());
        verify(changeUserNameUseCase).changeUserName(1L, command);
    }

    @Test
    void updatesAndReturnsBothPrivacySettings() {
        var command = new UpdatePrivacySettingsCommand(PrivacyVisibility.PRIVATE, PrivacyVisibility.PUBLIC);
        profile.updatePrivacySettings(new ProfilePrivacySettings(PrivacyVisibility.PRIVATE, PrivacyVisibility.PUBLIC));
        when(updatePrivacySettingsUseCase.updatePrivacySettings(1L, command)).thenReturn(profile);
        var response = controller.updatePrivacySettings(1L,
                new UpdatePrivacySettingsRequestDTO(PrivacyVisibility.PRIVATE, PrivacyVisibility.PUBLIC));
        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals(PrivacyVisibility.PRIVATE, response.getBody().subscriptionsVisibility());
        assertEquals(PrivacyVisibility.PUBLIC, response.getBody().likedVideosVisibility());
        verify(updatePrivacySettingsUseCase).updatePrivacySettings(1L, command);
    }
}
