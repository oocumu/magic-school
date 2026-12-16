package com.academy.config;

import org.springframework.context.MessageSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.validation.beanvalidation.LocalValidatorFactoryBean;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.i18n.LocaleChangeInterceptor;
import org.springframework.web.servlet.i18n.SessionLocaleResolver;

import java.util.Locale;

/**
 * 다국어(?lang=en / ?lang=ko) + 검증 메시지를 messages.properties 에서 읽도록 설정
 *
 * 역할: 다국어 설정: ?lang=en|ko 로 언어 변경, 기본 한국어, 검증 메시지도 messages*.properties 에서 읽는다.
 * 누가 부르나: 스프링 MVC 가 모든 요청마다 LocaleChangeInterceptor 를 거치게 함
 * 누구를 부르나: messages.properties / messages_ko.properties / messages_en.properties (MessageSource),
 *             OnboardingInterceptor(입학 준비가 덜 끝난 새 입학생을 지금 단계 화면으로 돌려보냄)
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final OnboardingInterceptor onboardingInterceptor;

    public WebConfig(@org.springframework.context.annotation.Lazy OnboardingInterceptor onboardingInterceptor) {
        this.onboardingInterceptor = onboardingInterceptor;
    }

    @Bean
    public LocaleResolver localeResolver() {
        SessionLocaleResolver resolver = new SessionLocaleResolver();
        resolver.setDefaultLocale(Locale.KOREAN);
        return resolver;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        LocaleChangeInterceptor interceptor = new LocaleChangeInterceptor();
        interceptor.setParamName("lang");
        registry.addInterceptor(interceptor);
        // 입학 문지기: 정적 파일·로그인·입학 준비 화면/API 는 그냥 통과
        registry.addInterceptor(onboardingInterceptor)
                .excludePathPatterns(OnboardingInterceptor.EXCLUDED);
    }

    /** @NotBlank(message = "{valid.xxx}") 의 {키}를 messages.properties 에서 찾게 한다 */
    @Bean
    public LocalValidatorFactoryBean validator(MessageSource messageSource) {
        LocalValidatorFactoryBean bean = new LocalValidatorFactoryBean();
        bean.setValidationMessageSource(messageSource);
        return bean;
    }
}
