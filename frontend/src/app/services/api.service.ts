import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import {
  AdminStats,
  AppNotification,
  AttemptDetail,
  AttemptAvailability,
  AttemptResult,
  AttemptResultRequest,
  AttemptSummary,
  AiCaseDraftResponse,
  AiCaseGenerateRequest,
  CaseAdmin,
  CaseDetail,
  CaseFormRequest,
  CreateGroupRequest,
  CreateUserRequest,
  LeaderboardEntry,
  StudentGroup,
  ReportsSummary,
  QuestionFormRequest,
  ResetRequestSummary,
  StudentDashboard,
  UserDetail,
  UserDto,
} from '../models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(
    private http: HttpClient,
    private auth: AuthService
  ) {}

  private headers() {
    return new HttpHeaders({
      Authorization: `Bearer ${this.auth.token}`,
    });
  }

  getDashboard(search?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    return this.http.get<StudentDashboard>(`${environment.apiUrl}/dashboard`, {
      headers: this.headers(),
      params,
    });
  }

  getCase(id: number) {
    return this.http.get<CaseDetail>(`${environment.apiUrl}/cases/${id}`, {
      headers: this.headers(),
    });
  }

  startCase(id: number) {
    return this.http.post<CaseDetail>(`${environment.apiUrl}/cases/${id}/start`, {}, {
      headers: this.headers(),
    });
  }

  submitAnswer(caseId: number, questionId: number, optionId: number) {
    return this.http.post<CaseDetail>(
      `${environment.apiUrl}/cases/${caseId}/answer`,
      { questionId, optionId },
      { headers: this.headers() }
    );
  }

  requestReset(caseId: number) {
    return this.http.post<{ message: string }>(
      `${environment.apiUrl}/cases/${caseId}/reset-request`,
      {},
      { headers: this.headers() }
    );
  }

  getReports(search?: string, status?: string, sort?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (status) params = params.set('status', status);
    if (sort) params = params.set('sort', sort);
    return this.http.get<ReportsSummary>(`${environment.apiUrl}/reports`, {
      headers: this.headers(),
      params,
    });
  }

  getAttemptDetail(id: number) {
    return this.http.get<AttemptSummary>(`${environment.apiUrl}/reports/attempts/${id}`, {
      headers: this.headers(),
    });
  }

  getAttemptFullDetail(id: number) {
    return this.http.get<AttemptDetail>(`${environment.apiUrl}/reports/attempts/${id}/full`, {
      headers: this.headers(),
    });
  }

  exportReportsCsv(search?: string, status?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (status) params = params.set('status', status);
    return this.http.get(`${environment.apiUrl}/reports/export`, {
      headers: this.headers(),
      params,
      responseType: 'text',
    });
  }

  // ===== Unity WebGL results =====
  startAttemptResult(req: AttemptResultRequest) {
    return this.http.post<AttemptResult>(`${environment.apiUrl}/results/start`, req);
  }

  saveAttemptResult(req: AttemptResultRequest) {
    return this.http.post<AttemptResult>(`${environment.apiUrl}/results`, req);
  }

  getAttemptResults() {
    return this.http.get<AttemptResult[]>(`${environment.apiUrl}/results`, {
      headers: this.headers(),
    });
  }

  getStudentAttemptResults(studentId: number) {
    return this.http.get<AttemptResult[]>(`${environment.apiUrl}/results/student/${studentId}`, {
      headers: this.headers(),
    });
  }

  getCaseAttemptResults(caseId: number) {
    return this.http.get<AttemptResult[]>(`${environment.apiUrl}/results/case/${caseId}`, {
      headers: this.headers(),
    });
  }

  getAttemptAvailability(studentId: number, caseId: number) {
    return this.http.get<AttemptAvailability>(`${environment.apiUrl}/results/attempts/${studentId}/${caseId}`);
  }

  // ===== Users (admin) =====
  getUsers(search?: string, role?: string, status?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (role) params = params.set('role', role);
    if (status) params = params.set('status', status);
    return this.http.get<UserDto[]>(`${environment.apiUrl}/admin/users`, {
      headers: this.headers(),
      params,
    });
  }

  getUserDetail(id: number) {
    return this.http.get<UserDetail>(`${environment.apiUrl}/admin/users/${id}`, {
      headers: this.headers(),
    });
  }

  createUser(req: CreateUserRequest) {
    return this.http.post<UserDto>(`${environment.apiUrl}/admin/users`, req, {
      headers: this.headers(),
    });
  }

  updateUser(id: number, req: Partial<CreateUserRequest> & { enabled?: boolean }) {
    return this.http.put<UserDto>(`${environment.apiUrl}/admin/users/${id}`, req, {
      headers: this.headers(),
    });
  }

  deleteUser(id: number) {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/admin/users/${id}`, {
      headers: this.headers(),
    });
  }

  setUserEnabled(id: number, enabled: boolean) {
    return this.http.patch<UserDto>(
      `${environment.apiUrl}/admin/users/${id}/${enabled ? 'enable' : 'disable'}`,
      {},
      { headers: this.headers() }
    );
  }

  changeUserRole(id: number, role: string) {
    return this.http.patch<UserDto>(
      `${environment.apiUrl}/admin/users/${id}/role`,
      { role },
      { headers: this.headers() }
    );
  }

  setUserMaxAttempts(id: number, maxAttempts: number) {
    return this.http.patch<UserDto>(
      `${environment.apiUrl}/admin/users/${id}/max-attempts`,
      { maxAttempts },
      { headers: this.headers() }
    );
  }

  resetUserAttempts(id: number) {
    return this.http.post<UserDto>(
      `${environment.apiUrl}/admin/users/${id}/reset-attempts`,
      {},
      { headers: this.headers() }
    );
  }

  // ===== Notifications =====
  getNotifications(unreadOnly = false) {
    let params = new HttpParams();
    if (unreadOnly) params = params.set('unreadOnly', 'true');
    return this.http.get<AppNotification[]>(`${environment.apiUrl}/notifications`, {
      headers: this.headers(),
      params,
    });
  }

  getUnreadCount() {
    return this.http.get<{ count: number }>(`${environment.apiUrl}/notifications/unread-count`, {
      headers: this.headers(),
    });
  }

  markNotificationRead(id: number) {
    return this.http.patch<{ message: string }>(
      `${environment.apiUrl}/notifications/${id}/read`,
      {},
      { headers: this.headers() }
    );
  }

  markAllNotificationsRead() {
    return this.http.patch<{ message: string }>(
      `${environment.apiUrl}/notifications/read-all`,
      {},
      { headers: this.headers() }
    );
  }

  deleteNotification(id: number) {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/notifications/${id}`, {
      headers: this.headers(),
    });
  }

  clearNotifications() {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/notifications`, {
      headers: this.headers(),
    });
  }

  // ===== Profile =====
  getProfile() {
    return this.http.get<UserDto>(`${environment.apiUrl}/profile`, {
      headers: this.headers(),
    });
  }

  updateProfile(req: { fullName?: string; avatarUrl?: string }) {
    return this.http.put<UserDto>(`${environment.apiUrl}/profile`, req, {
      headers: this.headers(),
    });
  }

  uploadAvatar(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<UserDto>(`${environment.apiUrl}/profile/avatar`, formData, {
      headers: this.headers(),
    });
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.http.post<{ message: string }>(
      `${environment.apiUrl}/profile/change-password`,
      { currentPassword, newPassword },
      { headers: this.headers() }
    );
  }

  // ===== Admin dashboard / reset requests =====
  getAdminStats() {
    return this.http.get<AdminStats>(`${environment.apiUrl}/admin/stats`, {
      headers: this.headers(),
    });
  }

  getLeaderboard() {
    return this.http.get<LeaderboardEntry[]>(`${environment.apiUrl}/admin/leaderboard`, {
      headers: this.headers(),
    });
  }

  getResetRequests(pendingOnly = true) {
    let params = new HttpParams().set('pendingOnly', String(pendingOnly));
    return this.http.get<ResetRequestSummary[]>(`${environment.apiUrl}/admin/reset-requests`, {
      headers: this.headers(),
      params,
    });
  }

  approveReset(id: number) {
    return this.http.post<{ message: string }>(
      `${environment.apiUrl}/admin/reset-requests/${id}/approve`,
      {},
      { headers: this.headers() }
    );
  }

  rejectReset(id: number) {
    return this.http.post<{ message: string }>(
      `${environment.apiUrl}/admin/reset-requests/${id}/reject`,
      {},
      { headers: this.headers() }
    );
  }

  // ===== Cases (admin) =====
  getAdminCases(search?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    return this.http.get<CaseAdmin[]>(`${environment.apiUrl}/admin/cases`, {
      headers: this.headers(),
      params,
    });
  }

  createCase(req: CaseFormRequest) {
    return this.http.post<CaseAdmin>(`${environment.apiUrl}/admin/cases`, req, {
      headers: this.headers(),
    });
  }

  updateCase(id: number, req: CaseFormRequest) {
    return this.http.put<CaseAdmin>(`${environment.apiUrl}/admin/cases/${id}`, req, {
      headers: this.headers(),
    });
  }

  deleteCase(id: number) {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/admin/cases/${id}`, {
      headers: this.headers(),
    });
  }

  generateCaseWithPsicoIa(req: AiCaseGenerateRequest) {
    return this.http.post<AiCaseDraftResponse>(`${environment.apiUrl}/admin/ai/cases/generate`, req, {
      headers: this.headers(),
    });
  }

  addCaseQuestion(caseId: number, req: QuestionFormRequest) {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/admin/cases/${caseId}/questions`, req, {
      headers: this.headers(),
    });
  }

  // ===== Groups (admin) =====
  getGroups() {
    return this.http.get<StudentGroup[]>(`${environment.apiUrl}/admin/groups`, {
      headers: this.headers(),
    });
  }

  createGroup(req: CreateGroupRequest) {
    return this.http.post<StudentGroup>(`${environment.apiUrl}/admin/groups`, req, {
      headers: this.headers(),
    });
  }

  updateGroup(id: number, req: Partial<CreateGroupRequest>) {
    return this.http.put<StudentGroup>(`${environment.apiUrl}/admin/groups/${id}`, req, {
      headers: this.headers(),
    });
  }

  deleteGroup(id: number) {
    return this.http.delete<{ message: string }>(`${environment.apiUrl}/admin/groups/${id}`, {
      headers: this.headers(),
    });
  }
}
