package com.psicosocial.simulador.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "attempt_results",
        indexes = {
                @Index(name = "idx_attempt_results_student_case", columnList = "studentId, caseId"),
                @Index(name = "idx_attempt_results_created_at", columnList = "createdAt")
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AttemptResult {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long studentId;

    @Column(nullable = false)
    private String studentName;

    @Column(nullable = false)
    private Long caseId;

    @Column(nullable = false)
    private String caseTitle;

    @Column(nullable = false)
    private int attemptNumber;

    @Column(nullable = false)
    private double clinicalScore;

    @Column(nullable = false)
    private double ethicalScore;

    @Column(nullable = false)
    private double normativeScore;

    @Column(nullable = false)
    private double totalScore;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AttemptResultStatus status;

    @Column(nullable = false)
    private int usedAttempts;

    @Column(nullable = false)
    private int remainingAttempts;

    @Builder.Default
    @Column(nullable = false)
    private boolean archived = false;

    @Builder.Default
    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}
