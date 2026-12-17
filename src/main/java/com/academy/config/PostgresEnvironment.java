package com.academy.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.net.URI;
import java.util.HashMap;
import java.util.Map;

/**
 * DATABASE_URL(postgresql://user:pass@host:port/db) 이 있으면 SQLite 대신 Postgres 를 쓴다.
 * 없으면 아무것도 바꾸지 않는다 (Eclipse·로컬은 그대로 SQLite).
 * Postgres 일 때는 업로드 파일도 DB(stored_file 테이블)에 저장해서 디스크 볼륨이 필요 없다.
 */
public class PostgresEnvironment implements EnvironmentPostProcessor {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        String raw = env.getProperty("DATABASE_URL");
        if (raw == null || !(raw.startsWith("postgres://") || raw.startsWith("postgresql://"))) return;

        URI uri = URI.create(raw.replaceFirst("^postgres(ql)?://", "http://"));
        String[] userInfo = uri.getRawUserInfo() == null ? new String[0] : uri.getRawUserInfo().split(":", 2);
        // Neon 주소에 붙는 channel_binding 은 JDBC 드라이버 이름이 달라서 빼고, sslmode 같은 나머지는 그대로
        String query = uri.getRawQuery() == null ? "" : String.join("&", java.util.Arrays.stream(uri.getRawQuery().split("&"))
                .filter(kv -> !kv.startsWith("channel_binding=")).toList());
        String jdbcUrl = "jdbc:postgresql://" + uri.getHost() + (uri.getPort() > 0 ? ":" + uri.getPort() : "")
                + uri.getRawPath() + (query.isEmpty() ? "" : "?" + query);

        Map<String, Object> p = new HashMap<>();
        p.put("spring.datasource.url", jdbcUrl);
        p.put("spring.datasource.driver-class-name", "org.postgresql.Driver");
        if (userInfo.length > 0) p.put("spring.datasource.username", decode(userInfo[0]));
        if (userInfo.length > 1) p.put("spring.datasource.password", decode(userInfo[1]));
        p.put("spring.datasource.hikari.maximum-pool-size", "5");
        p.put("spring.jpa.database-platform", "org.hibernate.dialect.PostgreSQLDialect");
        p.put("academy.storage", "db");
        env.getPropertySources().addFirst(new MapPropertySource("postgres-from-DATABASE_URL", p));
    }

    private static String decode(String s) {
        return java.net.URLDecoder.decode(s, java.nio.charset.StandardCharsets.UTF_8);
    }
}
