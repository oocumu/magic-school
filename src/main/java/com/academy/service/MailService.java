package com.academy.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * 메일 보내기 창구. 메일 설정(MAIL_HOST)이 없으면 보내지 않고 false 를 돌려준다 → 서버는 그대로 잘 켜진다.
 *
 * 역할: 임시 비밀번호·재설정 링크 메일을 보낸다. 설정이 없거나 실패하면 false (예외를 밖으로 던지지 않음).
 * 누가 부르나: AccountService(임시 비밀번호), PasswordResetService(재설정 링크)
 * 누구를 부르나: Spring 의 JavaMailSender (spring.mail.host 가 있을 때만 생김 → ObjectProvider 로 "있으면" 꺼내 씀)
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final ObjectProvider<JavaMailSender> senderProvider;
    private final String host;
    private final String from;

    public MailService(ObjectProvider<JavaMailSender> senderProvider,
                       @Value("${spring.mail.host:}") String host,
                       @Value("${academy.mail.from:}") String from,
                       @Value("${spring.mail.username:}") String username) {
        this.senderProvider = senderProvider;
        this.host = host == null ? "" : host.trim();
        this.from = from != null && !from.isBlank() ? from.trim() : (username == null ? "" : username.trim());
    }

    /** 메일 서버 주소가 설정돼 있나? */
    public boolean isEnabled() {
        return !host.isEmpty() && senderProvider.getIfAvailable() != null;
    }

    /**
     * 메일 한 통 보내기. 본문에는 비밀번호/링크가 들어 있으므로 로그에는 절대 본문을 남기지 않는다.
     * @return 보냈으면 true, 설정이 없거나 실패하면 false
     */
    public boolean send(String to, String subject, String text) {
        if (to == null || to.isBlank()) return false;
        JavaMailSender sender = senderProvider.getIfAvailable();
        if (host.isEmpty() || sender == null) {
            log.info("메일 설정(MAIL_HOST)이 없어 메일을 보내지 않았어요: 제목 '{}'", subject);
            return false;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            if (!from.isEmpty()) msg.setFrom(from);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(text);
            sender.send(msg);
            log.info("메일 보냄: 제목 '{}' → {}", subject, mask(to));
            return true;
        } catch (RuntimeException e) {
            log.warn("메일 보내기 실패: 제목 '{}' → {} ({})", subject, mask(to), e.getClass().getSimpleName());
            return false;
        }
    }

    /** 로그용: abcd@gmail.com → ab***@gmail.com */
    static String mask(String email) {
        int at = email.indexOf('@');
        if (at <= 0) return "***";
        return email.substring(0, Math.min(2, at)) + "***" + email.substring(at);
    }
}
