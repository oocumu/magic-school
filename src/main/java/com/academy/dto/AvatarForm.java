package com.academy.dto;

import com.academy.domain.AvatarLook;
import com.academy.domain.Member;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** 캐릭터 꾸미기 폼 (templates/me/avatar.html) */
public class AvatarForm {

    private static final String HEX = "^#[0-9a-fA-F]{6}$";

    @NotBlank @Pattern(regexp = "POINTED|WIDE|HOOD|BERET|NONE", message = "모자를 골라 주세요.")
    private String hat = "POINTED";
    @NotBlank @Pattern(regexp = HEX, message = "색은 #RRGGBB 형식이에요.")
    private String hatColor = "#3a2a5c";
    @NotBlank @Pattern(regexp = HEX, message = "색은 #RRGGBB 형식이에요.")
    private String robeColor;
    @NotBlank @Pattern(regexp = "SHORT|LONG|BOB|BUN|SPIKY", message = "머리 모양을 골라 주세요.")
    private String hair = "SHORT";
    @NotBlank @Pattern(regexp = HEX, message = "색은 #RRGGBB 형식이에요.")
    private String hairColor = "#4a3426";
    @NotBlank @Pattern(regexp = HEX, message = "색은 #RRGGBB 형식이에요.")
    private String skin = "#f2c9a0";
    @NotBlank @Pattern(regexp = "ROUND|SMILE|SLEEPY|WINK", message = "눈 모양을 골라 주세요.")
    private String eyes = "ROUND";
    @NotBlank @Pattern(regexp = "NONE|GLASSES|SCARF|WAND|OWL", message = "소품을 골라 주세요.")
    private String accessory = "NONE";

    public static AvatarForm from(Member m) {
        AvatarLook l = m.getLook();
        AvatarForm f = new AvatarForm();
        f.hat = l.getHat();
        f.hatColor = l.getHatColor();
        f.robeColor = l.getRobeColor() == null ? m.getHouse().getColor() : l.getRobeColor();
        f.hair = l.getHair();
        f.hairColor = l.getHairColor();
        f.skin = l.getSkin();
        f.eyes = l.getEyes();
        f.accessory = l.getAccessory();
        return f;
    }

    public AvatarLook toLook() {
        return new AvatarLook(hat, hatColor.toLowerCase(), robeColor.toLowerCase(), hair, hairColor.toLowerCase(),
                skin.toLowerCase(), eyes, accessory);
    }

    public String getHat() { return hat; }
    public void setHat(String hat) { this.hat = hat; }
    public String getHatColor() { return hatColor; }
    public void setHatColor(String hatColor) { this.hatColor = hatColor; }
    public String getRobeColor() { return robeColor; }
    public void setRobeColor(String robeColor) { this.robeColor = robeColor; }
    public String getHair() { return hair; }
    public void setHair(String hair) { this.hair = hair; }
    public String getHairColor() { return hairColor; }
    public void setHairColor(String hairColor) { this.hairColor = hairColor; }
    public String getSkin() { return skin; }
    public void setSkin(String skin) { this.skin = skin; }
    public String getEyes() { return eyes; }
    public void setEyes(String eyes) { this.eyes = eyes; }
    public String getAccessory() { return accessory; }
    public void setAccessory(String accessory) { this.accessory = accessory; }
}
