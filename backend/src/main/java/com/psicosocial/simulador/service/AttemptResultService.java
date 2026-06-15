package com.psicosocial.simulador.service;

import com.psicosocial.simulador.dto.AttemptAvailabilityDto;
import com.psicosocial.simulador.dto.AttemptResultRequest;
import com.psicosocial.simulador.dto.AttemptResultResponse;
import com.psicosocial.simulador.model.AttemptResult;
import com.psicosocial.simulador.model.AttemptResultStatus;
import com.psicosocial.simulador.repository.AttemptResultRepository;
import com.psicosocial.simulador.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class AttemptResultService {

    private static final int MAX_ATTEMPTS = 2;
    private static final double APPROVAL_SCORE = 70.0;

    private final AttemptResultRepository repository;
    private final UserRepository userRepository;

    @Transactional
    public AttemptResultResponse start(AttemptResultRequest request) {
        int maxAttempts = maxAttemptsFor(request.getStudentId());
        AttemptResult inProgress = findLatestInProgressAttempt(request.getStudentId(), request.getCaseId());
        if (inProgress != null) {
            return toResponse(inProgress);
        }

        assertCanStart(request.getStudentId(), request.getCaseId(), maxAttempts);

        int attemptNumber = (int) repository.countByStudentIdAndCaseIdAndArchivedFalse(
                request.getStudentId(),
                request.getCaseId()
        ) + 1;

        AttemptResult result = AttemptResult.builder()
                .studentId(request.getStudentId())
                .studentName(normalizeStudentName(request))
                .caseId(request.getCaseId())
                .caseTitle(request.getCaseTitle().trim())
                .attemptNumber(attemptNumber)
                .clinicalScore(0)
                .ethicalScore(0)
                .normativeScore(0)
                .totalScore(0)
                .status(AttemptResultStatus.IN_PROGRESS)
                .usedAttempts(attemptNumber)
                .remainingAttempts(Math.max(0, maxAttempts - attemptNumber))
                .build();

        return toResponse(repository.save(result));
    }

    @Transactional
    public AttemptResultResponse save(AttemptResultRequest request) {
        int maxAttempts = maxAttemptsFor(request.getStudentId());
        AttemptResult existingAttempt = findAttemptByNumber(request);
        if (existingAttempt != null) {
            if (shouldApplyIncomingResult(existingAttempt, request)) {
                return toResponse(repository.save(applyFinalResult(existingAttempt, request, maxAttempts)));
            }
            return toResponse(existingAttempt);
        }

        AttemptResult inProgress = findLatestInProgressAttempt(request.getStudentId(), request.getCaseId());
        if (inProgress != null) {
            return toResponse(repository.save(applyFinalResult(inProgress, request, maxAttempts)));
        }

        assertCanStart(request.getStudentId(), request.getCaseId(), maxAttempts);

        int attemptNumber = (int) repository.countByStudentIdAndCaseIdAndArchivedFalse(
                request.getStudentId(),
                request.getCaseId()
        ) + 1;
        AttemptResultStatus status = request.getTotalScore() >= APPROVAL_SCORE
                ? AttemptResultStatus.APPROVED
                : AttemptResultStatus.FAILED;
        int remainingAttempts = status == AttemptResultStatus.APPROVED
                ? 0
                : Math.max(0, maxAttempts - attemptNumber);

        AttemptResult result = AttemptResult.builder()
                .studentId(request.getStudentId())
                .studentName(normalizeStudentName(request))
                .caseId(request.getCaseId())
                .caseTitle(request.getCaseTitle().trim())
                .attemptNumber(attemptNumber)
                .clinicalScore(round(request.getClinicalScore()))
                .ethicalScore(round(request.getEthicalScore()))
                .normativeScore(round(request.getNormativeScore()))
                .totalScore(round(request.getTotalScore()))
                .status(status)
                .usedAttempts(attemptNumber)
                .remainingAttempts(remainingAttempts)
                .build();

        return toResponse(repository.save(result));
    }

    @Transactional(readOnly = true)
    public List<AttemptResultResponse> findAll() {
        return repository.findAllByOrderByCreatedAtDesc().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AttemptResultResponse> findByStudent(Long studentId) {
        return repository.findByStudentIdOrderByCreatedAtDesc(studentId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AttemptResultResponse> findByCase(Long caseId) {
        return repository.findByCaseIdOrderByCreatedAtDesc(caseId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public AttemptAvailabilityDto availability(Long studentId, Long caseId) {
        int maxAttempts = maxAttemptsFor(studentId);
        int usedAttempts = (int) repository.countByStudentIdAndCaseIdAndArchivedFalse(studentId, caseId);
        boolean alreadyApproved = repository.existsByStudentIdAndCaseIdAndStatusAndArchivedFalse(studentId, caseId, AttemptResultStatus.APPROVED);
        boolean hasInProgressAttempt = findLatestInProgressAttempt(studentId, caseId) != null;
        boolean hasTeacherExtraAttempts = maxAttempts > MAX_ATTEMPTS && usedAttempts < maxAttempts;
        int remainingAttempts = alreadyApproved && !hasTeacherExtraAttempts ? 0 : Math.max(0, maxAttempts - usedAttempts);
        return new AttemptAvailabilityDto(
                studentId,
                caseId,
                usedAttempts,
                remainingAttempts,
                maxAttempts,
                (!alreadyApproved || hasTeacherExtraAttempts) && (remainingAttempts > 0 || hasInProgressAttempt)
        );
    }

    private void assertCanStart(Long studentId, Long caseId, int maxAttempts) {
        boolean alreadyApproved = repository.existsByStudentIdAndCaseIdAndStatusAndArchivedFalse(
                studentId,
                caseId,
                AttemptResultStatus.APPROVED
        );
        long previousAttempts = repository.countByStudentIdAndCaseIdAndArchivedFalse(studentId, caseId);
        boolean hasTeacherExtraAttempts = maxAttempts > MAX_ATTEMPTS && previousAttempts < maxAttempts;
        if (alreadyApproved && !hasTeacherExtraAttempts) {
            throw new IllegalStateException("Ya aprobaste este caso. Solicita reinicio al profesor si necesitas repetirlo.");
        }

        if (previousAttempts >= maxAttempts) {
            throw new IllegalStateException("Ya usaste los intentos disponibles para este caso.");
        }
    }

    private AttemptResult findLatestInProgressAttempt(Long studentId, Long caseId) {
        return repository.findFirstByStudentIdAndCaseIdAndStatusAndArchivedFalseOrderByCreatedAtDesc(
                studentId,
                caseId,
                AttemptResultStatus.IN_PROGRESS
        ).orElse(null);
    }

    private AttemptResult findAttemptByNumber(AttemptResultRequest request) {
        if (request.getAttemptNumber() == null) {
            return null;
        }

        return repository.findFirstByStudentIdAndCaseIdAndAttemptNumberAndArchivedFalse(
                request.getStudentId(),
                request.getCaseId(),
                request.getAttemptNumber()
        ).orElse(null);
    }

    private boolean shouldApplyIncomingResult(AttemptResult existingAttempt, AttemptResultRequest request) {
        if (existingAttempt.getStatus() == AttemptResultStatus.IN_PROGRESS) {
            return true;
        }

        boolean existingLooksLikePlaceholder =
                existingAttempt.getClinicalScore() == 0
                        && existingAttempt.getEthicalScore() == 0
                        && existingAttempt.getNormativeScore() == 0
                        && existingAttempt.getTotalScore() == 0;

        boolean incomingHasRealScore =
                request.getClinicalScore() > 0
                        || request.getEthicalScore() > 0
                        || request.getNormativeScore() > 0
                        || request.getTotalScore() > 0;

        return existingLooksLikePlaceholder && incomingHasRealScore;
    }

    private AttemptResult applyFinalResult(AttemptResult result, AttemptResultRequest request, int maxAttempts) {
        AttemptResultStatus status = request.getTotalScore() >= APPROVAL_SCORE
                ? AttemptResultStatus.APPROVED
                : AttemptResultStatus.FAILED;
        int remainingAttempts = status == AttemptResultStatus.APPROVED
                ? 0
                : Math.max(0, maxAttempts - result.getAttemptNumber());

        result.setStudentName(normalizeStudentName(request));
        result.setCaseTitle(request.getCaseTitle().trim());
        result.setClinicalScore(round(request.getClinicalScore()));
        result.setEthicalScore(round(request.getEthicalScore()));
        result.setNormativeScore(round(request.getNormativeScore()));
        result.setTotalScore(round(request.getTotalScore()));
        result.setStatus(status);
        result.setUsedAttempts(result.getAttemptNumber());
        result.setRemainingAttempts(remainingAttempts);
        return result;
    }

    private int maxAttemptsFor(Long studentId) {
        return userRepository.findById(studentId)
                .map(user -> Math.max(1, user.getMaxAttempts()))
                .orElse(MAX_ATTEMPTS);
    }

    private String normalizeStudentName(AttemptResultRequest request) {
        if (request.getStudentName() != null && !request.getStudentName().isBlank()) {
            return request.getStudentName().trim();
        }
        return "Estudiante " + request.getStudentId();
    }

    private double round(double value) {
        return Math.round(value * 10.0) / 10.0;
    }

    private AttemptResultResponse toResponse(AttemptResult result) {
        return new AttemptResultResponse(
                result.getId(),
                result.getStudentId(),
                result.getStudentName(),
                result.getCaseId(),
                result.getCaseTitle(),
                result.getAttemptNumber(),
                result.getClinicalScore(),
                result.getEthicalScore(),
                result.getNormativeScore(),
                result.getTotalScore(),
                result.getStatus(),
                result.getUsedAttempts(),
                result.getRemainingAttempts(),
                result.getCreatedAt()
        );
    }
}
