package com.psicosocial.simulador.service;

import com.psicosocial.simulador.dto.MessageResponse;
import com.psicosocial.simulador.model.*;
import com.psicosocial.simulador.repository.CaseStudyRepository;
import com.psicosocial.simulador.repository.ResetRequestRepository;
import com.psicosocial.simulador.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ResetRequestService {

    private final CaseStudyRepository caseStudyRepository;
    private final ResetRequestRepository resetRequestRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Transactional
    public MessageResponse requestReset(Long caseId, User user) {
        CaseStudy caseStudy = caseStudyRepository.findById(caseId)
                .orElseThrow(() -> new RuntimeException("Caso no encontrado"));

        if (resetRequestRepository.findByUserAndCaseStudyAndApprovedFalse(user, caseStudy).isPresent()) {
            return MessageResponse.builder().message("Ya existe una solicitud pendiente").build();
        }

        resetRequestRepository.save(ResetRequest.builder().user(user).caseStudy(caseStudy).build());

        userRepository.findByRole(UserRole.ADMIN).forEach(admin ->
                notificationService.notify(admin, "Nueva solicitud de reinicio",
                        user.getFullName() + " solicitó reiniciar el caso \"" + caseStudy.getTitle() + "\".",
                        NotificationType.RESET_REQUEST, "/reset-requests"));

        return MessageResponse.builder().message("Solicitud de reinicio enviada al profesor").build();
    }
}
