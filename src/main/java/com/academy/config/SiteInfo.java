package com.academy.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 사이트 이름/한 줄 소개. application.properties 의 academy.name 만 바꾸면 모든 화면에 반영된다.
 * 템플릿에서는 ${@siteInfo.name} 으로 꺼내 쓴다.
 *
 * 역할: 사이트 이름·영문 이름·한 줄 소개를 application.yml(academy.*)에서 읽어 둔다.
 * 누가 부르나: 템플릿에서 ${@siteInfo.name} 처럼 직접 꺼내 씀 (index.html, layout.html 등)
 * 누구를 부르나: application.yml 의 academy.name / english-name / tagline
 */
@Component("siteInfo")
public class SiteInfo {

    private final String name;
    private final String englishName;
    private final String tagline;

    public SiteInfo(@Value("${academy.name}") String name,
                    @Value("${academy.english-name}") String englishName,
                    @Value("${academy.tagline}") String tagline) {
        this.name = name;
        this.englishName = englishName;
        this.tagline = tagline;
    }

    public String getName() { return name; }
    public String getEnglishName() { return englishName; }
    public String getTagline() { return tagline; }
}
