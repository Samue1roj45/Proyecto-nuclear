package com.psicosocial.simulador.service;

import com.psicosocial.simulador.dto.*;
import com.psicosocial.simulador.model.AttemptResult;
import com.psicosocial.simulador.model.AttemptResultStatus;
import com.psicosocial.simulador.model.User;
import com.psicosocial.simulador.model.UserRole;
import com.psicosocial.simulador.repository.AttemptResultRepository;
import com.psicosocial.simulador.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class ReportsService {

    private final AttemptResultRepository attemptResultRepository;
    private final UserRepository userRepository;

    private static final DateTimeFormatter FORMATTER =
            DateTimeFormatter.ofPattern("dd/MM/yyyy, h:mm a", new Locale("es", "CO"));

    @Transactional(readOnly = true)
    public ReportsSummaryDto getReports(User requester, String search, String status, String sort) {
        boolean studentScope = requester.getRole() == UserRole.STUDENT;
        List<AttemptResult> results = filterResults(requester, studentScope, search, status);

        Comparator<AttemptResult> comparator = switch (sort == null ? "date" : sort) {
            case "score" -> Comparator.comparingDouble(AttemptResult::getTotalScore).reversed();
            case "scoreAsc" -> Comparator.comparingDouble(AttemptResult::getTotalScore);
            case "name" -> Comparator.comparing(AttemptResult::getStudentName);
            default -> Comparator.comparing(AttemptResult::getCreatedAt).reversed();
        };

        List<AttemptSummaryDto> list = results.stream()
                .sorted(comparator)
                .limit(50)
                .map(this::toSummary)
                .toList();

        double avgClinical = average(results, AttemptResult::getClinicalScore);
        double avgEthical = average(results, AttemptResult::getEthicalScore);
        double avgNormative = average(results, AttemptResult::getNormativeScore);
        long passed = results.stream().filter(r -> r.getStatus() == AttemptResultStatus.APPROVED).count();
        long total = results.size();
        long casesAttempted = results.stream().map(AttemptResult::getCaseId).distinct().count();
        double approvalRate = total > 0 ? (passed * 100.0 / total) : 0;

        return ReportsSummaryDto.builder()
                .approvalRate(round(approvalRate))
                .approvalChange(0)
                .casesAttempted(casesAttempted)
                .avgEthical(round(avgEthical))
                .avgClinical(round(avgClinical))
                .avgNormative(round(avgNormative))
                .attempts(list)
                .build();
    }

    @Transactional(readOnly = true)
    public String exportCsv(User requester, String search, String status) {
        boolean studentScope = requester.getRole() == UserRole.STUDENT;
        List<AttemptResult> results = filterResults(requester, studentScope, search, status);
        StringBuilder sb = new StringBuilder();
        sb.append("Estudiante,Correo,Caso,Intento,Fecha,Puntaje,Clinico,Etico,Normativo,Estado\n");
        for (AttemptResult result : results) {
            String email = userRepository.findById(result.getStudentId())
                    .map(User::getEmail)
                    .orElse("");
            String date = result.getCreatedAt().format(FORMATTER);
            sb.append(escape(result.getStudentName())).append(",")
                    .append(escape(email)).append(",")
                    .append(escape(result.getCaseTitle())).append(",")
                    .append(result.getAttemptNumber()).append(",")
                    .append(escape(date)).append(",")
                    .append(result.getTotalScore()).append(",")
                    .append(result.getClinicalScore()).append(",")
                    .append(result.getEthicalScore()).append(",")
                    .append(result.getNormativeScore()).append(",")
                    .append(result.getStatus().name()).append("\n");
        }
        return sb.toString();
    }

    private List<AttemptResult> filterResults(User requester, boolean studentScope, String search, String status) {
        return attemptResultRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(r -> r.getStatus() != AttemptResultStatus.IN_PROGRESS)
                .filter(r -> !studentScope || r.getStudentId().equals(requester.getId()))
                .filter(r -> status == null || status.isBlank() || status.equalsIgnoreCase("ALL")
                        || mapStatus(r.getStatus()).equalsIgnoreCase(status)
                        || r.getStatus().name().equalsIgnoreCase(status))
                .filter(r -> search == null || search.isBlank()
                        || r.getStudentName().toLowerCase().contains(search.toLowerCase())
                        || r.getCaseTitle().toLowerCase().contains(search.toLowerCase()))
                .toList();
    }

    private AttemptSummaryDto toSummary(AttemptResult result) {
        return AttemptSummaryDto.builder()
                .id(result.getId())
                .studentName(result.getStudentName())
                .studentEmail(userRepository.findById(result.getStudentId()).map(User::getEmail).orElse(""))
                .caseTitle(result.getCaseTitle())
                .attemptNumber(result.getAttemptNumber())
                .date(result.getCreatedAt().format(FORMATTER))
                .totalScore(round(result.getTotalScore()))
                .status(mapStatus(result.getStatus()))
                .clinicalScore(round(result.getClinicalScore()))
                .ethicalScore(round(result.getEthicalScore()))
                .normativeScore(round(result.getNormativeScore()))
                .build();
    }

    private String mapStatus(AttemptResultStatus status) {
        return switch (status) {
            case APPROVED -> "PASSED";
            case FAILED -> "FAILED";
            case IN_PROGRESS -> "IN_PROGRESS";
        };
    }

    private double average(List<AttemptResult> results, java.util.function.ToDoubleFunction<AttemptResult> mapper) {
        if (results.isEmpty()) return 0;
        return results.stream().mapToDouble(mapper).average().orElse(0);
    }

    private String escape(String value) {
        if (value == null) return "";
        if (value.contains(",") || value.contains("\"")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }

    private double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
