package com.academy.domain;

/**
 * 역할: 회원 권한: USER / ADMIN (Spring Security 에서는 ROLE_USER / ROLE_ADMIN).
 * 누가 부르나: Member, LoginMember(ROLE_USER/ROLE_ADMIN), RoomService
 * 누구를 부르나: 없음
 */
public enum Role { USER, ADMIN }
