package com.psicosocial.simulador.repository;

import com.psicosocial.simulador.model.AttemptResult;
import com.psicosocial.simulador.model.AttemptResultStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AttemptResultRepository extends JpaRepository<AttemptResult, Long> {
    List<AttemptResult> findAllByOrderByCreatedAtDesc();
    List<AttemptResult> findByStudentIdOrderByCreatedAtDesc(Long studentId);
    List<AttemptResult> findByCaseIdOrderByCreatedAtDesc(Long caseId);
    List<AttemptResult> findByArchivedFalseOrderByCreatedAtDesc();
    List<AttemptResult> findByStudentIdAndArchivedFalseOrderByCreatedAtDesc(Long studentId);
    List<AttemptResult> findByCaseIdAndArchivedFalseOrderByCreatedAtDesc(Long caseId);
    List<AttemptResult> findByStudentIdAndCaseIdAndArchivedFalseOrderByCreatedAtDesc(Long studentId, Long caseId);
    Optional<AttemptResult> findFirstByStudentIdAndCaseIdAndStatusAndArchivedFalseOrderByCreatedAtDesc(
            Long studentId,
            Long caseId,
            AttemptResultStatus status
    );
    Optional<AttemptResult> findFirstByStudentIdAndCaseIdAndAttemptNumberAndArchivedFalse(
            Long studentId,
            Long caseId,
            int attemptNumber
    );
    Optional<AttemptResult> findFirstByStudentIdAndCaseIdAndAttemptNumberAndStatusAndArchivedFalse(
            Long studentId,
            Long caseId,
            int attemptNumber,
            AttemptResultStatus status
    );
    long countByStudentIdAndCaseIdAndArchivedFalse(Long studentId, Long caseId);
    boolean existsByStudentIdAndCaseIdAndStatusAndArchivedFalse(Long studentId, Long caseId, AttemptResultStatus status);
}
