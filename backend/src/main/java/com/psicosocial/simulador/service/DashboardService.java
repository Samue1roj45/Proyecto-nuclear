package com.psicosocial.simulador.service;

import com.psicosocial.simulador.dto.*;
import com.psicosocial.simulador.model.*;
import com.psicosocial.simulador.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private final CaseStudyRepository caseStudyRepository;
    private final AttemptResultRepository attemptResultRepository;
    private final ResetRequestRepository resetRequestRepository;

    public StudentDashboardDto getStudentDashboard(User user, String search) {
        List<CaseStudy> cases = search == null || search.isBlank()
                ? caseStudyRepository.findAll()
                : caseStudyRepository.findByTitleContainingIgnoreCaseOrCategoryContainingIgnoreCase(search, search);

        List<CaseCardDto> cards = cases.stream().map(c -> toCaseCard(c, user)).toList();

        return StudentDashboardDto.builder()
                .stats(buildStudentStats(user, cards))
                .cases(cards)
                .build();
    }

    private StudentStatsDto buildStudentStats(User user, List<CaseCardDto> cards) {
        long available = cards.stream()
                .filter(c -> c.getStudentStatus() == CaseStatus.AVAILABLE
                        || c.getStudentStatus() == CaseStatus.IN_PROGRESS)
                .count();
        long completed = cards.stream()
                .filter(c -> c.getStudentStatus() == CaseStatus.PASSED)
                .count();
        long inProgress = cards.stream()
                .filter(c -> c.getStudentStatus() == CaseStatus.IN_PROGRESS)
                .count();
        long blocked = cards.stream()
                .filter(c -> c.getStudentStatus() == CaseStatus.BLOCKED
                        || c.getStudentStatus() == CaseStatus.FAILED)
                .count();

        List<AttemptResult> finishedUnity = attemptResultRepository.findByStudentIdOrderByCreatedAtDesc(user.getId()).stream()
                .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .toList();

        double best = finishedUnity.stream().mapToDouble(AttemptResult::getTotalScore).max().orElse(0);
        double totalScoreSum = finishedUnity.stream().mapToDouble(AttemptResult::getTotalScore).sum();
        long finishedCount = finishedUnity.size();
        double avg = finishedCount == 0 ? 0 : totalScoreSum / finishedCount;

        return StudentStatsDto.builder()
                .availableCases(available)
                .completedCases(completed)
                .inProgressCases(inProgress)
                .blockedCases(blocked)
                .attemptsUsed(finishedCount)
                .bestScore(Math.round(best * 100.0) / 100.0)
                .averageScore(Math.round(avg * 100.0) / 100.0)
                .build();
    }

    private CaseCardDto toCaseCard(CaseStudy caseStudy, User user) {
        List<AttemptResult> unityAttempts = attemptResultRepository.findByStudentIdAndCaseIdAndArchivedFalseOrderByCreatedAtDesc(
                user.getId(),
                caseStudy.getId()
        );
        int used = unityAttempts.size();
        CaseStatus status = resolveUnityStatus(unityAttempts, user.getMaxAttempts());
        boolean resetPending = resetRequestRepository.findByUserAndCaseStudyAndApprovedFalse(user, caseStudy).isPresent();
        Set<Long> enrolledStudents = new HashSet<>();
        attemptResultRepository.findByCaseIdOrderByCreatedAtDesc(caseStudy.getId())
                .forEach(result -> enrolledStudents.add(result.getStudentId()));

        return CaseCardDto.builder()
                .id(caseStudy.getId())
                .title(caseStudy.getTitle())
                .description(caseStudy.getDescription())
                .category(caseStudy.getCategory())
                .level(caseStudy.getLevel())
                .imageUrl(caseStudy.getImageUrl())
                .competencies(caseStudy.getCompetencies())
                .studentStatus(status)
                .attemptsUsed(used)
                .maxAttempts(user.getMaxAttempts())
                .resetPending(resetPending)
                .studentsEnrolled(enrolledStudents.size())
                .build();
    }

    private static CaseStatus resolveUnityStatus(List<AttemptResult> attempts, int maxAttempts) {
        if (attempts.isEmpty()) return CaseStatus.AVAILABLE;
        boolean approved = attempts.stream().anyMatch(result -> result.getStatus() == AttemptResultStatus.APPROVED);
        if (approved) return CaseStatus.PASSED;

        AttemptResult latest = attempts.get(0);
        return switch (latest.getStatus()) {
            case APPROVED -> CaseStatus.PASSED;
            case IN_PROGRESS -> CaseStatus.IN_PROGRESS;
            case FAILED -> attempts.size() >= maxAttempts ? CaseStatus.FAILED : CaseStatus.AVAILABLE;
        };
    }
}
