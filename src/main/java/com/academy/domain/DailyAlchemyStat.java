package com.academy.domain;

import jakarta.persistence.*;
import java.time.LocalDate;

/**
 * [통계 프로그램이 만드는 테이블] 회원별 하루 "물약 경제" 요약.
 * 원본 alchemy_log(채집·조합·판매·구매) + secret_discovery(비밀 발견)를 StatsAggregator 가 가공해서 저장한다.
 *
 * 역할: DB daily_alchemy_stat 테이블의 한 줄을 나타내는 JPA 엔티티.
 * 누가 부르나: StatsAggregator(저장), StatsQueryService.economy(읽기)
 * 누구를 부르나: Member
 */
@Entity
@Table(name = "daily_alchemy_stat",
       uniqueConstraints = @UniqueConstraint(columnNames = {"member_id", "statDate"}))
public class DailyAlchemyStat {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Column(nullable = false)
    private LocalDate statDate;

    private int gathered;          // 채집한 재료 개수
    private int brewed;            // 만든 물약 병 수 (실패 포함)
    private int perfectBrews;      // '완벽' 등급 조합 횟수
    private int failedBrews;       // '실패' 등급 조합 횟수
    private int sold;              // 판매한 개수
    private int bought;            // 구매한 개수
    private int coinsEarned;       // 판매로 번 골드
    private int coinsSpent;        // 구매로 쓴 골드
    private int secretsFound;      // 이 날 찾은 성의 비밀 수

    @Column(length = 30)
    private String topIngredient;  // 이 날 가장 많이 채집한 재료 (AlchemyItem 이름)

    protected DailyAlchemyStat() { }

    public DailyAlchemyStat(Member member, LocalDate statDate) {
        this.member = member;
        this.statDate = statDate;
    }

    public void fill(int gathered, int brewed, int perfectBrews, int failedBrews, int sold, int bought,
                     int coinsEarned, int coinsSpent, int secretsFound, String topIngredient) {
        this.gathered = gathered;
        this.brewed = brewed;
        this.perfectBrews = perfectBrews;
        this.failedBrews = failedBrews;
        this.sold = sold;
        this.bought = bought;
        this.coinsEarned = coinsEarned;
        this.coinsSpent = coinsSpent;
        this.secretsFound = secretsFound;
        this.topIngredient = topIngredient;
    }

    public Long getId() { return id; }
    public Member getMember() { return member; }
    public LocalDate getStatDate() { return statDate; }
    public int getGathered() { return gathered; }
    public int getBrewed() { return brewed; }
    public int getPerfectBrews() { return perfectBrews; }
    public int getFailedBrews() { return failedBrews; }
    public int getSold() { return sold; }
    public int getBought() { return bought; }
    public int getCoinsEarned() { return coinsEarned; }
    public int getCoinsSpent() { return coinsSpent; }
    public int getSecretsFound() { return secretsFound; }
    public String getTopIngredient() { return topIngredient; }
}
