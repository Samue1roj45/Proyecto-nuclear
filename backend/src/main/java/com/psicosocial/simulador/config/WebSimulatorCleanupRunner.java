package com.psicosocial.simulador.config;

import com.psicosocial.simulador.repository.AttemptRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Order(0)
@RequiredArgsConstructor
@Slf4j
public class WebSimulatorCleanupRunner implements CommandLineRunner {

    private final AttemptRepository attemptRepository;

    @Override
    @Transactional
    public void run(String... args) {
        long count = attemptRepository.count();
        if (count == 0) return;
        attemptRepository.deleteAll();
        log.info("Eliminados {} resultados del simulador web (legacy).", count);
    }
}
