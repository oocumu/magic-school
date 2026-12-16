package com.academy.config;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.domain.Wand;
import com.academy.security.LoginMember;
import com.academy.service.MemberService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** 입학 문지기: 준비 중인 입학생은 지금 단계로, API 는 403 JSON, 다 끝난 회원·비회원은 통과 */
class OnboardingInterceptorTest {

    private final MemberService members = mock(MemberService.class);
    private final OnboardingInterceptor gate = new OnboardingInterceptor(members, new ObjectMapper().findAndRegisterModules());

    @AfterEach
    void clear() { SecurityContextHolder.clearContext(); }

    private void login(Member m, long id) {
        ReflectionTestUtils.setField(m, "id", id);
        when(members.find(id)).thenReturn(Optional.of(m));
        LoginMember lm = new LoginMember(m);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(lm, null, List.of()));
    }

    private MockHttpServletResponse call(String uri, boolean[] passed) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("GET", uri);
        MockHttpServletResponse res = new MockHttpServletResponse();
        passed[0] = gate.preHandle(req, res, new Object());
        return res;
    }

    @Test
    void anonymousPasses() throws Exception {
        boolean[] ok = new boolean[1];
        call("/castle", ok);
        assertTrue(ok[0]);
    }

    @Test
    void newStudentIsSentToCharacterStep() throws Exception {
        Member m = new Member("new", "x", "새내기", null);
        m.startOnboarding(null);
        login(m, 10L);
        boolean[] ok = new boolean[1];
        MockHttpServletResponse res = call("/castle", ok);
        assertFalse(ok[0]);
        assertEquals("/welcome/character", res.getRedirectedUrl());
    }

    @Test
    void sortedStudentWithoutWandIsSentToWandStepAndApiGets403() throws Exception {
        Member m = new Member("mid", "x", "중간", null);
        m.startOnboarding(House.MOON);
        m.moveOnboardingTo(com.academy.domain.OnboardingStep.SORTING);
        m.assignHouse(House.MOON);
        login(m, 11L);
        boolean[] ok = new boolean[1];
        assertEquals("/welcome/wand", call("/me", ok).getRedirectedUrl());
        assertFalse(ok[0]);
        MockHttpServletResponse api = call("/api/rooms", ok);
        assertFalse(ok[0]);
        assertEquals(403, api.getStatus());
        assertTrue(api.getContentType().startsWith("application/json"));
        assertTrue(api.getContentAsString().contains("/welcome/wand"));
    }

    @Test
    void finishedOrExistingMemberPasses() throws Exception {
        Member m = new Member("luna", "x", "루나", House.MOON);    // 예전 회원: 기숙사 있음
        m.chooseWand(new Wand("oak", "star", 11, "#5a3b24", "plain"));
        login(m, 12L);
        boolean[] ok = new boolean[1];
        call("/castle", ok);
        assertTrue(ok[0]);
    }

    @Test
    void excludedPathsCoverOnboardingAndStatic() {
        List<String> ex = OnboardingInterceptor.EXCLUDED;
        for (String p : List.of("/welcome/**", "/api/onboarding/**", "/css/**", "/js/**", "/logout", "/error", "/password/**")) {
            assertTrue(ex.contains(p), p);
        }
    }
}
