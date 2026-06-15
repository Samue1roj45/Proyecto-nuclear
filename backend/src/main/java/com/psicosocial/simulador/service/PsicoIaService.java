package com.psicosocial.simulador.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.psicosocial.simulador.dto.AiCaseDraftResponse;
import com.psicosocial.simulador.dto.AiCaseGenerateRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class PsicoIaService {

    private final ObjectMapper objectMapper;

    @Value("${app.openai.api-key:}")
    private String apiKey;

    @Value("${app.openai.model:gpt-4o-mini}")
    private String model;

    private final RestClient restClient = RestClient.builder()
            .baseUrl("https://api.openai.com/v1")
            .build();

    public AiCaseDraftResponse generateCase(AiCaseGenerateRequest request) {
        String prompt = request != null && request.getPrompt() != null ? request.getPrompt().trim() : "";
        if (prompt.length() < 20) {
            return unrelated("Describe con mas detalle el caso que quieres crear: poblacion, contexto, dilema psicosocial y competencias a evaluar.");
        }
        if (!looksRelatedToPsychology(prompt)) {
            return unrelated("Psico IA solo genera casos academicos de psicologia o intervencion psicosocial para profesores.");
        }
        if (apiKey == null || apiKey.isBlank()) {
            return localDraft(prompt, "Psico IA (modo local: falta OPENAI_API_KEY)");
        }

        try {
            Map<String, Object> body = Map.of(
                    "model", model,
                    "temperature", 0.35,
                    "response_format", Map.of("type", "json_object"),
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt()),
                            Map.of("role", "user", "content", prompt)
                    )
            );

            String response = restClient.post()
                    .uri("/chat/completions")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(response);
            String content = root.path("choices").path(0).path("message").path("content").asText();
            JsonNode draft = objectMapper.readTree(extractJson(content));
            return toDraft(draft);
        } catch (RestClientResponseException ex) {
            String body = ex.getResponseBodyAsString();
            if (ex.getStatusCode().value() == 429 || body.contains("insufficient_quota")) {
                return localDraft(prompt, "Psico IA (modo local: sin cuota OpenAI)");
            }
            throw new RuntimeException("Psico IA no pudo generar el caso. Revisa la conexion o intenta con un prompt mas concreto.");
        } catch (Exception ex) {
            return localDraft(prompt, "Psico IA (modo local)");
        }
    }

    private boolean looksRelatedToPsychology(String prompt) {
        String clean = prompt.toLowerCase();
        List<String> strongSignals = List.of(
                "psic", "psicosocial", "mental", "emocional", "crisis", "violencia", "genero",
                "duelo", "riesgo", "feminicidio", "acoso", "bullying", "ansiedad", "depresion", "trauma",
                "comisaria", "hospital", "derechos", "victima", "intervencion", "consumo", "sustancias",
                "pareja", "infancia", "adolescente", "adulto mayor", "salud mental"
        );
        List<String> contextSignals = List.of("familia", "colegio", "comunidad", "salud", "convivencia", "conflicto");
        List<String> offTopicSignals = List.of(
                "receta", "cocina", "pasta", "futbol", "deporte", "marketing", "ventas", "turismo",
                "programacion", "software", "backend", "frontend", "unity", "videojuego", "matematicas"
        );

        boolean strong = strongSignals.stream().anyMatch(clean::contains);
        boolean context = contextSignals.stream().anyMatch(clean::contains);
        boolean offTopic = offTopicSignals.stream().anyMatch(clean::contains);

        return strong || (context && !offTopic);
    }

    private AiCaseDraftResponse localDraft(String prompt, String assistantName) {
        String topic = prompt.length() > 86 ? prompt.substring(0, 86).trim() + "..." : prompt;

        List<AiCaseDraftResponse.AiQuestionDraft> questions = List.of(
                buildQuestion(
                        "Cual debe ser la primera accion profesional ante el contexto descrito?",
                        "Realizar contencion inicial, valorar riesgo y priorizar la seguridad de las personas involucradas.",
                        "Solicitar una explicacion extensa antes de contener la crisis.",
                        "Cerrar el caso porque no hay informacion suficiente.",
                        "Delegar la situacion sin registrar ni orientar rutas de atencion.",
                        "CLINICAL"
                ),
                buildQuestion(
                        "Que criterio etico debe guiar la intervencion del estudiante?",
                        "Actuar sin juicios, proteger la dignidad, evitar revictimizacion y respetar el consentimiento informado.",
                        "Presionar a la persona para que tome una decision inmediata.",
                        "Compartir informacion sensible con terceros sin autorizacion.",
                        "Prometer resultados que no dependen del profesional.",
                        "ETHICAL"
                ),
                buildQuestion(
                        "Que componente normativo o institucional debe considerarse?",
                        "Activar rutas institucionales pertinentes y documentar la actuacion segun enfoque de derechos.",
                        "Resolver el caso solo desde opiniones personales.",
                        "Omitir el registro para evitar tramites.",
                        "Usar mediacion aunque exista riesgo o violencia grave.",
                        "NORMATIVE"
                ),
                buildQuestion(
                        "Que seguimiento resulta mas adecuado despues de la atencion inicial?",
                        "Construir un plan interdisciplinario con seguimiento, remisiones y recomendaciones psicosociales.",
                        "Finalizar la intervencion apenas disminuya la emocion visible.",
                        "Centrarse solo en la conducta individual sin analizar contexto.",
                        "Evitar contacto con redes de apoyo e instituciones.",
                        "CLINICAL"
                )
        );

        return AiCaseDraftResponse.builder()
                .assistantName(assistantName)
                .related(true)
                .refusalMessage("")
                .title("Caso Psico IA: " + topic)
                .description("Caso academico generado a partir del requerimiento del profesor. La simulacion propone analizar el contexto, reconocer factores de riesgo, tomar decisiones eticas y aplicar rutas de atencion pertinentes desde una perspectiva psicosocial.")
                .category(inferCategory(prompt))
                .level("Nivel Intermedio")
                .contextQuote("El estudiante recibe una situacion compleja y debe decidir como intervenir sin revictimizar ni omitir rutas de proteccion.")
                .estimatedMinutes(45)
                .complexityStars(3.5)
                .competencies(List.of(
                        "Lectura de contexto",
                        "Toma de decisiones bajo presion",
                        "Intervencion etica",
                        "Valoracion de riesgo",
                        "Activacion de rutas institucionales"
                ))
                .questions(questions)
                .build();
    }

    private String inferCategory(String prompt) {
        String clean = prompt.toLowerCase();
        if (clean.contains("violencia") || clean.contains("genero") || clean.contains("feminicidio")) {
            return "Violencia basada en genero";
        }
        if (clean.contains("acoso") || clean.contains("bullying")) {
            return "Acoso y convivencia";
        }
        if (clean.contains("familia")) {
            return "Familia y redes de apoyo";
        }
        if (clean.contains("duelo") || clean.contains("crisis")) {
            return "Crisis y duelo";
        }
        return "Psicologia social";
    }

    private AiCaseDraftResponse.AiQuestionDraft buildQuestion(
            String text,
            String correct,
            String optionB,
            String optionC,
            String optionD,
            String correctCategory
    ) {
        return AiCaseDraftResponse.AiQuestionDraft.builder()
                .text(text)
                .sceneImageUrl("")
                .options(List.of(
                        AiCaseDraftResponse.AiOptionDraft.builder().text(correct).correct(true).category(correctCategory).build(),
                        AiCaseDraftResponse.AiOptionDraft.builder().text(optionB).correct(false).category("ETHICAL").build(),
                        AiCaseDraftResponse.AiOptionDraft.builder().text(optionC).correct(false).category("NORMATIVE").build(),
                        AiCaseDraftResponse.AiOptionDraft.builder().text(optionD).correct(false).category("CLINICAL").build()
                ))
                .build();
    }

    private String systemPrompt() {
        return """
                Eres Psico IA, un asistente para profesores que crea CASOS ACADEMICOS de psicologia social, clinica comunitaria,
                intervencion psicosocial, salud mental, violencia basada en genero, familia, duelo, crisis, riesgo, derechos,
                infancia, comisaria de familia, hospital, colegio, comunidad o rutas institucionales.

                No creas videojuegos, escenas Unity, codigo, frontend, backend, marketing, deportes, matematicas, cocina,
                turismo ni temas ajenos a casos de psicologia. Si el tema no corresponde a psicologia o intervencion psicosocial,
                responde con related=false y refusalMessage breve.

                Devuelve SOLO JSON valido con esta forma exacta:
                {
                  "related": true,
                  "refusalMessage": "",
                  "title": "Caso...",
                  "description": "Resumen academico de 90 a 140 palabras.",
                  "category": "Categoria psicologica o psicosocial",
                  "level": "Nivel Basico | Nivel Intermedio | Nivel Avanzado",
                  "contextQuote": "Frase narrativa breve del contexto",
                  "estimatedMinutes": 45,
                  "complexityStars": 3.5,
                  "competencies": ["competencia 1", "competencia 2"],
                  "questions": [
                    {
                      "text": "Pregunta de decision situada.",
                      "sceneImageUrl": "",
                      "options": [
                        {"text": "Opcion A", "correct": false, "category": "CLINICAL"},
                        {"text": "Opcion B", "correct": true, "category": "ETHICAL"},
                        {"text": "Opcion C", "correct": false, "category": "NORMATIVE"},
                        {"text": "Opcion D", "correct": false, "category": "CLINICAL"}
                      ]
                    }
                  ]
                }

                Reglas:
                - Genera entre 3 y 6 preguntas.
                - Cada pregunta debe tener 4 opciones.
                - Exactamente una opcion correcta por pregunta.
                - category solo puede ser CLINICAL, ETHICAL o NORMATIVE.
                - Usa lenguaje profesional, serio y universitario.
                - Incluye competencias evaluables.
                - No incluyas markdown.
                """;
    }

    private AiCaseDraftResponse toDraft(JsonNode node) {
        boolean related = node.path("related").asBoolean(false);
        if (!related) {
            return unrelated(textOrDefault(node.path("refusalMessage"), "Psico IA solo genera casos de psicologia o intervencion psicosocial."));
        }

        List<String> competencies = new ArrayList<>();
        node.path("competencies").forEach(item -> {
            String value = item.asText("").trim();
            if (!value.isBlank()) competencies.add(value);
        });

        List<AiCaseDraftResponse.AiQuestionDraft> questions = new ArrayList<>();
        node.path("questions").forEach(questionNode -> {
            List<AiCaseDraftResponse.AiOptionDraft> options = new ArrayList<>();
            questionNode.path("options").forEach(optionNode -> options.add(AiCaseDraftResponse.AiOptionDraft.builder()
                    .text(textOrDefault(optionNode.path("text"), "Opcion de respuesta"))
                    .correct(optionNode.path("correct").asBoolean(false))
                    .category(normalizeCategory(optionNode.path("category").asText("CLINICAL")))
                    .build()));

            questions.add(AiCaseDraftResponse.AiQuestionDraft.builder()
                    .text(textOrDefault(questionNode.path("text"), "Pregunta de decision"))
                    .sceneImageUrl(questionNode.path("sceneImageUrl").asText(""))
                    .options(normalizeOptions(options))
                    .build());
        });

        return AiCaseDraftResponse.builder()
                .assistantName("Psico IA")
                .related(true)
                .refusalMessage("")
                .title(textOrDefault(node.path("title"), "Caso generado por Psico IA"))
                .description(textOrDefault(node.path("description"), "Caso academico generado para intervencion psicosocial."))
                .category(textOrDefault(node.path("category"), "Psicologia social"))
                .level(normalizeLevel(node.path("level").asText("Nivel Intermedio")))
                .contextQuote(textOrDefault(node.path("contextQuote"), "El estudiante debe analizar el contexto antes de decidir."))
                .estimatedMinutes(clamp(node.path("estimatedMinutes").asInt(45), 15, 120))
                .complexityStars(clampDouble(node.path("complexityStars").asDouble(3.0), 1.0, 5.0))
                .competencies(competencies.isEmpty() ? List.of("Lectura de contexto", "Toma de decisiones eticas", "Analisis psicosocial") : competencies)
                .questions(questions.isEmpty() ? fallbackQuestions() : questions)
                .build();
    }

    private List<AiCaseDraftResponse.AiOptionDraft> normalizeOptions(List<AiCaseDraftResponse.AiOptionDraft> options) {
        List<AiCaseDraftResponse.AiOptionDraft> normalized = new ArrayList<>(options);
        while (normalized.size() < 4) {
            normalized.add(AiCaseDraftResponse.AiOptionDraft.builder()
                    .text("Opcion complementaria para analizar el caso")
                    .correct(false)
                    .category("CLINICAL")
                    .build());
        }
        if (normalized.stream().noneMatch(AiCaseDraftResponse.AiOptionDraft::isCorrect)) {
            normalized.get(0).setCorrect(true);
        }
        boolean correctSeen = false;
        for (AiCaseDraftResponse.AiOptionDraft option : normalized) {
            option.setCategory(normalizeCategory(option.getCategory()));
            if (option.isCorrect()) {
                if (correctSeen) option.setCorrect(false);
                correctSeen = true;
            }
        }
        return normalized.subList(0, Math.min(4, normalized.size()));
    }

    private List<AiCaseDraftResponse.AiQuestionDraft> fallbackQuestions() {
        return List.of(AiCaseDraftResponse.AiQuestionDraft.builder()
                .text("Cual debe ser la prioridad inicial de intervencion segun el contexto descrito?")
                .options(List.of(
                        AiCaseDraftResponse.AiOptionDraft.builder().text("Contener, valorar riesgo y activar rutas pertinentes.").correct(true).category("CLINICAL").build(),
                        AiCaseDraftResponse.AiOptionDraft.builder().text("Cerrar el caso por falta de informacion.").correct(false).category("ETHICAL").build(),
                        AiCaseDraftResponse.AiOptionDraft.builder().text("Delegar toda la decision sin documentar la situacion.").correct(false).category("NORMATIVE").build(),
                        AiCaseDraftResponse.AiOptionDraft.builder().text("Realizar una intervencion sin consentimiento ni enfoque de derechos.").correct(false).category("ETHICAL").build()
                ))
                .build());
    }

    private AiCaseDraftResponse unrelated(String message) {
        return AiCaseDraftResponse.builder()
                .assistantName("Psico IA")
                .related(false)
                .refusalMessage(message)
                .questions(List.of())
                .competencies(List.of())
                .build();
    }

    private String extractJson(String value) {
        String text = value == null ? "" : value.trim();
        int start = text.indexOf('{');
        int end = text.lastIndexOf('}');
        if (start >= 0 && end > start) {
            return text.substring(start, end + 1);
        }
        return text;
    }

    private String textOrDefault(JsonNode node, String fallback) {
        String value = node.asText("").trim();
        return value.isBlank() ? fallback : value;
    }

    private String normalizeCategory(String category) {
        if (category == null) return "CLINICAL";
        String clean = category.trim().toUpperCase();
        return switch (clean) {
            case "ETHICAL", "NORMATIVE" -> clean;
            default -> "CLINICAL";
        };
    }

    private String normalizeLevel(String level) {
        if (level == null) return "Nivel Intermedio";
        String clean = level.trim().toLowerCase();
        if (clean.contains("bas")) return "Nivel Basico";
        if (clean.contains("avan")) return "Nivel Avanzado";
        return "Nivel Intermedio";
    }

    private int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private double clampDouble(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }
}
