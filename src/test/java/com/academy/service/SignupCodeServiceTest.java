package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.domain.SignupCode;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.repository.MemberRepository;
import com.academy.repository.SignupCodeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** 추천 코드: 관리자만 발급, 횟수·기한·사용 중지 규칙 확인 */
class SignupCodeServiceTest {

    private SignupCodeRepository codes;
    private MemberRepository members;
    private SignupCodeService service;
    private Member admin;
    private Member student;

    @BeforeEach
    void setUp() {
        codes = mock(SignupCodeRepository.class);
        members = mock(MemberRepository.class);
        service = new SignupCodeService(codes, members);
        admin = new Member("admin", "x", "교장", House.STAR);
        admin.promoteToAdmin();
        student = new Member("kim", "x", "김", House.MOON);
        when(members.findById(1L)).thenReturn(Optional.of(admin));
        when(members.findById(2L)).thenReturn(Optional.of(student));
        when(codes.existsByCode(anyString())).thenReturn(false);
        when(codes.save(any(SignupCode.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void 관리자만_발급할_수_있다() {
        SignupCode c = service.issue(1L, "3조", 2, 7);
        assertTrue(c.getCode().matches("NOC-[A-Z2-9]{6}"));
        assertTrue(c.isUsable());
        assertThrows(ForbiddenException.class, () -> service.issue(2L, null, 1, 7));
    }

    @Test
    void 횟수를_다_쓰면_더_가입할_수_없다() {
        SignupCode c = new SignupCode("NOC-AAAAAA", null, admin, 1, null);
        when(codes.findByCode("NOC-AAAAAA")).thenReturn(Optional.of(c));
        service.consume(" noc-aaaaaa ");           // 소문자·공백도 허용
        assertEquals(1, c.getUseCount());
        BusinessException e = assertThrows(BusinessException.class, () -> service.consume("NOC-AAAAAA"));
        assertEquals(400, e.getStatus());
    }

    @Test
    void 기한이_지나거나_중지된_코드는_쓸_수_없다() {
        SignupCode expired = new SignupCode("NOC-BBBBBB", null, admin, 5, LocalDateTime.now().minusMinutes(1));
        SignupCode revoked = new SignupCode("NOC-CCCCCC", null, admin, 5, null);
        revoked.revoke();
        ReflectionTestUtils.setField(revoked, "id", 9L);
        when(codes.findByCode("NOC-BBBBBB")).thenReturn(Optional.of(expired));
        when(codes.findByCode("NOC-CCCCCC")).thenReturn(Optional.of(revoked));
        assertFalse(service.isUsable("NOC-BBBBBB"));
        assertFalse(service.isUsable("NOC-CCCCCC"));
        assertFalse(service.isUsable("없는코드"));
        assertEquals("기한 만료", expired.getStatus());
        assertEquals("사용 중지", revoked.getStatus());
    }
}
