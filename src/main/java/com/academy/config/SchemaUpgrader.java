package com.academy.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * 옛 DB 고치기: member.house 가 NOT NULL 로 만들어진 DB 에서 그 제약만 풀어 준다.
 * (ddl-auto: update 는 새 컬럼은 추가해 주지만, 이미 있는 컬럼의 NOT NULL 은 바꾸지 않기 때문)
 *
 *       SQLite 공식 방법(새 테이블 만들기 → 복사 → 옛 테이블 지우기 → 이름 바꾸기)으로 다시 만든다. 데이터는 그대로.
 */
@Component
@Order(0)
public class SchemaUpgrader implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SchemaUpgrader.class);

    private final JdbcTemplate jdbc;

    public SchemaUpgrader(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!isSqlite()) return;    // Postgres 에는 옛 DB 가 없다
        try {
            relaxMemberHouse();
        } catch (Exception e) {
            log.warn("member.house NOT NULL 풀기를 건너뜀: {}", e.getMessage());
        }
    }

    private boolean isSqlite() {
        try {
            return Boolean.TRUE.equals(jdbc.execute((java.sql.Connection c) ->
                    c.getMetaData().getURL().startsWith("jdbc:sqlite:")));
        } catch (RuntimeException e) {
            return false;
        }
    }

    void relaxMemberHouse() {
        List<Map<String, Object>> cols = jdbc.queryForList("PRAGMA table_info(member)");
        boolean houseNotNull = cols.stream().anyMatch(c -> "house".equals(c.get("name"))
                && Integer.valueOf(1).equals(((Number) c.get("notnull")).intValue()));
        if (!houseNotNull) return;
        String sql = jdbc.queryForObject("select sql from sqlite_master where type='table' and name='member'", String.class);
        String relaxed = sql.replaceFirst("(?i)(house\\s+varchar\\(\\d+\\))\\s+not\\s+null", "$1");
        if (relaxed.equals(sql)) return;
        String createNew = relaxed.replaceFirst("(?i)create\\s+table\\s+\"?member\"?", "CREATE TABLE member__new");
        jdbc.execute("PRAGMA foreign_keys=OFF");
        jdbc.execute(createNew);
        jdbc.execute("INSERT INTO member__new SELECT * FROM member");
        jdbc.execute("DROP TABLE member");
        jdbc.execute("ALTER TABLE member__new RENAME TO member");
        log.info("member.house 의 NOT NULL 을 풀었어요 (기숙사 배정 전 입학생 허용).");
    }
}
