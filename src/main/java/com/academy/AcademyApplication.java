package com.academy;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * 노크턴 웹 서버 시작점.
 * Eclipse: 이 파일 우클릭 → Run As → Spring Boot App (또는 Java Application)
 *
 * 역할: 웹 서버 시작점(main). 스프링이 com.academy 아래 @Component 들을 모두 찾아 조립한다.
 * 누가 부르나: Eclipse 의 Run As → Spring Boot App / StatsBatchApplication(웹 없이 같은 설정으로 띄움)
 * 누구를 부르나: SpringApplication.run → config/*Initializer 실행, 내장 톰캣(8080) 시작
 */
@SpringBootApplication
public class AcademyApplication {
    public static void main(String[] args) {
        SpringApplication.run(AcademyApplication.class, args);
    }
}
