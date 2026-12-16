package com.academy.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

/**
 * 캐릭터 꾸미기 값. member 테이블 안에 컬럼으로 함께 저장된다(@Embeddable).
 * 모든 컬럼은 비어 있을 수 있고, 비어 있으면 기본값을 쓴다.
 *
 * 역할: member 테이블 안의 컬럼 묶음(@Embeddable).
 * 누가 부르나: Member(포함), AvatarForm, ApiResponses.LookResponse → JS wizard.js 가 그림
 * 누구를 부르나: 없음
 */
@Embeddable
public class AvatarLook {

    public static final String[] HATS = {"POINTED", "WIDE", "HOOD", "BERET", "NONE"};
    public static final String[] HAIRS = {"SHORT", "LONG", "BOB", "BUN", "SPIKY"};
    public static final String[] EYES = {"ROUND", "SMILE", "SLEEPY", "WINK"};
    public static final String[] ACCESSORIES = {"NONE", "GLASSES", "SCARF", "WAND", "OWL"};

    @Column(name = "look_hat", length = 10) private String hat;
    @Column(name = "look_hat_color", length = 7) private String hatColor;
    @Column(name = "look_robe_color", length = 7) private String robeColor;
    @Column(name = "look_hair", length = 10) private String hair;
    @Column(name = "look_hair_color", length = 7) private String hairColor;
    @Column(name = "look_skin", length = 7) private String skin;
    @Column(name = "look_eyes", length = 10) private String eyes;
    @Column(name = "look_accessory", length = 10) private String accessory;
    /** 눈 반짝이 켜기 (null = 켜짐) */
    @Column(name = "look_sparkle") private Boolean sparkle;
    /** 볼터치 켜기 (null = 켜짐) */
    @Column(name = "look_blush") private Boolean blush;

    public AvatarLook() { }

    public AvatarLook(String hat, String hatColor, String robeColor, String hair, String hairColor,
                      String skin, String eyes, String accessory) {
        this.hat = hat; this.hatColor = hatColor; this.robeColor = robeColor; this.hair = hair;
        this.hairColor = hairColor; this.skin = skin; this.eyes = eyes; this.accessory = accessory;
    }

    public AvatarLook(String hat, String hatColor, String robeColor, String hair, String hairColor,
                      String skin, String eyes, String accessory, Boolean sparkle, Boolean blush) {
        this(hat, hatColor, robeColor, hair, hairColor, skin, eyes, accessory);
        this.sparkle = sparkle; this.blush = blush;
    }

    public String getHat() { return hat == null ? "POINTED" : hat; }
    public String getHatColor() { return hatColor == null ? "#3a2a5c" : hatColor; }
    /** 지정하지 않았으면 null (화면에서는 기숙사 색으로 바뀐다) */
    public String getRobeColor() { return robeColor; }
    public String getHair() { return hair == null ? "SHORT" : hair; }
    public String getHairColor() { return hairColor == null ? "#4a3426" : hairColor; }
    public String getSkin() { return skin == null ? "#f2c9a0" : skin; }
    public String getEyes() { return eyes == null ? "ROUND" : eyes; }
    public String getAccessory() { return accessory == null ? "NONE" : accessory; }
    public boolean getSparkle() { return sparkle == null || sparkle; }
    public boolean getBlush() { return blush == null || blush; }
}
