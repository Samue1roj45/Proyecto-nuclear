package com.psicosocial.simulador.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AttemptResultRequest {

    @NotNull(message = "studentId es requerido")
    private Long studentId;

    private String studentName;

    @NotNull(message = "caseId es requerido")
    private Long caseId;

    @NotBlank(message = "caseTitle es requerido")
    private String caseTitle;

    private Integer attemptNumber;

    @Min(value = 0, message = "clinicalScore debe estar entre 0 y 100")
    @Max(value = 100, message = "clinicalScore debe estar entre 0 y 100")
    private double clinicalScore;

    @Min(value = 0, message = "ethicalScore debe estar entre 0 y 100")
    @Max(value = 100, message = "ethicalScore debe estar entre 0 y 100")
    private double ethicalScore;

    @Min(value = 0, message = "normativeScore debe estar entre 0 y 100")
    @Max(value = 100, message = "normativeScore debe estar entre 0 y 100")
    private double normativeScore;

    @Min(value = 0, message = "totalScore debe estar entre 0 y 100")
    @Max(value = 100, message = "totalScore debe estar entre 0 y 100")
    private double totalScore;

    private Integer usedAttempts;
    private Integer remainingAttempts;
}
