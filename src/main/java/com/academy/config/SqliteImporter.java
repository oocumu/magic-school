package com.academy.config;

import com.academy.service.FileStorageService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Stream;

/**
 * 한 번만 쓰는 이사 도구: 예전 SQLite DB(와 업로드 폴더)를 Postgres 로 옮긴다.
 * MIGRATE_FROM_SQLITE=/data/academy.db 를 넣고 Postgres 로 켜면, 회원 테이블이 비어 있을 때만 실행된다.
 * 다른 초기화(관리자·공용 방 만들기)보다 먼저 돌아야 해서 가장 앞 순서.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class SqliteImporter implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SqliteImporter.class);

    private final DataSource dataSource;
    private final JdbcTemplate jdbc;
    private final String source;
    private final String uploadDir;

    public SqliteImporter(DataSource dataSource, JdbcTemplate jdbc,
                          @Value("${MIGRATE_FROM_SQLITE:}") String source,
                          @Value("${academy.upload-dir}") String uploadDir) {
        this.dataSource = dataSource;
        this.jdbc = jdbc;
        this.source = source;
        this.uploadDir = uploadDir;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (source.isBlank()) return;
        try (Connection pg = dataSource.getConnection()) {
            if (!pg.getMetaData().getURL().startsWith("jdbc:postgresql:")) return;
        }
        if (!Files.exists(Path.of(source))) {
            log.warn("이사할 SQLite 파일이 없어요: {}", source);
            return;
        }
        Integer members = jdbc.queryForObject("select count(*) from member", Integer.class);
        if (members != null && members > 0) {
            log.info("Postgres 에 이미 회원이 있어서 SQLite 이사는 건너뜀");
            return;
        }
        copyTables();
        copyUploads();
    }

    private void copyTables() throws SQLException {
        try (Connection lite = DriverManager.getConnection("jdbc:sqlite:" + source);
             Connection pg = dataSource.getConnection()) {
            pg.setAutoCommit(false);
            try (Statement st = pg.createStatement()) {
                st.execute("set session_replication_role = replica");   // 이사하는 동안 외래키 검사 끄기
            } catch (SQLException e) {
                pg.rollback();
                log.info("외래키 검사를 끌 수 없어서 순서대로 넣어요");
            }
            Set<String> liteTables = new HashSet<>();
            try (ResultSet rs = lite.createStatement().executeQuery("select name from sqlite_master where type='table'")) {
                while (rs.next()) liteTables.add(rs.getString(1).toLowerCase());
            }
            int total = 0;
            for (String table : tablesInOrder(pg)) {
                if (!liteTables.contains(table) || table.equals("stored_file")) continue;
                total += copyTable(lite, pg, table);
            }
            resetSequences(pg);
            pg.commit();
            log.info("SQLite → Postgres 이사 완료: 행 {}개", total);
        }
    }

    /** 외래키가 가리키는 테이블이 먼저 오도록 정렬 */
    private List<String> tablesInOrder(Connection pg) throws SQLException {
        Map<String, Set<String>> deps = new TreeMap<>();
        try (ResultSet rs = pg.createStatement().executeQuery(
                "select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")) {
            while (rs.next()) deps.put(rs.getString(1), new HashSet<>());
        }
        try (ResultSet rs = pg.createStatement().executeQuery(
                "select tc.table_name, ccu.table_name from information_schema.table_constraints tc "
                + "join information_schema.constraint_column_usage ccu on tc.constraint_name = ccu.constraint_name "
                + "where tc.constraint_type='FOREIGN KEY' and tc.table_schema='public'")) {
            while (rs.next()) {
                if (!rs.getString(1).equals(rs.getString(2)) && deps.containsKey(rs.getString(1))) {
                    deps.get(rs.getString(1)).add(rs.getString(2));
                }
            }
        }
        List<String> out = new ArrayList<>();
        Set<String> done = new HashSet<>();
        while (out.size() < deps.size()) {
            boolean progressed = false;
            for (var e : deps.entrySet()) {
                if (!done.contains(e.getKey()) && done.containsAll(e.getValue())) {
                    out.add(e.getKey()); done.add(e.getKey()); progressed = true;
                }
            }
            if (!progressed) {   // 서로 가리키는 경우: 남은 것을 그냥 붙인다
                deps.keySet().stream().filter(t -> !done.contains(t)).forEach(t -> { out.add(t); done.add(t); });
            }
        }
        return out;
    }

    private int copyTable(Connection lite, Connection pg, String table) throws SQLException {
        Set<String> liteCols = new HashSet<>();
        try (ResultSet rs = lite.createStatement().executeQuery("pragma table_info(\"" + table + "\")")) {
            while (rs.next()) liteCols.add(rs.getString("name").toLowerCase());
        }
        Map<String, String> types = new LinkedHashMap<>();
        try (PreparedStatement ps = pg.prepareStatement(
                "select column_name, data_type from information_schema.columns where table_schema='public' and table_name=? order by ordinal_position")) {
            ps.setString(1, table);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) if (liteCols.contains(rs.getString(1))) types.put(rs.getString(1), rs.getString(2));
            }
        }
        if (types.isEmpty()) return 0;
        String cols = String.join(", ", types.keySet().stream().map(c -> "\"" + c + "\"").toList());
        String marks = String.join(", ", Collections.nCopies(types.size(), "?"));
        int n = 0;
        try (ResultSet rs = lite.createStatement().executeQuery("select " + cols + " from \"" + table + "\"");
             PreparedStatement ins = pg.prepareStatement("insert into \"" + table + "\" (" + cols + ") values (" + marks + ")")) {
            while (rs.next()) {
                int i = 1;
                for (var col : types.entrySet()) {
                    ins.setObject(i, convert(rs.getObject(i), col.getValue()));
                    i++;
                }
                ins.addBatch();
                if (++n % 500 == 0) ins.executeBatch();
            }
            ins.executeBatch();
        }
        log.info("  {}: {}행", table, n);
        return n;
    }

    static Object convert(Object v, String pgType) {
        if (v == null) return null;
        switch (pgType) {
            case "timestamp without time zone", "timestamp with time zone" -> { return Timestamp.valueOf(toDateTime(v)); }
            case "date" -> { return java.sql.Date.valueOf(v instanceof Number ? toDateTime(v).toLocalDate() : LocalDate.parse(v.toString().substring(0, 10))); }
            case "time without time zone" -> { return Time.valueOf(v instanceof Number ? toDateTime(v).toLocalTime() : LocalTime.parse(v.toString())); }
            case "boolean" -> { return v instanceof Number num ? num.intValue() != 0 : Boolean.valueOf("1".equals(v.toString()) || "true".equalsIgnoreCase(v.toString())); }
            case "smallint", "integer" -> { return v instanceof Number num ? num.intValue() : Integer.valueOf(v.toString()); }
            case "bigint" -> { return v instanceof Number num ? num.longValue() : Long.valueOf(v.toString()); }
            case "double precision", "real", "numeric" -> { return v instanceof Number num ? num.doubleValue() : Double.valueOf(v.toString()); }
            case "bytea" -> { return v; }
            default -> { return v.toString(); }
        }
    }

    private static LocalDateTime toDateTime(Object v) {
        if (v instanceof Number num) {
            return LocalDateTime.ofInstant(Instant.ofEpochMilli(num.longValue()), ZoneId.systemDefault());
        }
        String s = v.toString().trim().replace('T', ' ');
        if (s.length() == 10) s += " 00:00:00";
        return LocalDateTime.parse(s, DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss[.SSSSSSSSS][.SSSSSS][.SSS]"));
    }

    private void resetSequences(Connection pg) throws SQLException {
        List<String[]> idCols = new ArrayList<>();
        try (ResultSet rs = pg.createStatement().executeQuery(
                "select table_name, column_name from information_schema.columns where table_schema='public' "
                + "and (is_identity='YES' or column_default like 'nextval%')")) {
            while (rs.next()) idCols.add(new String[]{rs.getString(1), rs.getString(2)});
        }
        for (String[] c : idCols) {
            try (Statement st = pg.createStatement()) {
                st.execute("select setval(pg_get_serial_sequence('\"" + c[0] + "\"', '" + c[1] + "'), "
                        + "coalesce((select max(\"" + c[1] + "\") from \"" + c[0] + "\"), 0) + 1, false)");
            }
        }
    }

    private void copyUploads() {
        Path root = Path.of(uploadDir);
        if (!Files.isDirectory(root)) return;
        FileStorageService.createTable(jdbc);
        int n = 0;
        for (String dir : List.of(FileStorageService.ROOM_DIR, FileStorageService.AVATAR_DIR)) {
            Path d = root.resolve(dir);
            if (!Files.isDirectory(d)) continue;
            try (Stream<Path> files = Files.list(d)) {
                for (Path f : files.filter(Files::isRegularFile).toList()) {
                    if (f.getFileName().toString().startsWith(".")) continue;
                    jdbc.update("delete from stored_file where dir = ? and name = ?", dir, f.getFileName().toString());
                    jdbc.update("insert into stored_file (dir, name, data) values (?, ?, ?)",
                            dir, f.getFileName().toString(), Files.readAllBytes(f));
                    n++;
                }
            } catch (IOException e) {
                log.warn("업로드 폴더 이사 실패: {}", d, e);
            }
        }
        log.info("업로드 파일 {}개를 DB 로 옮겼어요", n);
    }
}
