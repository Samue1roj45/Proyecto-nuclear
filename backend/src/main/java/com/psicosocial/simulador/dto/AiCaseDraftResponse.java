package com.psicosocial.simulador.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AiCaseDraftResponse {
    private String assistantName;
    private boolean related;
    private String refusalMessage;
    private String title;
    private String description;
    private String category;
    private String level;
    private String contextQuote;
    private Integer estimatedMinutes;
    private Double complexityStars;

    @Builder.Default
    private List<String> competencies = new ArrayList<>();

    @Builder.Default
    private List<AiQuestionDraft> questions = new ArrayList<>();

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AiQuestionDraft {
        private String text;
        private String sceneImageUrl;

        @Builder.Default
        private List<AiOptionDraft> options = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AiOptionDraft {
        private String text;
        private boolean correct;
        private String category;
    }
}
