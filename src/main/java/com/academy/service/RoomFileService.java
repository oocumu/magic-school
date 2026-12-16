package com.academy.service;

import com.academy.domain.Member;
import com.academy.domain.RoomFile;
import com.academy.domain.StudyRoom;
import com.academy.dto.ApiResponses.FileResponse;
import com.academy.exception.ForbiddenException;
import com.academy.exception.NotFoundException;
import com.academy.repository.RoomFileRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * 자습실 자료실: 파일 업로드/목록/다운로드/삭제
 *
 * 역할: 자습실 자료실: 업로드(정보는 DB, 내용은 디스크)/목록/다운로드(횟수+1)/삭제.
 * 누가 부르나: FileApiController
 * 누구를 부르나: RoomFileRepository, RoomService.getAccessible, MemberService, FileStorageService
 */
@Service
@Transactional(readOnly = true)
public class RoomFileService {

    private static final Logger log = LoggerFactory.getLogger(RoomFileService.class);

    private final RoomFileRepository fileRepository;
    private final RoomService roomService;
    private final MemberService memberService;
    private final FileStorageService storage;

    public RoomFileService(RoomFileRepository fileRepository, RoomService roomService,
                           MemberService memberService, FileStorageService storage) {
        this.fileRepository = fileRepository;
        this.roomService = roomService;
        this.memberService = memberService;
        this.storage = storage;
    }

    public List<FileResponse> list(Long roomId) {
        roomService.get(roomId);
        return fileRepository.findByRoomId(roomId).stream().map(FileResponse::of).toList();
    }

    @Transactional
    public RoomFile upload(Long memberId, Long roomId, MultipartFile file) {
        StudyRoom room = roomService.getAccessible(memberId, roomId);
        Member uploader = memberService.get(memberId);
        String stored = storage.store(file, FileStorageService.ROOM_DIR);
        String original = StringUtils.cleanPath(file.getOriginalFilename() == null ? "file" : file.getOriginalFilename());
        RoomFile saved = fileRepository.save(new RoomFile(room, uploader, original, stored, file.getContentType(), file.getSize()));
        log.info("자료 업로드: 방#{} {} ({} bytes)", roomId, original, file.getSize());
        return saved;
    }

    /** 다운로드: 파일 정보 + 실제 내용(Resource). 다운로드 수도 1 올린다. */
    @Transactional
    public Download download(Long fileId) {
        RoomFile f = get(fileId);
        f.increaseDownload();
        return new Download(f, storage.load(FileStorageService.ROOM_DIR, f.getStoredName()));
    }

    @Transactional
    public void delete(Long memberId, Long fileId) {
        RoomFile f = get(fileId);
        if (!f.getUploader().getId().equals(memberId) && !f.getRoom().isOwnedBy(memberId)) {
            throw new ForbiddenException("올린 사람이나 방장만 지울 수 있어요.");
        }
        storage.delete(FileStorageService.ROOM_DIR, f.getStoredName());
        fileRepository.delete(f);
    }

    private RoomFile get(Long id) {
        return fileRepository.findById(id).orElseThrow(() -> new NotFoundException("파일을 찾을 수 없어요."));
    }

    public record Download(RoomFile file, Resource resource) { }
}
