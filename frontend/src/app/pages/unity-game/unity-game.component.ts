import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';
import { AttemptAvailability, AttemptResult, AttemptResultRequest } from '../../models';

interface UnityScoringOption {
  category: 'CLINICAL' | 'ETHICAL' | 'NORMATIVE';
  correct: boolean;
}

interface UnityScoringQuestion {
  options: UnityScoringOption[];
}

interface UnityScoringMetadata {
  caseId: number;
  questions: UnityScoringQuestion[];
}

interface RecordedUnityAnswer {
  category: UnityScoringOption['category'];
  correct: boolean;
}

declare global {
  interface Window {
    saveUnityResult?: (result: AttemptResultRequest | string) => void;
    syncUnityAttempts?: (payload: string) => void;
    unityInstance?: {
      SendMessage: (objectName: string, methodName: string, payload?: string) => void;
    };
  }
}

@Component({
  selector: 'app-unity-game',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './unity-game.component.html',
  styleUrl: './unity-game.component.scss',
})
export class UnityGameComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);
  private sanitizer = inject(DomSanitizer);
  private http = inject(HttpClient);

  readonly caseId = 1;
  readonly caseTitle = 'Caso 1: Violencia familiar y tentativa de feminicidio';
  unityUrl: SafeResourceUrl = this.sanitizer.bypassSecurityTrustResourceUrl('/unity-build/index.html?v=attempt-sync-v4');

  availability: AttemptAvailability | null = null;
  results: AttemptResult[] = [];
  loading = true;
  launched = false;
  saving = false;
  resultSaved = false;
  liveClinicalScore = 0;
  liveEthicalScore = 0;
  liveNormativeScore = 0;
  liveTotalScore = 0;
  private startedAttempt: AttemptResult | null = null;
  private unityIframeWindow: Window | null = null;
  private attemptSyncTimer: number | null = null;
  private availabilityPollTimer: number | null = null;
  private scoringMetadata: UnityScoringMetadata | null = null;
  private recordedAnswers: RecordedUnityAnswer[] = [];
  private nextQuestionIndex = 0;
  private preferUnityScoreUpdates = false;
  private lastUnityUrl = '';

  get userId(): number {
    return this.auth.currentUser()?.id ?? 1;
  }

  get studentName(): string {
    return this.auth.currentUser()?.fullName || 'Estudiante Prueba';
  }

  get unityBlocked(): boolean {
    return this.launched && !!this.availability && !this.availability.canPlay;
  }

  ngOnInit(): void {
    window.saveUnityResult = (result) => this.saveUnityResult(result);
    window.addEventListener('message', this.handleMessage);
    this.loadScoringMetadata();
    this.loadState();
    this.startAvailabilityPoll();
  }

  ngOnDestroy(): void {
    if (window.saveUnityResult) delete window.saveUnityResult;
    window.removeEventListener('message', this.handleMessage);
    if (this.attemptSyncTimer !== null) {
      window.clearInterval(this.attemptSyncTimer);
      this.attemptSyncTimer = null;
    }
    if (this.availabilityPollTimer !== null) {
      window.clearInterval(this.availabilityPollTimer);
      this.availabilityPollTimer = null;
    }
  }

  loadState(): void {
    this.loading = true;
    this.api.getAttemptAvailability(this.userId, this.caseId).subscribe({
      next: (availability) => {
        this.applyAvailability(availability);
        this.loading = false;
        this.syncUnityAttemptState();
      },
      error: () => {
        this.loading = false;
        this.toast.error('No se pudo consultar tus intentos disponibles.');
      },
    });

    this.loadResults();
  }

  launch(): void {
    if (!this.availability?.canPlay) {
      this.toast.error('Ya usaste los intentos disponibles para este caso.');
      return;
    }

    const payload = this.baseAttemptPayload();
    this.saving = true;
    this.api.startAttemptResult(payload).subscribe({
      next: (attempt) => {
        this.startedAttempt = attempt;
        this.applyAvailability({
          studentId: attempt.studentId,
          caseId: attempt.caseId,
          usedAttempts: attempt.usedAttempts,
          remainingAttempts: attempt.remainingAttempts,
          maxAttempts: this.availability?.maxAttempts ?? Math.max(attempt.usedAttempts + attempt.remainingAttempts, 2),
          canPlay: true,
        });
        this.saving = false;
        this.resultSaved = false;
        this.resetLiveScores();
        this.refreshUnityUrl(true);
        this.launched = true;
        this.loadResults();
      },
      error: (err) => {
        this.saving = false;
        this.toast.error(err.error?.message || 'No se pudo iniciar el intento.');
        this.loadState();
      },
    });
  }

  onUnityLoaded(event: Event): void {
    const iframeWindow = (event.target as HTMLIFrameElement).contentWindow as Window | null;
    if (!iframeWindow) return;

    this.unityIframeWindow = iframeWindow;
    iframeWindow.saveUnityResult = (result) => this.saveUnityResult(result);
    this.startAttemptSyncLoop();
    this.syncUnityAttemptState();
    setTimeout(() => this.syncUnityAttemptState(), 750);
    setTimeout(() => this.syncUnityAttemptState(), 2000);
    setTimeout(() => this.syncUnityAttemptState(), 5000);
    console.info('Puente Unity listo: iframe conectado con Angular.');
  }

  private handleMessage = (event: MessageEvent): void => {
    const data = event.data;
    if (!data) return;

    if (data.type === 'UNITY_SCORE_UPDATE') {
      this.preferUnityScoreUpdates = true;
      this.applyLiveScores(data.payload ?? data.scores ?? data);
      return;
    }

    if (data.type === 'UNITY_ANSWER_KEY') {
      const optionIndex = Number(data.optionIndex ?? data.payload?.optionIndex);
      if (Number.isFinite(optionIndex)) {
        this.recordAnswerOption(optionIndex);
      }
      return;
    }

    if (data.type === 'UNITY_RESULT' || data.type === 'SAVE_UNITY_RESULT') {
      console.info('Resultado Unity recibido por postMessage:', data);
      const payload = data.payload ?? data.result ?? data;
      this.applyLiveScores(payload);
      this.saveUnityResult(payload);
    }
  };

  ringOffset(score: number): number {
    const circumference = 251.2;
    return circumference - (score / 100) * circumference;
  }

  closeSimulator(): void {
    this.launched = false;
    this.resultSaved = false;
    this.resetLiveScores();
    this.loadState();
  }

  private resetLiveScores(): void {
    this.liveClinicalScore = 0;
    this.liveEthicalScore = 0;
    this.liveNormativeScore = 0;
    this.liveTotalScore = 0;
    this.recordedAnswers = [];
    this.nextQuestionIndex = 0;
    this.preferUnityScoreUpdates = false;
  }

  private loadScoringMetadata(): void {
    this.http.get<UnityScoringMetadata>(`/unity-build/case-${this.caseId}-scoring.json`).subscribe({
      next: (metadata) => (this.scoringMetadata = metadata),
      error: () => (this.scoringMetadata = null),
    });
  }

  private recordAnswerOption(optionIndex: number): void {
    if (this.preferUnityScoreUpdates || !this.scoringMetadata || !this.launched) return;

    const question = this.scoringMetadata.questions[this.nextQuestionIndex];
    if (!question) return;

    const option = question.options[optionIndex];
    if (!option) return;

    this.recordedAnswers.push({
      category: option.category,
      correct: option.correct,
    });
    this.nextQuestionIndex += 1;
    this.applyComputedScores();
  }

  private applyComputedScores(): void {
    const categories: UnityScoringOption['category'][] = ['CLINICAL', 'ETHICAL', 'NORMATIVE'];
    const scores = categories.map((category) => this.scoreCategory(category));
    const total = scores.reduce((sum, value) => sum + value, 0) / categories.length;

    this.applyLiveScores({
      clinicalScore: scores[0],
      ethicalScore: scores[1],
      normativeScore: scores[2],
      totalScore: Math.round(total * 10) / 10,
    });
  }

  private scoreCategory(category: UnityScoringOption['category']): number {
    const answers = this.recordedAnswers.filter((answer) => answer.category === category);
    if (answers.length === 0) return 0;

    const correct = answers.filter((answer) => answer.correct).length;
    return Math.round((correct * 10000) / answers.length) / 100;
  }

  private applyAvailability(availability: AttemptAvailability): void {
    const previous = this.availability;
    this.availability = availability;

    if (this.launched) {
      this.syncUnityAttemptState();
      return;
    }

    const limitsChanged =
      !previous ||
      previous.usedAttempts !== availability.usedAttempts ||
      previous.maxAttempts !== availability.maxAttempts ||
      previous.canPlay !== availability.canPlay;

    if (limitsChanged) {
      this.refreshUnityUrl(false);
    }
  }

  private startAvailabilityPoll(): void {
    if (this.availabilityPollTimer !== null) return;

    this.availabilityPollTimer = window.setInterval(() => {
      this.api.getAttemptAvailability(this.userId, this.caseId).subscribe({
        next: (availability) => this.applyAvailability(availability),
      });
    }, 4000);
  }

  private applyLiveScores(rawScores: unknown): void {
    const parsed = typeof rawScores === 'string' ? JSON.parse(rawScores) : rawScores;
    if (!parsed || typeof parsed !== 'object') return;

    const source = parsed as Record<string, unknown>;
    this.liveClinicalScore = this.toScore(source['clinicalScore']);
    this.liveEthicalScore = this.toScore(source['ethicalScore']);
    this.liveNormativeScore = this.toScore(source['normativeScore']);
    this.liveTotalScore = this.toScore(source['totalScore']);
  }

  private toScore(value: unknown): number {
    const score = Number(value ?? 0);
    if (!Number.isFinite(score)) return 0;
    return Math.round(Math.max(0, Math.min(100, score)) * 10) / 10;
  }

  private saveUnityResult(rawResult: AttemptResultRequest | string): void {
    if (this.saving) return;

    const parsed = typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
    this.applyLiveScores(parsed);
    const payload: AttemptResultRequest = {
      ...this.baseAttemptPayload(),
      attemptNumber: Number(parsed.attemptNumber ?? this.startedAttempt?.attemptNumber ?? 0) || undefined,
      clinicalScore: Number(parsed.clinicalScore ?? 0),
      ethicalScore: Number(parsed.ethicalScore ?? 0),
      normativeScore: Number(parsed.normativeScore ?? 0),
      totalScore: Number(parsed.totalScore ?? 0),
    };

    console.info('Guardando resultado Unity en backend:', payload);
    this.saving = true;
    this.api.saveAttemptResult(payload).subscribe({
      next: () => {
        this.saving = false;
        this.resultSaved = true;
        this.startedAttempt = null;
        this.toast.success('Resultado guardado. Revisa tu puntaje antes de cerrar.');
        this.api.getAttemptAvailability(this.userId, this.caseId).subscribe({
          next: (availability) => this.applyAvailability(availability),
        });
        this.loadResults();
      },
      error: (err) => {
        this.saving = false;
        this.toast.error(err.error?.message || 'No se pudo guardar el resultado.');
      },
    });
  }

  private syncUnityAttemptState(): void {
    if (!this.availability || !this.unityIframeWindow) return;

    const payload = this.buildUnityAttemptPayload();

    try {
      this.unityIframeWindow.postMessage({ type: 'UNITY_ATTEMPT_STATE', payload }, '*');

      if (typeof this.unityIframeWindow.syncUnityAttempts === 'function') {
        this.unityIframeWindow.syncUnityAttempts(payload);
        console.info('Intentos sincronizados hacia Unity:', payload);
        return;
      }

      this.unityIframeWindow.unityInstance?.SendMessage?.('WebGLInputBridge', 'SyncAttemptState', payload);
      console.info('Intentos enviados a Unity por SendMessage:', payload);
    } catch (error) {
      console.warn('Unity aun no esta listo para sincronizar intentos.', error);
    }
  }

  private startAttemptSyncLoop(): void {
    if (this.attemptSyncTimer !== null) return;
    this.attemptSyncTimer = window.setInterval(() => this.syncUnityAttemptState(), 1000);
  }

  private buildUnityAttemptPayload(): string {
    if (!this.availability) return '0,2,1';

    return [
      this.availability.usedAttempts,
      this.availability.maxAttempts,
      this.availability.canPlay ? 1 : 0,
      this.startedAttempt?.attemptNumber ?? 0,
    ].join(',');
  }

  private refreshUnityUrl(forceReload: boolean): void {
    const payload = this.buildUnityAttemptPayload();
    const [used, max, can] = payload.split(',');
    const query = new URLSearchParams({
      v: 'attempt-sync-v5',
      used,
      max,
      can,
      attempt: this.startedAttempt?.attemptNumber ? String(this.startedAttempt.attemptNumber) : '0',
    });

    const nextUrl = `/unity-build/index.html?${query.toString()}`;
    if (!forceReload && nextUrl === this.lastUnityUrl) {
      return;
    }

    this.lastUnityUrl = nextUrl;
    this.unityUrl = this.sanitizer.bypassSecurityTrustResourceUrl(nextUrl);
  }

  private baseAttemptPayload(): AttemptResultRequest {
    return {
      studentId: this.userId,
      studentName: this.studentName,
      caseId: this.caseId,
      caseTitle: this.caseTitle,
      clinicalScore: 0,
      ethicalScore: 0,
      normativeScore: 0,
      totalScore: 0,
    };
  }

  private loadResults(): void {
    this.api.getStudentAttemptResults(this.userId).subscribe({
      next: (results) => (this.results = results.filter((item) => item.caseId === this.caseId)),
    });
  }
}
