package com.academy.stats;

import com.academy.AcademyApplication;
import com.academy.dto.ApiResponses.AggregationResult;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

import java.time.LocalDate;

/**
 * ★ 별도로 실행하는 "통계 가공 프로그램" ★
 * 웹 서버 없이 DB(data/academy.db)만 열어서 원본 로그 → 통계 테이블을 만든다.
 *
 * Eclipse: 이 파일 우클릭 → Run As → Java Application
 *   - 인자 없음        : 로그가 처음 쌓인 날부터 오늘까지 전체 재계산
 *   - 인자 "7"          : 최근 7일만 재계산
 * (웹 서버가 켜져 있어도 실행할 수 있지만, 발표 때는 서버를 끈 상태에서 보여 주는 게 깔끔하다.)
 *
 * 역할: 웹 서버 없이 DB 만 열어 통계를 한 번 가공하고 결과를 콘솔에 찍는 별도 프로그램.
 * 누가 부르나: Eclipse 에서 Run As → Java Application (인자 "7" 이면 최근 7일만)
 * 누구를 부르나: AcademyApplication 설정(웹 끔·스케줄 끔·데모 끔) → StatsAggregator.aggregate()/aggregateAll()
 */
public class StatsBatchApplication {

    public static void main(String[] args) {
        ConfigurableApplicationContext ctx = new SpringApplicationBuilder(AcademyApplication.class)
                .web(WebApplicationType.NONE)
                .properties("academy.scheduling.enabled=false", "academy.demo.enabled=false",
                            "spring.main.banner-mode=off")
                .run(args);
        StatsAggregator aggregator = ctx.getBean(StatsAggregator.class);

        AggregationResult result;
        if (args.length > 0 && args[0].matches("\\d+")) {
            int days = Integer.parseInt(args[0]);
            result = aggregator.aggregate(LocalDate.now().minusDays(days - 1L), LocalDate.now());
        } else {
            result = aggregator.aggregateAll();
        }

        System.out.println();
        System.out.println("╔══════════════════════════════════════╗");
        System.out.println("║   🕯️ 노크턴 통계 가공 프로그램 완료 🕯️ ║");
        System.out.println("╚══════════════════════════════════════╝");
        System.out.printf("  기간               : %s ~ %s%n", result.from(), result.to());
        System.out.printf("  %-19s: %d 행%n", "daily_stat", result.dailyStats());
        System.out.printf("  %-19s: %d 행%n", "room_hourly_stat", result.hourlyStats());
        System.out.printf("  %-19s: %d 행%n", "daily_alchemy_stat", result.alchemyStats());
        System.out.printf("  새로 얻은 칭호     : %d 개%n", result.newBadges());
        System.out.printf("  걸린 시간          : %d ms%n", result.elapsedMillis());
        ctx.close();
    }
}
