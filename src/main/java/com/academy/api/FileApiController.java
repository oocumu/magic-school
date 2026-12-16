package com.academy.api;

import com.academy.dto.ApiResponses.FileResponse;
import com.academy.security.LoginMember;
import com.academy.service.RoomFileService;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * 자료실 파일 업로드/다운로드 API
 *   GET    /api/rooms/{roomId}/files   목록
 *   POST   /api/rooms/{roomId}/files   업로드 (multipart/form-data, 필드명 file) → 201
 *   GET    /api/files/{id}             다운로드 (Content-Disposition: attachment)
 *   DELETE /api/files/{id}             삭제 → 204
 *
 * 역할: 자료실 REST API: 목록/업로드(multipart)/다운로드(attachment)/삭제.
 * 누가 부르나: 브라우저의 room.js (자료실 탭, 15초마다 목록)
 * 누구를 부르나: RoomFileService → FileResponse JSON 또는 파일 내용(Resource)
 */
@RestController
@RequestMapping("/api")
public class FileApiController {

    private final RoomFileService fileService;

    public FileApiController(RoomFileService fileService) { this.fileService = fileService; }

    @GetMapping("/rooms/{roomId}/files")
    public List<FileResponse> list(@PathVariable("roomId") Long roomId) {
        return fileService.list(roomId);
    }

    @PostMapping(value = "/rooms/{roomId}/files", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<FileResponse> upload(@PathVariable("roomId") Long roomId,
                                               @RequestParam("file") MultipartFile file,
                                               @AuthenticationPrincipal LoginMember me) {
        FileResponse body = FileResponse.of(fileService.upload(me.getId(), roomId, file));
        return ResponseEntity.created(URI.create(body.downloadUrl())).body(body);
    }

    @GetMapping("/files/{id}")
    public ResponseEntity<Resource> download(@PathVariable("id") Long id) {
        RoomFileService.Download d = fileService.download(id);
        String type = d.file().getContentType() == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : d.file().getContentType();
        // 한글 파일 이름이 깨지지 않도록 UTF-8 로 인코딩해서 내려 준다
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(d.file().getOriginalName(), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .contentType(MediaType.parseMediaType(type))
                .contentLength(d.file().getSize())
                .body(d.resource());
    }

    @DeleteMapping("/files/{id}")
    public ResponseEntity<Void> delete(@PathVariable("id") Long id, @AuthenticationPrincipal LoginMember me) {
        fileService.delete(me.getId(), id);
        return ResponseEntity.noContent().build();
    }
}
