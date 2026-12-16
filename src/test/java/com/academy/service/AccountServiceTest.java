package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.exception.BusinessException;
import com.academy.exception.ForbiddenException;
import com.academy.repository.MemberRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** 임시 비밀번호 발급(해시 저장·강제 변경 표시·메일 실패 시 화면 표시)과 비밀번호 변경 규칙 */
class AccountServiceTest {

    private MemberRepository members;
    private MailService mail;
    private final PasswordEncoder encoder = new BCryptPasswordEncoder(4);    // 테스트라 가볍게
    private AccountService service;
    private Member admin;
    private Member student;

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        mail = mock(MailService.class);
        service = new AccountService(members, encoder, mail, "노크턴");
        admin = new Member("admin", encoder.encode("admin1234"), "교장", House.STAR);
        admin.promoteToAdmin();
        student = new Member("kim", encoder.encode("old12345"), "김", House.MOON);
        student.changeEmail("kim@example.com");
        when(members.findById(1L)).thenReturn(Optional.of(admin));
        when(members.findById(2L)).thenReturn(Optional.of(student));
    }

    @Test
    void 임시_비밀번호는_해시로_저장되고_강제_변경이_켜진다() {
        when(mail.send(anyString(), anyString(), anyString())).thenReturn(true);
        AccountService.TempPasswordResult r = service.issueTempPassword(1L, 2L);

        assertTrue(r.mailed());
        assertNull(r.tempPassword(), "메일로 보냈으면 화면에 원문을 돌려주지 않는다");
        assertTrue(student.isMustChangePassword());
        assertTrue(student.getPassword().startsWith("$2"), "BCrypt 해시만 저장");
        assertFalse(encoder.matches("old12345", student.getPassword()), "옛 비밀번호는 더 이상 안 됨");
        verify(mail).send(eq("kim@example.com"), contains("임시 비밀번호"), anyString());
    }

    @Test
    void 메일을_못_보내면_관리자_화면에_한번_보여줄_원문을_돌려준다() {
        when(mail.send(anyString(), anyString(), anyString())).thenReturn(false);    // 설정 없음/실패
        AccountService.TempPasswordResult r = service.issueTempPassword(1L, 2L);

        assertFalse(r.mailed());
        assertNotNull(r.tempPassword());
        assertEquals(PasswordPolicy.TEMP_LENGTH, r.tempPassword().length());
        assertTrue(r.tempPassword().matches(PasswordPolicy.PATTERN), "임시 비밀번호도 가입 규칙을 지킨다");
        assertFalse(r.tempPassword().matches(".*[0O1lI].*"), "헷갈리는 글자 없음");
        assertTrue(encoder.matches(r.tempPassword(), student.getPassword()), "원문과 저장된 해시가 짝이 맞음");
    }

    @Test
    void 이메일이_없는_회원은_메일을_시도하지_않는다() {
        student.changeEmail(null);
        AccountService.TempPasswordResult r = service.issueTempPassword(1L, 2L);
        assertFalse(r.mailed());
        assertNotNull(r.tempPassword());
        verifyNoInteractions(mail);
    }

    @Test
    void 관리자가_아니면_발급할_수_없다() {
        assertThrows(ForbiddenException.class, () -> service.issueTempPassword(2L, 1L));
    }

    @Test
    void 비밀번호를_바꾸면_강제_변경이_풀린다() {
        student.resetToTemporaryPassword(encoder.encode("Temp2345ab"));
        assertThrows(BusinessException.class, () -> service.changePassword(2L, "wrong", "new12345", "new12345"));
        assertThrows(BusinessException.class, () -> service.changePassword(2L, "Temp2345ab", "short1", "short1"));
        assertThrows(BusinessException.class, () -> service.changePassword(2L, "Temp2345ab", "onlyletters", "onlyletters"));
        assertThrows(BusinessException.class, () -> service.changePassword(2L, "Temp2345ab", "new12345", "new12346"));

        service.changePassword(2L, "Temp2345ab", "new12345", "new12345");
        assertFalse(student.isMustChangePassword());
        assertTrue(encoder.matches("new12345", student.getPassword()));
        assertNotNull(student.getPasswordChangedAt());
    }
}
