package com.academy.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * 관리자 백업 받기: SQLite DB 스냅샷 + 업로드 폴더를 zip 하나로 내려준다.
 * 서버를 옮길 때나 손으로 백업할 때 쓴다. (/admin/** 이라 관리자만)
 */
@Controller
public class AdminBackupController {

    private static final Logger log = LoggerFactory.getLogger(AdminBackupController.class);

    private final JdbcTemplate jdbc;
    private final Path uploadRoot;

    public AdminBackupController(JdbcTemplate jdbc, @Value("${academy.upload-dir}") String uploadDir) {
        this.jdbc = jdbc;
        this.uploadRoot = Path.of(uploadDir).toAbsolutePath().normalize();
    }

    @GetMapping("/admin/backup")
    public void backup(HttpServletResponse response) throws IOException {
        String url = jdbc.execute((java.sql.Connection c) -> c.getMetaData().getURL());
        if (url == null || !url.startsWith("jdbc:sqlite:")) {
            response.sendError(400, "SQLite 로 돌아갈 때만 백업 파일을 받을 수 있어요.");
            return;
        }
        Path snap = Files.createTempFile("academy-", ".db");
        Files.delete(snap);
        jdbc.execute("VACUUM INTO '" + snap.toString().replace("'", "''") + "'");   // 서버를 멈추지 않고 일관된 복사본

        String stamp = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmm"));
        response.setContentType("application/zip");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"nocturne-backup-" + stamp + ".zip\"");
        try (ZipOutputStream zip = new ZipOutputStream(response.getOutputStream())) {
            zip.putNextEntry(new ZipEntry("data/academy.db"));
            Files.copy(snap, zip);
            zip.closeEntry();
            if (Files.isDirectory(uploadRoot)) {
                try (Stream<Path> files = Files.walk(uploadRoot)) {
                    for (Path f : files.filter(Files::isRegularFile).toList()) {
                        zip.putNextEntry(new ZipEntry("uploads/" + uploadRoot.relativize(f).toString().replace('\\', '/')));
                        Files.copy(f, zip);
                        zip.closeEntry();
                    }
                }
            }
        } finally {
            Files.deleteIfExists(snap);
        }
        log.info("관리자 백업 파일을 내려받음");
    }
}
