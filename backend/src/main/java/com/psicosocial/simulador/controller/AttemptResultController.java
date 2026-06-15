package com.psicosocial.simulador.controller;

import com.psicosocial.simulador.dto.AttemptAvailabilityDto;
import com.psicosocial.simulador.dto.AttemptResultRequest;
import com.psicosocial.simulador.dto.AttemptResultResponse;
import com.psicosocial.simulador.service.AttemptResultService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/results")
@RequiredArgsConstructor
@CrossOrigin(origins = "http://localhost:4200")
public class AttemptResultController {

    private final AttemptResultService service;

    @PostMapping("/start")
    public ResponseEntity<AttemptResultResponse> start(@Valid @RequestBody AttemptResultRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.start(request));
    }

    @PostMapping
    public ResponseEntity<AttemptResultResponse> save(@Valid @RequestBody AttemptResultRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.save(request));
    }

    @GetMapping
    public ResponseEntity<List<AttemptResultResponse>> all() {
        return ResponseEntity.ok(service.findAll());
    }

    @GetMapping("/student/{studentId}")
    public ResponseEntity<List<AttemptResultResponse>> byStudent(@PathVariable Long studentId) {
        return ResponseEntity.ok(service.findByStudent(studentId));
    }

    @GetMapping("/case/{caseId}")
    public ResponseEntity<List<AttemptResultResponse>> byCase(@PathVariable Long caseId) {
        return ResponseEntity.ok(service.findByCase(caseId));
    }

    @GetMapping("/attempts/{studentId}/{caseId}")
    public ResponseEntity<AttemptAvailabilityDto> attempts(
            @PathVariable Long studentId,
            @PathVariable Long caseId
    ) {
        return ResponseEntity.ok(service.availability(studentId, caseId));
    }
}
