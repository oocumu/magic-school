package com.academy.service;

import com.academy.exception.BusinessException;
import com.academy.exception.NotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Set;
import java.util.UUID;

/**
 * 실제 파일을 디스크(uploads 폴더)에 저장/읽기/삭제.
 * DB 에는 파일 "정보"만, 파일 내용은 디스크에 두는 일반적인 방식.
 *
 * 역할: 실제 파일을 uploads/rooms, uploads/avatars 폴더에 저장·읽기·삭제. 위험 확장자는 차단.
 * 누가 부르나: RoomFileService(자료실), MemberService(프로필 사진), RoomService(방 삭제 때 파일 정리)
 * 누구를 부르나: 디스크(Files.copy), 저장 이름은 UUID.확장자
 */
@Service
public class FileStorageService {

    public static final String ROOM_DIR = "rooms";
    public static final String AVATAR_DIR = "avatars";

    private static final Logger log = LoggerFactory.getLogger(FileStorageService.class);
    private static final Set<String> BLOCKED = Set.of("exe", "bat", "cmd", "sh", "ps1", "vbs", "js", "mjs", "jsp", "html", "htm", "xhtml", "svg", "php");

    private final Path root;

    public FileStorageService(@Value("${academy.upload-dir}") String uploadDir) throws IOException {
        this.root = Path.of(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(root.resolve(ROOM_DIR));
        Files.createDirectories(root.resolve(AVATAR_DIR));
        log.info("업로드 폴더: {}", root);
    }

    /** 파일을 저장하고, 서버에서 쓰는 새 이름(UUID.확장자)을 돌려준다. */
    public String store(MultipartFile file, String dir) {
        if (file == null || file.isEmpty()) throw new BusinessException("빈 파일은 올릴 수 없어요.");
        String original = StringUtils.cleanPath(file.getOriginalFilename() == null ? "file" : file.getOriginalFilename());
        String ext = StringUtils.getFilenameExtension(original);
        ext = ext == null ? "" : ext.toLowerCase();
        if (BLOCKED.contains(ext)) throw new BusinessException("보안을 위해 ." + ext + " 파일은 올릴 수 없어요.");

        String storedName = UUID.randomUUID() + (ext.isEmpty() ? "" : "." + ext);
        Path target = root.resolve(dir).resolve(storedName).normalize();
        if (!target.startsWith(root)) throw new BusinessException("잘못된 파일 경로예요.");
        try (InputStream in = file.getInputStream()) {
            Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new IllegalStateException("파일 저장 실패", e);
        }
        log.info("파일 저장: {} -> {}/{}", original, dir, storedName);
        return storedName;
    }

    public Resource load(String dir, String storedName) {
        try {
            Path file = root.resolve(dir).resolve(storedName).normalize();
            Resource resource = new UrlResource(file.toUri());
            if (!file.startsWith(root) || !resource.exists()) throw new NotFoundException("파일이 사라졌어요.");
            return resource;
        } catch (MalformedURLException e) {
            throw new NotFoundException("파일을 찾을 수 없어요.");
        }
    }

    public void delete(String dir, String storedName) {
        try {
            Files.deleteIfExists(root.resolve(dir).resolve(storedName).normalize());
        } catch (IOException e) {
            log.warn("파일 삭제 실패: {}", storedName, e);
        }
    }
}
