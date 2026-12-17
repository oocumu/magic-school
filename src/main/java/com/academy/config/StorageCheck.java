package com.academy.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/**
 * DB 파일이 영구 디스크(볼륨)에 있는지 확인한다.
 * 볼륨이 없으면 재배포할 때마다 DB 가 새로 만들어져서 추천 코드·회원이 사라진다.
 */
@Component
public class StorageCheck {

    private static final Logger log = LoggerFactory.getLogger(StorageCheck.class);

    private final Path dbFile;
    private final boolean persistent;

    public StorageCheck(@Value("${spring.datasource.url}") String url) {
        String path = !url.startsWith("jdbc:sqlite:") ? "/postgres" : url.replaceFirst("^jdbc:sqlite:", "").replaceFirst("\\?.*$", "");
        this.dbFile = Path.of(path).toAbsolutePath().normalize();
        this.persistent = !url.startsWith("jdbc:sqlite:") || !inDocker() || onMountedVolume(dbFile);
        if (!url.startsWith("jdbc:sqlite:")) {
            log.info("DB: Postgres");
        } else if (persistent) {
            log.info("DB 파일: {}", dbFile);
        } else {
            log.warn("DB 파일 {} 이(가) 볼륨이 아닌 컨테이너 안에 있어요. 재배포하면 데이터가 사라집니다. "
                    + "Railway 에서 Volume 을 Mount path /data 로 붙여 주세요.", dbFile);
        }
    }

    public boolean isPersistent() { return persistent; }
    public String getDbFile() { return dbFile.toString(); }

    private static boolean inDocker() {
        return Files.exists(Path.of("/.dockerenv")) || System.getenv("RAILWAY_ENVIRONMENT") != null;
    }

    /** /proc/self/mountinfo 에서 DB 폴더를 덮는 가장 긴 마운트 지점을 찾아, 루트(/)가 아니면 볼륨으로 본다 */
    private static boolean onMountedVolume(Path file) {
        try {
            List<String> lines = Files.readAllLines(Path.of("/proc/self/mountinfo"));
            String dir = file.getParent().toString();
            String best = "/";
            for (String line : lines) {
                String[] f = line.split(" ");
                if (f.length < 5) continue;
                String mount = f[4];
                if ((dir.equals(mount) || dir.startsWith(mount.endsWith("/") ? mount : mount + "/"))
                        && mount.length() > best.length()) {
                    best = mount;
                }
            }
            return !best.equals("/");
        } catch (IOException | RuntimeException e) {
            return true;   // 확인할 수 없으면 경고하지 않음
        }
    }
}
