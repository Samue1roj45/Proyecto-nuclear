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
    private final AttemptRepository attemptRepository;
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

        List<Attempt> all = attemptRepository.findAll();
        List<Attempt> finishedClassic = all.stream()
                .filter(a -> a.getStatus() != AttemptStatus.IN_PROGRESS)
                .toList();
        List<AttemptResult> allUnity = attemptResultRepository.findAll();
        List<AttemptResult> finishedUnity = allUnity.stream()
                .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .toList();

        long passed = finishedClassic.stream().filter(a -> a.getStatus() == AttemptStatus.PASSED).count()
                + finishedUnity.stream().filter(result -> result.getStatus() == AttemptResultStatus.APPROVED).count();
        long failed = finishedClassic.stream().filter(a -> a.getStatus() == AttemptStatus.FAILED || a.getStatus() == AttemptStatus.BLOCKED).count()
                + finishedUnity.stream().filter(result -> result.getStatus() == AttemptResultStatus.FAILED).count();
        long inProgress = all.stream().filter(a -> a.getStatus() == AttemptStatus.IN_PROGRESS).count()
                + allUnity.stream().filter(result -> result.getStatus() == AttemptResultStatus.IN_PROGRESS).count();
        long blockedStudents = all.stream()
                .filter(a -> a.getStatus() == AttemptStatus.BLOCKED && !a.isArchived())
                .map(a -> a.getUser().getId()).distinct().count();

        long finished = passed + failed;
        double approvalRate = finished > 0 ? (passed * 100.0 / finished) : 0;

        double avgC = combinedAverage(
                finishedClassic.stream().mapToDouble(Attempt::getClinicalScore).sum(),
                finishedUnity.stream().mapToDouble(AttemptResult::getClinicalScore).sum(),
                finishedClassic.size(),
                finishedUnity.size()
        );
        double avgE = combinedAverage(
                finishedClassic.stream().mapToDouble(Attempt::getEthicalScore).sum(),
                finishedUnity.stream().mapToDouble(AttemptResult::getEthicalScore).sum(),
                finishedClassic.size(),
                finishedUnity.size()
        );
        double avgN = combinedAverage(
                finishedClassic.stream().mapToDouble(Attempt::getNormativeScore).sum(),
                finishedUnity.stream().mapToDouble(AttemptResult::getNormativeScore).sum(),
                finishedClassic.size(),
                finishedUnity.size()
        );

        return AdminStatsDto.builder()
                .totalStudents(totalStudents)
                .enabledStudents(enabled)
                .disabledStudents(disabled)
                .blockedStudents(blockedStudents)
                .totalAdmins(admins)
                .casesCreated(caseStudyRepository.count())
                .totalAttempts(all.size() + allUnity.size())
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
                    List<Attempt> attempts = attemptRepository.findByUserOrderByStartedAtDesc(user).stream()
                            .filter(a -> a.getStatus() != AttemptStatus.IN_PROGRESS).toList();
                    List<AttemptResult> unityAttempts = attemptResultRepository.findByStudentIdOrderByCreatedAtDesc(user.getId()).stream()
                            .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                            .toList();
                    double best = Math.max(
                            attempts.stream().mapToDouble(Attempt::getTotalScore).max().orElse(0),
                            unityAttempts.stream().mapToDouble(AttemptResult::getTotalScore).max().orElse(0)
                    );
                    double totalScore = attempts.stream().mapToDouble(Attempt::getTotalScore).sum()
                            + unityAttempts.stream().mapToDouble(AttemptResult::getTotalScore).sum();
                    int totalAttempts = attempts.size() + unityAttempts.size();
                    double avg = totalAttempts == 0 ? 0 : totalScore / totalAttempts;
                    long passed = attempts.stream().filter(a -> a.getStatus() == AttemptStatus.PASSED).count()
                            + unityAttempts.stream().filter(result -> result.getStatus() == AttemptResultStatus.APPROVED).count();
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

        int existingClassicAttempts = (int) attemptRepository
                .findByUserAndCaseStudyAndArchivedFalseOrderByAttemptNumberDesc(request.getUser(), request.getCaseStudy())
                .stream()
                .filter(a -> a.getStatus() != AttemptStatus.IN_PROGRESS)
                .count();
        int existingUnityAttempts = (int) attemptResultRepository
                .findByStudentIdAndCaseIdAndArchivedFalseOrderByCreatedAtDesc(
                        request.getUser().getId(),
                        request.getCaseStudy().getId()
                )
                .stream()
                .filter(result -> result.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .count();
        User user = request.getUser();
        user.setMaxAttempts(Math.max(user.getMaxAttempts(), Math.max(existingClassicAttempts, existingUnityAttempts) + 2));
        userRepository.save(user);

        notificationService.notify(request.getUser(), "Reinicio aprobado",
                "El profesor aprobó tu solicitud de reinicio para el caso \"" + request.getCaseStudy().getTitle() + "\".",
                NotificationType.RESET_APPROVED, "/cases/" + request.getCaseStudy().getId());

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

    private double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    private double combinedAverage(double classicSum, double unitySum, int classicCount, int unityCount) {
        int count = classicCount + unityCount;
        if (count == 0) return 0;
        return (classicSum + unitySum) / count;
    }
}
