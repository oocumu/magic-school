package com.academy.api;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.info.BuildProperties;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

/**
 * 지금 돌아가는 서버의 빌드 번호. 열려 있는 화면(common.js)이 1분마다 확인해서,
 * 처음 연 뒤 번호가 바뀌면 "새로운 내용이 업데이트됐어요" 안내를 띄운다.
 */
@RestController
public class VersionApiController {

    private final String version;

    public VersionApiController(ObjectProvider<BuildProperties> build) {
        BuildProperties b = build.getIfAvailable();
        String commit = System.getenv("RENDER_GIT_COMMIT");
        if (commit != null && !commit.isBlank()) {
            this.version = commit;
        } else if (b != null && b.getTime() != null) {
            this.version = String.valueOf(b.getTime().toEpochMilli());
        } else {
            this.version = String.valueOf(Instant.now().toEpochMilli());
        }
    }

    @GetMapping("/api/version")
    public ResponseEntity<Map<String, String>> version() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("version", version));
    }
}
