// 문제 제보의 글 만들기와 제한 계산. 보내는 일은 src/data/report.ts가 한다.
// 상한·간격·종류는 웹 public/scripts/lib/report.mjs와 config/firebase/firestore.rules에 맞춘다(바꾸면 함께 고친다).
import type { AppQuestion } from './types';

export const REPORT_TARGET_MAX = 200;
export const REPORT_MESSAGE_MAX = 1000;
export const REPORT_INTERVAL_SECONDS = 30;
export const REPORT_DAILY_MAX = 10;

export type ReportKind = 'data' | 'bug' | 'other';
export type ReportInput = { kind: ReportKind; message: string; target: string };

export const REPORT_REASONS = [
  { key: 'answer', kind: 'data', label: '정답이 틀렸어요' },
  { key: 'question', kind: 'data', label: '문제나 보기가 이상해요' },
  { key: 'explain', kind: 'data', label: '해설이 틀렸어요' },
  { key: 'screen', kind: 'bug', label: '화면이 이상해요' },
  { key: 'other', kind: 'other', label: '기타' },
] as const satisfies readonly { key: string; kind: ReportKind; label: string }[];
export type ReportReason = (typeof REPORT_REASONS)[number]['key'];

// "[앱] 문제키 · …" 꼴이어야 웹 관리자 화면이 앱 제보로 알아보고 문제별로 묶는다.
// 문제 번호의 'kbs-'는 빼도 번호가 겹치지 않는다. 키 자체는 학습 기록에 쓰여 바꾸지 않는다.
export function reportTarget(q: AppQuestion, packVersion: string, appVersion: string): string {
  return ['[앱]', `${q.key.replace('kbs-', '')} · 정답 ${q.answer} · 묶음 ${packVersion} · 앱 ${appVersion} · ${q.prompt}`].join(' ')
    .replace(/\s*\n\s*/g, ' ')
    .slice(0, REPORT_TARGET_MAX);
}

// 줄바꿈과 탭만 남기고 제어 문자를 지운다.
const cleanText = (text: string) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

export function buildReport(reason: ReportReason | null, detail: string): { ok: true; kind: ReportKind; message: string } | { ok: false; error: string } {
  const found = REPORT_REASONS.find(r => r.key === reason);
  if (!found) return { ok: false, error: '무엇이 이상한지 골라 주세요.' };
  const text = cleanText(detail);
  if (found.key === 'other' && text.length < 2) return { ok: false, error: '어떤 점이 이상한지 적어 주세요.' };
  return { ok: true, kind: found.kind, message: (text ? `${found.label}: ${text}` : found.label).slice(0, REPORT_MESSAGE_MAX) };
}

// 글에 연락처가 들어 있으면 보내기 전에 한 번 더 묻는다(웹 제보 화면과 같은 규칙).
export function personalInfoWarning(message: string): string | null {
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(message)) return '이메일 주소';
  if (/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/.test(message)) return '전화번호';
  if (/\d{6}[-\s]?[1-4]\d{6}/.test(message)) return '주민등록번호';
  return null;
}

export type ReportLimit = { lastAtMs: number; day: number; count: number };
export type NextLimit = { ok: true; count: number; day: number } | { ok: false; reason: 'interval'; waitSeconds: number } | { ok: false; reason: 'daily' };

// 날짜는 UTC 기준 날 번호. 서버 규칙이 같은 값인지 확인한다.
export function nextReportLimit(limit: ReportLimit | null, nowMs: number): NextLimit {
  const day = Math.floor(nowMs / 86400000);
  if (!limit) return { ok: true, count: 1, day };
  const waitMs = limit.lastAtMs + REPORT_INTERVAL_SECONDS * 1000 - nowMs;
  if (waitMs > 0) return { ok: false, reason: 'interval', waitSeconds: Math.ceil(waitMs / 1000) };
  const count = limit.day === day ? limit.count + 1 : 1;
  return count > REPORT_DAILY_MAX ? { ok: false, reason: 'daily' } : { ok: true, count, day };
}
