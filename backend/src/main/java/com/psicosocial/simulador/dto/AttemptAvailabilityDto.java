package com.psicosocial.simulador.dto;

public record AttemptAvailabilityDto(
        Long studentId,
        Long caseId,
        int usedAttempts,
        int remainingAttempts,
        int maxAttempts,
        boolean canPlay
) {
}
