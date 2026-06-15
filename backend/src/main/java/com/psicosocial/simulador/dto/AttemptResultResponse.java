package com.psicosocial.simulador.dto;

import com.psicosocial.simulador.model.AttemptResultStatus;

import java.time.LocalDateTime;

public record AttemptResultResponse(
        Long id,
        Long studentId,
        String studentName,
        Long caseId,
        String caseTitle,
        int attemptNumber,
        double clinicalScore,
        double ethicalScore,
        double normativeScore,
        double totalScore,
        AttemptResultStatus status,
        int usedAttempts,
        int remainingAttempts,
        LocalDateTime createdAt
) {
}
