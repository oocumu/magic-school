package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.domain.PasswordResetToken;
import com.academy.exception.BusinessException;
import com.academy.repository.MemberRepository;
import com.academy.repository.PasswordResetTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** 재설정 링크: 해시만 저장, 30분 만료, 1회용, 1시간 3번 제한, 없는 계정도 똑같이 조용히 끝남 */
class PasswordResetServiceTest {

    private static final ZoneId Z = ZoneId.systemDefault();
    private MemberRepository members;
    private PasswordResetTokenRepository tokens;
    private MailService mail;
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private PasswordResetService service;
    private Member kim;
    private Instant now = Instant.parse("2026-12-15T10:00:00Z");

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        tokens = mock(PasswordResetTokenRepository.class);
        mail = mock(MailService.class);
        service = new PasswordResetService(members, tokens, encoder, mail, "https://nocturne.example/", "노크턴");
        service.setClock(Clock.fixed(now, Z));
        kim = new Member("kim", encoder.encode("old12345"), "김", House.MOON);
        kim.changeEmail("kim@example.com");
        when(members.findByUsername("kim")).thenReturn(Optional.of(kim));
        when(members.findByEmailIgnoreCase("kim@example.com")).thenReturn(Optional.of(kim));
        when(mail.isEnabled()).thenReturn(true);
        when(mail.send(anyString(), anyString(), anyString())).thenReturn(true);
        when(tokens.save(any(PasswordResetToken.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    /** request() 가 메일로 보낸 링크에서 토큰 원문을 꺼내고, 저장된 토큰도 돌려준다 */
    private String requestAndCaptureRaw(String who, PasswordResetToken[] saved) {
        service.request(who);
        ArgumentCaptor<String> body = ArgumentCaptor.forClass(String.class);
        verify(mail).send(eq("kim@example.com"), anyString(), body.capture());
        Matcher m = Pattern.compile("https://nocturne\\.example/password/reset\\?token=([A-Za-z0-9_-]+)").matcher(body.getValue());
        assertTrue(m.find(), "메일 본문에 재설정 링크가 있어야 함");
        ArgumentCaptor<PasswordResetToken> t = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(tokens).save(t.capture());
        saved[0] = t.getValue();
        return m.group(1);
    }

    @Test
    void 토큰은_원문이_아닌_SHA256_해시로_저장된다() {
        PasswordResetToken[] saved = new PasswordResetToken[1];
        String raw = requestAndCaptureRaw("kim@example.com", saved);
        assertEquals(43, raw.length(), "32바이트 → base64url 43글자");
        assertNotEquals(raw, saved[0].getTokenHash());
        assertEquals(PasswordResetService.sha256(raw), saved[0].getTokenHash());
        assertEquals(64, saved[0].getTokenHash().length());
        assertEquals(LocalDateTime.ofInstant(now, Z).plusMinutes(30), saved[0].getExpiresAt());
    }

    @Test
    void 링크는_한_번만_쓸_수_있고_다른_링크도_무효가_된다() {
        PasswordResetToken[] saved = new PasswordResetToken[1];
        String raw = requestAndCaptureRaw("kim", saved);
        PasswordResetToken other = new PasswordResetToken(kim, "x".repeat(64), LocalDateTime.ofInstant(now, Z), LocalDateTime.ofInstant(now, Z).plusMinutes(30));
        when(tokens.findByTokenHash(PasswordResetService.sha256(raw))).thenReturn(Optional.of(saved[0]));
        when(tokens.findByMemberAndUsedAtIsNull(kim)).thenReturn(List.of(other));

        assertTrue(service.isValid(raw));
        service.reset(raw, "brandNew9", "brandNew9");
        assertTrue(encoder.matches("brandNew9", kim.getPassword()));
        assertFalse(kim.isMustChangePassword());
        assertNotNull(saved[0].getUsedAt());
        assertNotNull(other.getUsedAt(), "같은 회원의 다른 링크도 무효");

        assertFalse(service.isValid(raw));
        assertThrows(BusinessException.class, () -> service.reset(raw, "again123", "again123"));
    }

    @Test
    void 삼십분이_지나면_만료된다() {
        PasswordResetToken[] saved = new PasswordResetToken[1];
        String raw = requestAndCaptureRaw("kim", saved);
        when(tokens.findByTokenHash(PasswordResetService.sha256(raw))).thenReturn(Optional.of(saved[0]));

        service.setClock(Clock.fixed(now.plus(Duration.ofMinutes(29)), Z));
        assertTrue(service.isValid(raw));
        service.setClock(Clock.fixed(now.plus(Duration.ofMinutes(31)), Z));
        assertFalse(service.isValid(raw));
        assertThrows(BusinessException.class, () -> service.reset(raw, "brandNew9", "brandNew9"));
    }

    @Test
    void 틀린_토큰은_통과하지_못한다() {
        when(tokens.findByTokenHash(anyString())).thenReturn(Optional.empty());
        assertFalse(service.isValid("not-a-real-token"));
        assertFalse(service.isValid(null));
        assertThrows(BusinessException.class, () -> service.reset("not-a-real-token", "brandNew9", "brandNew9"));
    }

    @Test
    void 한_시간에_세_번까지만_보낸다() {
        when(tokens.countByMemberAndCreatedAtAfter(eq(kim), any())).thenReturn(3L);
        service.request("kim");
        verify(tokens, never()).save(any());
        verify(mail, never()).send(anyString(), anyString(), anyString());
    }

    @Test
    void 없는_계정이나_메일_꺼짐은_조용히_끝난다() {
        when(members.findByUsername("ghost")).thenReturn(Optional.empty());
        service.request("ghost");
        service.request("");
        when(mail.isEnabled()).thenReturn(false);
        service.request("kim");
        verify(tokens, never()).save(any());
        verify(mail, never()).send(anyString(), anyString(), anyString());
    }
}
