package com.academy.api;

import com.academy.domain.*;
import com.academy.repository.MemberRepository;
import com.academy.repository.StudyRoomRepository;
import com.academy.security.LoginMember;
import com.academy.service.RoomService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * REST API 의 오류 응답(400/401/403/404/429)과 숨은 방 접근 규칙을 실제 스프링 + 임시 SQLite DB 로 검증한다.
 * 실제 data/academy.db 는 건드리지 않는다 (target/test-academy.db 사용).
 */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:target/test-academy.db",
        "academy.demo.enabled=false",
        "academy.scheduling.enabled=false",
        "academy.upload-dir=target/test-uploads",
        "logging.file.name=target/test-academy.log"
})
@AutoConfigureMockMvc
class ApiErrorPathTest {

    @Autowired MockMvc mvc;
    @Autowired MemberRepository memberRepository;
    @Autowired StudyRoomRepository roomRepository;
    @Autowired RoomService roomService;

    private Member tester;

    @BeforeAll
    static void freshDb() throws IOException {
        Files.deleteIfExists(Path.of("target/test-academy.db"));
    }

    @BeforeEach
    void member() {
        tester = memberRepository.findByUsername("tester")
                .orElseGet(() -> memberRepository.save(new Member("tester", "{noop}x", "테스터", House.STAR)));
    }

    private MockHttpServletRequestBuilder asTester(MockHttpServletRequestBuilder b) {
        return b.with(user(new LoginMember(tester))).with(csrf()).contentType(MediaType.APPLICATION_JSON);
    }

    @Test
    void 로그인하지_않으면_API는_401() throws Exception {
        mvc.perform(get("/api/alchemy/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void CSRF_토큰이_없으면_403() throws Exception {
        mvc.perform(post("/api/alchemy/gather").with(user(new LoginMember(tester)))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"spot\":\"COURTYARD_FOUNTAIN#1\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void 채집_장소_형식이_틀리면_400과_fieldErrors() throws Exception {
        mvc.perform(asTester(post("/api/alchemy/gather")).content("{\"spot\":\"아무데나\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.spot").exists());
    }

    @Test
    void JSON_이_깨지면_400() throws Exception {
        mvc.perform(asTester(post("/api/alchemy/brew")).content("{quality:"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));
    }

    @Test
    void 같은_장소를_바로_다시_채집하면_429와_Retry_After() throws Exception {
        String body = "{\"spot\":\"COURTYARD_FOUNTAIN#7\"}";
        mvc.perform(asTester(post("/api/alchemy/gather")).content(body)).andExpect(status().isOk());
        mvc.perform(asTester(post("/api/alchemy/gather")).content(body))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.retryAfterSec").isNumber());
    }

    @Test
    void 재료가_없으면_조합은_400() throws Exception {
        mvc.perform(asTester(post("/api/alchemy/brew")).content("{\"recipe\":\"COURAGE_POTION\",\"quality\":90}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("모자라요")));
    }

    @Test
    void 없는_비밀은_404() throws Exception {
        mvc.perform(asTester(post("/api/castle/secrets/NOPE"))).andExpect(status().isNotFound());
    }

    @Test
    void 비밀의_방은_찾기_전엔_403_찾고_나면_입장_가능() throws Exception {
        StudyRoom chamber = roomRepository.findSecretRoom(CastleSecret.CHAMBER.name()).get(0);
        assertFalse(roomService.canAccess(tester.getId(), chamber));

        mvc.perform(asTester(post("/api/castle/secrets/CHAMBER"))).andExpect(status().is2xxSuccessful());
        assertTrue(roomService.canAccess(tester.getId(), chamber));
        // 두 번째 발견은 새로 만든 게 아니므로 200
        mvc.perform(asTester(post("/api/castle/secrets/CHAMBER"))).andExpect(status().isOk());
    }

    @Test
    void 다른_기숙사_휴게실은_들어갈_수_없다() {
        StudyRoom moon = roomRepository.findHouseLounge(House.MOON).get(0);
        StudyRoom star = roomRepository.findHouseLounge(House.STAR).get(0);
        assertFalse(roomService.canAccess(tester.getId(), moon));
        assertTrue(roomService.canAccess(tester.getId(), star));
    }

    @Test
    void 서버가_시작되면_대도서관이_만들어진다() {
        assertTrue(roomRepository.findAll().stream().anyMatch(r -> r.getTheme() == RoomTheme.GRAND_LIBRARY));
    }
}
