package com.academy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * 노크턴 웹 서버 시작점.
 * Eclipse: 이 파일 우클릭 → Run As → Spring Boot App (또는 Java Application)
 */
@SpringBootApplication
public class AcademyApplication {
    public static void main(String[] args) {
        SpringApplication.run(AcademyApplication.class, args);
    }
}
