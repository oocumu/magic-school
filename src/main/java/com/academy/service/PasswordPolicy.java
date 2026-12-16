package com.academy.service;

import com.academy.exception.BusinessException;

import java.security.SecureRandom;

/**
 * 비밀번호 규칙 + 임시 비밀번호 만들기.
 *
 * 역할: 새 비밀번호가 가입 규칙(8~30자, 영문+숫자)을 지키는지 검사하고, 헷갈리는 글자 없는 임시 비밀번호를 만든다.
 * 누가 부르나: AccountService(비밀번호 변경·임시 비밀번호), PasswordResetService(재설정)
 * 누구를 부르나: SecureRandom
 */
public final class PasswordPolicy {

    /** SignupForm 의 @Pattern 과 같은 규칙 */
    public static final String PATTERN = "^(?=.*[A-Za-z])(?=.*\\d).+$";
    public static final int MIN = 8, MAX = 30, TEMP_LENGTH = 10;

    // 0/O, 1/l/I 처럼 헷갈리는 글자는 뺐다 (전화·메모로 전달할 때 실수 방지)
    private static final String LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String DIGITS = "23456789";
    private static final String ALL = LETTERS + DIGITS;
    private static final SecureRandom RANDOM = new SecureRandom();

    private PasswordPolicy() { }

    /** 규칙 위반이면 BusinessException(400) */
    public static void check(String raw, String confirm) {
        if (raw == null || raw.length() < MIN || raw.length() > MAX) {
            throw new BusinessException("비밀번호는 " + MIN + "~" + MAX + "자로 정해 주세요.");
        }
        if (!raw.matches(PATTERN)) throw new BusinessException("비밀번호에 영문과 숫자를 모두 넣어 주세요.");
        if (!raw.equals(confirm)) throw new BusinessException("새 비밀번호가 서로 달라요.");
    }

    /** 영문+숫자가 반드시 섞인 10글자 임시 비밀번호 */
    public static String temporary() {
        char[] out = new char[TEMP_LENGTH];
        for (int i = 0; i < out.length; i++) out[i] = ALL.charAt(RANDOM.nextInt(ALL.length()));
        // 규칙(영문+숫자)을 항상 만족하도록 무작위 두 자리를 글자/숫자로 고정
        int a = RANDOM.nextInt(out.length), b = (a + 1 + RANDOM.nextInt(out.length - 1)) % out.length;
        out[a] = LETTERS.charAt(RANDOM.nextInt(LETTERS.length()));
        out[b] = DIGITS.charAt(RANDOM.nextInt(DIGITS.length()));
        return new String(out);
    }
}
