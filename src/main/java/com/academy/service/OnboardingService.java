package com.academy.service;

import com.academy.domain.House;
import com.academy.domain.Member;
import com.academy.domain.OnboardingStep;
import com.academy.domain.Wand;
import com.academy.dto.AvatarForm;
import com.academy.dto.OnboardingDtos.SortingResponse;
import com.academy.dto.OnboardingDtos.StateView;
import com.academy.dto.OnboardingDtos.WandRequest;
import com.academy.dto.OnboardingDtos.WandView;
import com.academy.exception.BusinessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 새 입학생 준비 과정: ① 캐릭터 만들기 → ② 말하는 모자의 기숙사 배정 → ③ 부엉이가 가져온 지팡이 고르기.
 *
 * 역할: 단계 확인/넘기기, 배정 결과 저장(점수 계산은 SortingService), 지팡이 검사·저장.
 * 누가 부르나: OnboardingPageController(/welcome/**), OnboardingApiController(/api/onboarding/**), MyPageController(/me/wand 화면 값)
 * 누구를 부르나: MemberService(get, changeLook), SortingService(sort), Member(assignHouse, chooseWand)
 */
@Service
@Transactional(readOnly = true)
public class OnboardingService {

    private static final Logger log = LoggerFactory.getLogger(OnboardingService.class);

    private final MemberService memberService;
    private final SortingService sortingService;

    public OnboardingService(MemberService memberService, SortingService sortingService) {
        this.memberService = memberService;
        this.sortingService = sortingService;
    }

    /** 지금 해야 할 단계 (다 끝났으면 null) */
    public OnboardingStep step(Long memberId) {
        return memberService.get(memberId).currentOnboardingStep();
    }

    public StateView state(Long memberId) {
        Member m = memberService.get(memberId);
        OnboardingStep s = m.currentOnboardingStep();
        Map<String, String> colors = new LinkedHashMap<>();
        for (House h : House.values()) colors.put(h.name(), h.getColor());
        return new StateView(s == null ? "DONE" : s.name(),
                m.getHouse() == null ? null : m.getHouse().name(),
                m.getPreferredHouse() == null ? null : m.getPreferredHouse().name(),
                WandView.of(m.getWand()), colors);
    }

    /** ① 캐릭터 저장 → 다음은 기숙사 배정 */
    @Transactional
    public void saveCharacter(Long memberId, AvatarForm form) {
        Member m = memberService.get(memberId);
        if (m.currentOnboardingStep() != OnboardingStep.CHARACTER) {
            throw new BusinessException(409, "캐릭터 만들기 단계가 아니에요.");
        }
        memberService.changeLook(memberId, form);
        m.moveOnboardingTo(m.getHouse() == null ? OnboardingStep.SORTING : OnboardingStep.WAND);
    }

    /** ② 모자의 배정: 답을 받아 서버에서 계산하고 저장한다 (브라우저는 결과만 연출) */
    @Transactional
    public SortingResponse sort(Long memberId, List<Integer> answers) {
        Member m = memberService.get(memberId);
        if (m.getHouse() != null) throw new BusinessException(409, "이미 기숙사를 배정받았어요. 모자의 말은 바뀌지 않아요!");
        if (m.currentOnboardingStep() == OnboardingStep.CHARACTER) {
            throw new BusinessException(409, "캐릭터를 먼저 만들어 주세요.");
        }
        SortingService.Result r = sortingService.sort(answers, m.getPreferredHouse());
        m.assignHouse(r.house());
        log.info("기숙사 배정: member={} → {} (점수 {}, 희망 {}, 점수로는 {})",
                memberId, r.house(), r.scores(), m.getPreferredHouse(), r.scoredHouse());
        House h = r.house();
        return new SortingResponse(h.name(), h.getLabel(), h.getColor(), h.getCrest(), h.getDescription(),
                r.scoredHouse().name(), r.scoredHouse().getLabel(), r.honored(), m.getPreferredHouse() != null,
                OnboardingStep.WAND.getPath());
    }

    /** ③ 지팡이 저장 (입학 준비 중이면 여기서 끝, 나중에 /me/wand 에서 다시 바꿀 수도 있음) */
    @Transactional
    public WandView saveWand(Long memberId, WandRequest req) {
        Member m = memberService.get(memberId);
        if (m.getHouse() == null) throw new BusinessException(409, "기숙사 배정을 먼저 받아 주세요.");
        if (!Wand.has(Wand.WOODS, req.wood())) throw new BusinessException("그런 나무는 지팡이 가게에 없어요.");
        if (!Wand.has(Wand.CORES, req.core())) throw new BusinessException("그런 심은 지팡이 가게에 없어요.");
        if (!Wand.has(Wand.HANDLES, req.handle())) throw new BusinessException("그런 손잡이는 지팡이 가게에 없어요.");
        Wand w = new Wand(req.wood(), req.core(), req.length(), req.color().toLowerCase(), req.handle());
        m.chooseWand(w);
        log.info("지팡이 저장: member={} {}/{}/{}in", memberId, w.getWood(), w.getCore(), w.getLength());
        return WandView.of(w);
    }
}
