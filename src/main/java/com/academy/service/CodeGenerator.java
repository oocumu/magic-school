package com.academy.service;

import java.security.SecureRandom;

/**
 * 초대장/공유 링크에 쓰는 짧은 무작위 코드 (헷갈리는 글자 0,O,1,l 제외)
 *
 * 역할: 초대장·하루 표 공유·추천 코드에 쓰는 짧은 무작위 코드 생성기(헷갈리는 글자 제외).
 * 누가 부르나: InviteService, TimetableService, SignupCodeService
 * 누구를 부르나: SecureRandom
 */
final class CodeGenerator {
    private static final String CHARS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private CodeGenerator() { }

    static String next(int length) {
        StringBuilder sb = new StringBuilder(length);
        for (int i = 0; i < length; i++) sb.append(CHARS.charAt(RANDOM.nextInt(CHARS.length())));
        return sb.toString();
    }
}
