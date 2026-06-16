package com.psicosocial.simulador.service;

import com.psicosocial.simulador.dto.*;
import com.psicosocial.simulador.model.*;
import com.psicosocial.simulador.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final UserRepository userRepository;
    private final CaseStudyRepository caseStudyRepository;
    private final AttemptResultRepository attemptResultRepository;
    private final ResetRequestRepository resetRequestRepository;
    private final NotificationService notificationService;

    private static final DateTimeFormatter FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM/yyyy, h:mm a", new Locale("es", "CO"));

    @Transactional(readOnly = true)
    public AdminStatsDto getAdminStats() {
        long totalStudents = userRepository.countByRole(UserRole.STUDENT);
        long admins = userRepository.countByRole(UserRole.ADMIN);
        long enabled = userRepository.countByRoleAndEnabledTrue(UserRole.STUDENT);
        long disabled = userRepository.countByRoleAndEnabledFalse(UserRole.STUDENT);

        List<AttemptResult> allUnity = attemptResultRepository.findAll();
        List<AttemptResult> finishedUnity = allUnity.stream()
                .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .toList();

        long passed = finishedUnity.stream().filter(result -> result.getStatus() == AttemptResultStatus.APPROVED).count();
        long failed = finishedUnity.stream().filter(result -> result.getStatus() == AttemptResultStatus.FAILED).count();
        long inProgress = allUnity.stream().filter(result -> result.getStatus() == AttemptResultStatus.IN_PROGRESS).count();
        long blockedStudents = userRepository.findByRole(UserRole.STUDENT).stream()
                .filter(this::isBlockedByUnityAttempts)
                .count();

        long finished = passed + failed;
        double approvalRate = finished > 0 ? (passed * 100.0 / finished) : 0;

        double avgC = average(finishedUnity, AttemptResult::getClinicalScore);
        double avgE = average(finishedUnity, AttemptResult::getEthicalScore);
        double avgN = average(finishedUnity, AttemptResult::getNormativeScore);

        return AdminStatsDto.builder()
                .totalStudents(totalStudents)
                .enabledStudents(enabled)
                .disabledStudents(disabled)
                .blockedStudents(blockedStudents)
                .totalAdmins(admins)
                .casesCreated(caseStudyRepository.count())
                .totalAttempts(allUnity.size())
                .passedAttempts(passed)
                .failedAttempts(failed)
                .inProgressAttempts(inProgress)
                .approvalRate(round(approvalRate))
                .avgClinical(round(avgC))
                .avgEthical(round(avgE))
                .avgNormative(round(avgN))
                .pendingResetRequests(resetRequestRepository.findByApprovedFalse().size())
                .leaderboard(buildLeaderboard())
                .build();
    }

    @Transactional(readOnly = true)
    public List<LeaderboardEntryDto> buildLeaderboard() {
        return userRepository.findByRole(UserRole.STUDENT).stream()
                .map(user -> {
                    List<AttemptResult> unityAttempts = attemptResultRepository.findByStudentIdOrderByCreatedAtDesc(user.getId()).stream()
                            .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                            .toList();
                    double best = unityAttempts.stream().mapToDouble(AttemptResult::getTotalScore).max().orElse(0);
                    double totalScore = unityAttempts.stream().mapToDouble(AttemptResult::getTotalScore).sum();
                    int totalAttempts = unityAttempts.size();
                    double avg = totalAttempts == 0 ? 0 : totalScore / totalAttempts;
                    long passed = unityAttempts.stream().filter(result -> result.getStatus() == AttemptResultStatus.APPROVED).count();
                    return LeaderboardEntryDto.builder()
                            .userId(user.getId())
                            .fullName(user.getFullName())
                            .avatarUrl(user.getAvatarUrl())
                            .bestScore(round(best))
                            .averageScore(round(avg))
                            .attempts(totalAttempts)
                            .passed(passed)
                            .build();
                })
                .sorted(Comparator.comparingDouble(LeaderboardEntryDto::getBestScore).reversed())
                .limit(10)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ResetRequestSummaryDto> listResetRequests(boolean pendingOnly) {
        List<ResetRequest> requests = pendingOnly
                ? resetRequestRepository.findByApprovedFalse()
                : resetRequestRepository.findAll();
        return requests.stream()
                .sorted(Comparator.comparing(ResetRequest::getRequestedAt).reversed())
                .map(this::toDto).toList();
    }

    @Transactional
    public MessageResponse approveReset(Long requestId) {
        ResetRequest request = resetRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Solicitud no encontrada"));
        request.setApproved(true);
        resetRequestRepository.save(request);

        int existingUnityAttempts = (int) attemptResultRepository
                .findByStudentIdAndCaseIdAndArchivedFalseOrderByCreatedAtDesc(
                        request.getUser().getId(),
                        request.getCaseStudy().getId()
                )
                .stream()
                .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .count();
        User user = request.getUser();
        user.setMaxAttempts(Math.max(user.getMaxAttempts(), existingUnityAttempts + 2));
        userRepository.save(user);

        notificationService.notify(request.getUser(), "Reinicio aprobado",
                "El profesor aprobó tu solicitud de reinicio para el caso \"" + request.getCaseStudy().getTitle() + "\".",
                NotificationType.RESET_APPROVED, "/student/game");

        return MessageResponse.builder().message("Solicitud aprobada. Se habilitaron dos intentos adicionales sin borrar reportes.").build();
    }

    @Transactional
    public MessageResponse rejectReset(Long requestId) {
        ResetRequest request = resetRequestRepository.findById(requestId)
                .orElseThrow(() -> new RuntimeException("Solicitud no encontrada"));
        notificationService.notify(request.getUser(), "Reinicio rechazado",
                "El profesor rechazó tu solicitud de reinicio para el caso \"" + request.getCaseStudy().getTitle() + "\".",
                NotificationType.WARNING, null);
        resetRequestRepository.delete(request);
        return MessageResponse.builder().message("Solicitud rechazada").build();
    }

    private ResetRequestSummaryDto toDto(ResetRequest r) {
        return ResetRequestSummaryDto.builder()
                .id(r.getId())
                .userId(r.getUser().getId())
                .studentName(r.getUser().getFullName())
                .studentEmail(r.getUser().getEmail())
                .studentAvatar(r.getUser().getAvatarUrl())
                .caseId(r.getCaseStudy().getId())
                .caseTitle(r.getCaseStudy().getTitle())
                .approved(r.isApproved())
                .requestedAt(r.getRequestedAt().format(FORMATTER))
                .timeAgo(NotificationService.timeAgo(r.getRequestedAt()))
                .build();
    }

    private boolean isBlockedByUnityAttempts(User user) {
        return attemptResultRepository.findByStudentIdAndArchivedFalseOrderByCreatedAtDesc(user.getId()).stream()
                .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .collect(java.util.stream.Collectors.groupingBy(AttemptResult::getCaseId))
                .values().stream()
                .anyMatch(results -> {
                    boolean approved = results.stream().anyMatch(r -> r.getStatus() == AttemptResultStatus.APPROVED);
                    return !approved && results.size() >= user.getMaxAttempts();
                });
    }

    private double average(List<AttemptResult> results, java.util.function.ToDoubleFunction<AttemptResult> mapper) {
        if (results.isEmpty()) return 0;
        return results.stream().mapToDouble(mapper).average().orElse(0);
    }

    private double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
