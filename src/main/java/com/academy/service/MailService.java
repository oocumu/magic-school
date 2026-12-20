package com.academy.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * 메일 보내기 창구. 두 가지 방법 중 설정된 것으로 보낸다.
 * 1) BREVO_API_KEY 가 있으면 Brevo 웹 API(HTTPS)로 보낸다.
 *    Railway 무료/체험/Hobby 요금제는 SMTP(메일 서버 직접 연결)를 막기 때문에 이 방법을 쓴다.
 * 2) 없으면 MAIL_HOST(SMTP, 예: Gmail)로 보낸다.
 * 둘 다 없으면 보내지 않고 false 를 돌려준다 → 서버는 그대로 잘 켜진다.
 */
@Service
public class MailService {

    private static final Logger log = LoggerFactory.getLogger(MailService.class);
    private static final String BREVO_URL = "https://api.brevo.com/v3/smtp/email";

    private final ObjectProvider<JavaMailSender> senderProvider;
    private final String host;
    private final String from;
    private final String fromName;
    private final String brevoKey;
    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public MailService(ObjectProvider<JavaMailSender> senderProvider,
                       @Value("${spring.mail.host:}") String host,
                       @Value("${academy.mail.from:}") String from,
                       @Value("${spring.mail.username:}") String username,
                       @Value("${academy.mail.from-name:노크턴}") String fromName,
                       @Value("${academy.mail.brevo-api-key:}") String brevoKey) {
        this.senderProvider = senderProvider;
        this.host = host == null ? "" : host.trim();
        this.from = from != null && !from.isBlank() ? from.trim() : (username == null ? "" : username.trim());
        this.fromName = fromName == null ? "" : fromName.trim();
        this.brevoKey = brevoKey == null ? "" : brevoKey.trim();
    }

    /** 메일을 보낼 수 있게 설정돼 있나? */
    public boolean isEnabled() {
        if (useBrevo()) return true;
        return !host.isEmpty() && senderProvider.getIfAvailable() != null;
    }

    private boolean useBrevo() {
        return !brevoKey.isEmpty() && !from.isEmpty();
    }

    /**
     * 메일 한 통 보내기. 본문에는 비밀번호/링크가 들어 있으므로 로그에는 절대 본문을 남기지 않는다.
     * @return 보냈으면 true, 설정이 없거나 실패하면 false
     */
    public boolean send(String to, String subject, String text) {
        if (to == null || to.isBlank()) return false;
        if (useBrevo()) return sendWithBrevo(to, subject, text);
        JavaMailSender sender = senderProvider.getIfAvailable();
        if (host.isEmpty() || sender == null) {
            log.info("메일 설정(BREVO_API_KEY 또는 MAIL_HOST)이 없어 메일을 보내지 않았어요: 제목 '{}'", subject);
            return false;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            if (!from.isEmpty()) msg.setFrom(from);
            msg.setTo(to);
            msg.setSubject(subject);
            msg.setText(text);
            sender.send(msg);
            log.info("메일 보냄(SMTP): 제목 '{}' → {}", subject, mask(to));
            return true;
        } catch (RuntimeException e) {
            log.warn("메일 보내기 실패(SMTP): 제목 '{}' → {} ({})", subject, mask(to), e.getClass().getSimpleName());
            return false;
        }
    }

    /** Brevo 웹 API 로 보내기 (HTTPS 443 포트라 Railway 에서도 막히지 않음) */
    private boolean sendWithBrevo(String to, String subject, String text) {
        try {
            Map<String, Object> sender = fromName.isEmpty()
                    ? Map.of("email", from)
                    : Map.of("email", from, "name", fromName);
            Map<String, Object> body = Map.of(
                    "sender", sender,
                    "to", List.of(Map.of("email", to.trim())),
                    "subject", subject,
                    "textContent", text);
            HttpRequest req = HttpRequest.newBuilder(URI.create(BREVO_URL))
                    .timeout(Duration.ofSeconds(10))
                    .header("api-key", brevoKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                    .build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() / 100 == 2) {
                log.info("메일 보냄(Brevo): 제목 '{}' → {}", subject, mask(to));
                return true;
            }
            // 응답 본문에는 비밀 값이 없고, 실패 이유(보내는 사람 미인증 등)가 들어 있어 원인 찾기에 필요
            String reason = res.body() == null ? "" : res.body();
            if (reason.length() > 300) reason = reason.substring(0, 300);
            log.warn("메일 보내기 실패(Brevo {}): 제목 '{}' → {} {}", res.statusCode(), subject, mask(to), reason);
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("메일 보내기 중단(Brevo): 제목 '{}' → {}", subject, mask(to));
            return false;
        } catch (Exception e) {
            log.warn("메일 보내기 실패(Brevo): 제목 '{}' → {} ({})", subject, mask(to), e.getClass().getSimpleName());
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
