package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.exception.BusinessException;
import com.academy.repository.MemberRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:target/test-withdraw.db",
        "academy.demo.enabled=false",
        "academy.scheduling.enabled=false",
        "academy.upload-dir=target/test-uploads",
        "logging.file.name=target/test-academy.log"
})
@Transactional
class WithdrawServiceTest {

    @Autowired WithdrawService withdrawService;
    @Autowired MemberRepository memberRepository;
    @Autowired PasswordEncoder encoder;

    @Test
    void withdrawRemovesPersonalInfoAndFreesUsername() {
        Member m = new Member("leaver01", encoder.encode("pass1234"), "떠날사람", House.STAR);
        m.changeEmail("leaver@example.com");
        memberRepository.save(m);

        assertThrows(BusinessException.class, () -> withdrawService.withdraw(m.getId(), "wrong999"));

        withdrawService.withdraw(m.getId(), "pass1234");
        Member after = memberRepository.findById(m.getId()).orElseThrow();
        assertTrue(after.isWithdrawn());
        assertEquals("left_" + m.getId(), after.getUsername());
        assertEquals("떠난 마법사", after.getNickname());
        assertNull(after.getEmail());
        assertFalse(encoder.matches("pass1234", after.getPassword()));
        assertTrue(memberRepository.findByUsername("leaver01").isEmpty());
    }

    @Test
    void adminCannotWithdraw() {
        Member admin = memberRepository.findByUsername("admin").orElseThrow();
        assertThrows(BusinessException.class, () -> withdrawService.withdraw(admin.getId(), "admin1234"));
    }
}
