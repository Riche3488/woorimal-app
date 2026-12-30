import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { LoadErrorScreen, Notice, NoticeStack } from '../components/StorageNotices';
import { createSaveStore, type SaveStore } from '../data/save-store';
import { checkpointSession, commitSession, discardSession } from '../core/session-commit';
import { createSession, policyFor, type SessionSnapshot } from '../core/session';
import { recordExperienceEvent } from '../data/experience-events';
import { finishCrosswordEntry } from '../data/save';
import { syncDecorations, unequipDecoration, unequipAll, markDecorationsSeen, type DecorationId } from '../core/decorations';
import { applyBarnLayout, equipPlaced, type BarnLayout } from '../core/barn-layout';
import { seedDiscoveries } from '../core/collection';
import { pickQuickRound } from '../core/quick-play';
import { useToday } from './useToday';
import { pickAdaptiveRound } from '../core/adaptive-picker';
import { TEST_MODE_OK } from '../data/build';
import { dailyProgress } from '../core/activity';
import { pickChallenge } from '../core/challenge';
import { pickStageRound } from '../core/stages';
import { withChoiceMode, choiceAvailability } from '../core/choices';
import { localDay } from '../core/growth';
import { basicQuestions, pickReviewRound, pickRound, pickStarredRound, pickTypeRound } from '../core/picker';
import { notebookCounts, reviewDueDays } from '../core/progress';
import { reminderPlans, type ReminderSettings } from '../core/reminder';
import { BASIC_ROUND_SIZE, type Round, type RoundResult } from '../core/round';
import type { AppPack, QuestionType } from '../core/types';
import { loadPack, refreshPack } from '../data/pack-store';
import { replaceOwnedReminders } from '../data/reminder';
import type { CrosswordProgress } from '../core/crossword';
import { makeCrossword, type MadeLevel } from '../core/crossword-make';
import { addMadeCrossword, backupBrokenSave, createSaveWriter, defaultSave, finishCard, loadSaveResult, toggleStarSave, type RoundMode, type SaveData, type Settings } from '../data/save';
export type Game = {
  sessions?: {
    begin(mode: RoundMode, type?: QuestionType, count?: number): Promise<SessionSnapshot>;
    checkpoint(session: SessionSnapshot): Promise<SessionSnapshot | void>;
    finish(id: string): Promise<void>;
    discard(id: string): Promise<void>;
  };
  equipDecoration?(id: DecorationId): Promise<boolean>; // 빈 자리에 놓는다(이미 있으면 그대로). 마지막 저장 기준으로 놓였는지 돌려준다
  unequipDecoration?(id: DecorationId): void;
  unequipDecorations?(): void;
  markDecorationsSeen?(): void;
  saveBarnLayout?(layout: BarnLayout): Promise<void>;
  today?: string;
  pack: AppPack;
  save: SaveData;
  counts: {
    review: number;
    due: number;
    starred: number;
    mastered: number;
  }; // 오답노트 수(due = 오늘 복습)
  lastRound: Round | null;
  lastMode: RoundMode;
  previousSave: SaveData | null; // 결과 화면에서 레벨업·곳간 변화를 비교하려고 판 직전 저장을 둔다
  lastPracticeType: QuestionType | null;
  toggleStar(key: string): void;
  answerCard(result: RoundResult): Promise<SaveData>; // 저장 확인 뒤 피드백
  updateCrossword(id: string, progress: CrosswordProgress, grains: number, opts?: {
    usedChance?: boolean;
    completed?: boolean;
    entryIndex?: number;
    submittedAt?: number;
  }): Promise<SaveData>; // 퍼즐 진행·낱알·초성 찬스
  makePuzzle(level: MadeLevel): Promise<string | null>; // 조합 퍼즐 한 판을 만들어 저장한 뒤 그 id를 돌려준다(못 만들거나 저장 못 하면 null)
  updateSettings(patch: Partial<Settings>): void;
  resetRecords(): void; // 테스트 모드: 설정은 두고 낱알·판·기록을 처음으로
};
const GameContext = createContext<Game | null>(null);
export function useGame(): Game {
  const game = useContext(GameContext);
  if (!game) throw new Error('GameProvider 안에서만 쓸 수 있습니다');
  return game;
}

// 테스트에서 값을 직접 넣을 때 쓴다.
export const GameContextProvider = GameContext.Provider;
export function GameProvider({
  children,
  fallback = null
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const today = useToday();
  const [pack, setPack] = useState<AppPack | null>(null);
  const [save, setSave] = useState<SaveData>(defaultSave());
  const [ready, setReady] = useState(false);
  const [lastRound, setLastRound] = useState<Round | null>(null);
  const [lastMode, setLastMode] = useState<RoundMode>('normal');
  const [previousSave, setPreviousSave] = useState<SaveData | null>(null);
  const [lastPracticeType, setLastPracticeType] = useState<QuestionType | null>(null);
  const nextPack = useRef<AppPack | null>(null);
  const store = useRef<SaveStore | null>(null);
  // pack: 문제 묶음을 못 읽음, io: 저장을 못 읽음, broken: 저장이 깨짐(원문 보관)
  const [loadError, setLoadError] = useState<null | {
    kind: 'pack' | 'io';
  } | {
    kind: 'broken';
    raw: string;
  }>(null);
  const [resetError, setResetError] = useState(false);
  const [writeError, setWriteError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const pendingWrites = useRef<{
    reduce: (latest: SaveData) => SaveData;
    key?: string;
    saved?: SaveData;
    discardOnFailure?: boolean;
    error?: unknown; // 큐에서 버린 실패. 다른 실행 안에서 실패해도 요청한 쪽이 알 수 있다
    cancelled?: boolean; // 화면이 취소한 요청. 큐에 남아 있어도 쓰지 않는다
  }[]>([]);
  const writeTail = useRef<Promise<unknown>>(Promise.resolve());
  const activeDrains = useRef(0);
  const hasPendingWrites = () => pendingWrites.current.some(p => !p.cancelled);
  const [reminderError, setReminderError] = useState(false),
    [reminderAttempt, setReminderAttempt] = useState(0);
  const applyWrite = useCallback(async (reduce: (latest: SaveData) => SaveData): Promise<SaveData> => {
    if (!store.current) throw new Error('저장소가 준비되지 않았어요');
    let before = store.current.current();
    const next = await store.current.update(prev => {
      before = prev;
      return syncDecorations(reduce(prev));
    });
    setSave(next);
    for (const [day, d] of Object.entries(next.activity)) {
      const old = before.activity[day]?.contentIds.length ?? 0;
      for (let i = old; i < d.contentIds.length; i++) void recordExperienceEvent({
        id: `activity:${day}:${i}`,
        at: d.lastAt ?? Date.now(),
        kind: 'activity_credited'
      }).catch(() => {});
      if (dailyProgress(next.activity, day).complete && !dailyProgress(before.activity, day).complete) void recordExperienceEvent({
        id: `mission:${day}`,
        at: d.lastAt ?? Date.now(),
        kind: 'mission_completed'
      }).catch(() => {});
    }
    for (const id of next.decorations.unlocked) if (!before.decorations.unlocked.includes(id)) void recordExperienceEvent({
      id: `unlock:${id}`,
      at: Date.now(),
      kind: 'reward_unlocked'
    }).catch(() => {});
    if (next.lastOutcome) {
      setLastRound(next.lastOutcome.session.round);
      setLastMode(next.lastOutcome.session.context.mode);
      setLastPracticeType(next.lastOutcome.session.context.practiceType ?? null);
      setPreviousSave({
        ...next,
        totalGrains: next.lastOutcome.beforeGrains
      });
    }
    return next;
  }, []);
  const drainWrites = useCallback(() => {
    activeDrains.current++;
    const run = writeTail.current.then(async () => {
      try {
        while (pendingWrites.current.length) {
          const operation = pendingWrites.current[0];
          if (operation.cancelled) {
            pendingWrites.current.shift();
            continue;
          }
          let invalidOperation = false;
          try {
            operation.saved = await applyWrite(latest => {
              try {
                return operation.reduce(latest);
              } catch (error) {
                invalidOperation = true;
                throw error;
              }
            });
          } catch (error) {
            // A rejected game action is not a disk operation to replay forever.
            // 배치 편집은 화면에서 다시 저장한다. 실패한 임시 배치를 나중에 재생하면 취소가 깨진다.
            if (invalidOperation || operation.discardOnFailure) {
              operation.error = error;
              pendingWrites.current.shift();
            }
            throw error;
          }
          pendingWrites.current.shift();
        }
        setWriteError(false);
      } catch (error) {
        setWriteError(hasPendingWrites());
        throw error;
      } finally {
        activeDrains.current--;
      }
    });
    writeTail.current = run.catch(() => {});
    return run;
  }, [applyWrite]);
  const persist = useCallback(async (reduce: (latest: SaveData) => SaveData, key?: string, discardOnFailure = false): Promise<SaveData> => {
    const operation = key === undefined ? undefined : pendingWrites.current.find(p => p.key === key && !p.cancelled);
    const requested = operation ?? {
      reduce,
      key,
      discardOnFailure,
      saved: undefined as SaveData | undefined
    };
    if (!operation) pendingWrites.current.push(requested);
    try {
      await drainWrites();
    } catch (error) {
      if (requested.saved) return requested.saved;
      // 앞선 쓰기가 먼저 실패해 아직 실행하지 못한 편집 요청도 취소 가능해야 한다.
      // 큐에서 빼지 않고 표시만 한다: 실행 중인 다른 drain과 큐를 다투지 않는다.
      if (discardOnFailure) {
        requested.cancelled = true;
        // 안내 표시는 drain이 정한다. 돌고 있는 drain이 없을 때만 남은 큐로 다시 맞춘다.
        if (activeDrains.current === 0) setWriteError(hasPendingWrites());
      }
      throw requested.error ?? error;
    }
    if (requested.saved) return requested.saved;
    // 앞선 drain 안에서 이 요청의 쓰기가 실패해 버려졌으면, 뒤 drain이 성공해도 실패로 알린다.
    if (requested.error !== undefined) throw requested.error;
    return store.current!.current();
  }, [drainWrites]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const loaded = await loadSaveResult();
      if (!alive) return;
      if (!('save' in loaded)) {
        setLoadError(loaded.kind === 'invalid' ? {
          kind: 'broken',
          raw: loaded.raw
        } : {
          kind: 'io'
        });
        return;
      }
      let p: AppPack;
      try {
        p = await loadPack();
      } catch {
        if (alive) setLoadError({
          kind: 'pack'
        });
        return;
      }
      if (!alive) return;
      const seeded = seedDiscoveries(loaded.save, p.questions);
      const s = syncDecorations(seeded);
      // 불러오는 순간 새 조건으로 얻은 장식(업데이트 직후 기존 사용자)도 해금 기록을 남긴다.
      for (const id of s.decorations.unlocked) if (!seeded.decorations.unlocked.includes(id)) void recordExperienceEvent({
        id: `unlock:${id}`,
        at: Date.now(),
        kind: 'reward_unlocked'
      }).catch(() => {});
      setLoadError(null);
      store.current = createSaveStore(s, createSaveWriter());
      setPack(p);
      setSave(s);
      if (s.lastOutcome) {
        setLastRound(s.lastOutcome.session.round);
        setLastMode(s.lastOutcome.session.context.mode);
        setLastPracticeType(s.lastOutcome.session.context.practiceType ?? null);
        setPreviousSave({
          ...s,
          totalGrains: s.lastOutcome.beforeGrains
        });
      }
      setReady(true);
      // 새 묶음은 진행 중인 판을 바꾸지 않도록 다음 판부터 쓴다.
      const fresh = await refreshPack(p);
      if (alive && fresh) nextPack.current = fresh;
    })();
    return () => {
      alive = false;
    };
  }, [loadAttempt]);
  const currentPack = useCallback(() => {
    if (nextPack.current) {
      const fresh = nextPack.current;
      nextPack.current = null;
      setPack(fresh);
      return fresh;
    }
    return pack!;
  }, [pack]);

  const sessions = useMemo(() => ({
    async begin(mode: RoundMode, type?: QuestionType, count?: number): Promise<SessionSnapshot> {
      await store.current!.flush();
      const p = currentPack(),
        now = Date.now(),
        latest = store.current!.current();
      if (latest.activeSession) throw new Error('진행 중인 판을 먼저 이어 하거나 끝내 주세요.');
      const opts = {
        now,
        ...(count ? {
          count: Math.min(10, Math.max(1, count))
        } : {})
      };
      // 긴 띄어쓰기 글은 단계 겨루기에서만 새로 낸다. 복습·담은 문제는 이용자가 만난 문제이므로 그대로 둔다.
      const basic = basicQuestions(p.questions);
      const adaptive = TEST_MODE_OK && latest.settings.adaptivePractice === true;
      let qs = mode === 'challenge' ? pickChallenge(basic, localDay(new Date(now))) : mode === 'stages' ? pickStageRound(p.questions, latest.progress, { now }) : mode === 'review' ? pickReviewRound(p.questions, latest.progress, opts) : mode === 'starred' ? pickStarredRound(p.questions, latest.progress, opts) : mode === 'practice' && type ? pickTypeRound(basic, latest.progress, type, opts) : mode === 'quick' ? adaptive ? pickAdaptiveRound(p.questions.filter(choiceAvailability(p.questions)), latest.progress, {
        now,
        rng: Math.random,
        count: 5,
        choiceMode: true
      }) : pickQuickRound(p.questions, latest.progress, {
        now,
        rng: Math.random
      }) : adaptive ? pickAdaptiveRound(basic, latest.progress, {
        now,
        rng: Math.random,
        count: opts.count ?? BASIC_ROUND_SIZE,
        choiceMode: latest.settings.choiceMode,
        preferExplained: mode === 'normal'
      }) : pickRound(basic, latest.progress, { ...opts, preferExplained: mode === 'normal' });
      if (mode === 'challenge' && (latest.challenge.day === localDay(new Date(now)) || latest.challengeHistory[localDay(new Date(now))])) throw new Error('오늘의 문제는 이미 풀었어요.');
      if (mode === 'quick' && qs.length < 3) qs = [];
      if (mode !== 'challenge' && mode !== 'quick' && !(adaptive && mode === 'normal')) qs = withChoiceMode(qs, p.questions, latest.settings.choiceMode);
      if (!qs.length) throw new Error('풀 문제가 없어요.');
      const context = {
        mode,
        day: localDay(new Date(now)),
        packVersion: p.version,
        rulesVersion: 'experience-v2',
        ...(type ? {
          practiceType: type
        } : {}),
        ...(count ? {
          count
        } : {})
      };
      const session = createSession(qs, context, now, `${now.toString(36)}-${Math.random().toString(36).slice(2, 12)}`, policyFor(mode, {
        autoAdvanceCorrect: latest.settings.autoAdvanceCorrect,
        rewardPolicy: 'learning-v2'
      }));
      await persist(d => {
        if (d.activeSession) throw new Error('진행 중인 판이 있어요.');
        return {
          ...d,
          activeSession: session
        };
      });
      void recordExperienceEvent({
        id: `${session.id}:start`,
        at: now,
        kind: 'session_started',
        sessionId: session.id,
        mode,
        packVersion: p.version,
        rulesVersion: context.rulesVersion
      }).catch(() => {});
      return session;
    },
    async checkpoint(snapshot: SessionSnapshot) {
      const prev = store.current!.current().activeSession;
      const saved = await persist(d => checkpointSession(d, snapshot), `checkpoint:${snapshot.id}:${snapshot.revision}`);
      for (let i = prev?.recordedCount ?? 0; i < snapshot.round.results.length; i++) {
        const r = snapshot.round.results[i];
        void recordExperienceEvent({
          id: `${snapshot.id}:answer:${i}`,
          at: r.answeredAt ?? Date.now(),
          kind: 'answer_submitted',
          sessionId: snapshot.id,
          mode: snapshot.context.mode,
          index: i,
          correct: r.correct,
          assisted: false,
          elapsedMs: r.elapsedMs,
          answerKind: snapshot.round.questions[i].kind
        }).catch(() => {});
      }
      if (prev && prev.paused !== snapshot.paused) void recordExperienceEvent({
        id: `${snapshot.id}:${snapshot.revision}:pause`,
        at: Date.now(),
        kind: snapshot.paused ? 'session_paused' : 'session_resumed',
        sessionId: snapshot.id
      }).catch(() => {});
      return saved.activeSession ?? undefined;
    },
    async finish(id: string) {
      const before = store.current!.current();
      const completedAt = Date.now();
      const next = await persist(d => commitSession(d, id, completedAt), `finish:${id}`);
      const out = next.lastOutcome;
      if (out?.session.id === id) {
        setPreviousSave(before);
        setLastRound(out.session.round);
        setLastMode(out.session.context.mode);
        setLastPracticeType(out.session.context.practiceType ?? null);
      }
      void recordExperienceEvent({
        id: `${id}:finish`,
        at: Date.now(),
        kind: 'session_finished',
        sessionId: id,
        reason: out?.session.round.hearts === 0 ? 'hearts-empty' : 'all-answered'
      }).catch(() => {});
    },
    async discard(id: string) {
      await persist(d => discardSession(d, id));
      void recordExperienceEvent({
        id: `${id}:abandon`,
        at: Date.now(),
        kind: 'session_abandoned',
        sessionId: id,
        reason: 'user-ended'
      }).catch(() => {});
    }
  }), [currentPack, persist]);

  const toggleStar = useCallback((key: string) => {
    void persist(prev => toggleStarSave(prev, key)).catch(() => {});
  }, [persist]);
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    void persist(prev => {
      const settings = {
        ...prev.settings,
        ...patch
      };
      if (patch.reminderFrequency !== undefined) settings.reminder = patch.reminderFrequency !== 'off';else if (patch.reminder !== undefined) settings.reminderFrequency = patch.reminder ? 'daily' : 'off';
      return {
        ...prev,
        settings
      };
    }).catch(() => {});
  }, [persist]);
  const resetRecords = useCallback(() => {
    void persist(prev => ({
      ...defaultSave(),
      settings: prev.settings
    })).catch(() => {});
    setLastRound(null);
    setPreviousSave(null);
  }, [persist]);
  const answerCard = useCallback((result: RoundResult) => {
    const submittedAt = new Date(result.answeredAt ?? Date.now());
    return persist(prev => finishCard(prev, result, submittedAt, pack?.cards?.find(c => c.question === result.key)?.word), `card:${localDay(submittedAt)}:${result.key}`);
  }, [persist, pack]);
  const updateCrossword = useCallback((id: string, progress: CrosswordProgress, _grains: number, opts?: {
    usedChance?: boolean;
    completed?: boolean;
    entryIndex?: number;
    submittedAt?: number;
  }) => {
    const submittedAt = new Date(opts?.submittedAt ?? Date.now());
    return persist(prev => {
      const board = prev.madeCrosswords.find(b => b.id === id) ?? pack?.crosswords?.find(b => b.id === id);
      return board ? finishCrosswordEntry(prev, board, progress, opts?.entryIndex ?? null, submittedAt) : prev;
    }, `crossword:${id}:${submittedAt.getTime()}:${JSON.stringify(progress)}`);
  }, [persist, pack]);

  // 앞서 만든 판의 낱말은 되도록 피해서 새 낱말로 엮는다.
  const makePuzzle = useCallback(async (level: MadeLevel) => {
    if (!pack) return null;
    const num = 1 + Math.max(0, ...save.madeCrosswords.map(b => Number(/^made-(\d+)$/.exec(b.id)?.[1] ?? 0)));
    const avoid = new Set(save.madeCrosswords.flatMap(b => b.entries.map(e => e.answer)));
    const board = makeCrossword(pack.questions, {
      level,
      id: `made-${num}`,
      num,
      rng: Math.random,
      avoid,
      crosswords: pack.crosswords
    });
    if (!board) return null;
    try {
      await persist(prev => addMadeCrossword(prev, board));
      return board.id;
    } catch {
      return null;
    }
  }, [pack, save.madeCrosswords, persist]);
  const counts = useMemo(() => pack ? notebookCounts(save.progress, pack.questions, today) : {
    review: 0,
    due: 0,
    starred: 0,
    mastered: 0
  }, [pack, save.progress, today]);
  const {
    reminder,
    reminderHour,
    reminderFrequency
  } = save.settings;
  // 값이 같으면 예약을 다시 계산하지 않도록 글자로 만들어 견준다.
  const reminderFacts = useMemo(() => JSON.stringify({
    streak: save.streak,
    dueDays: pack && reminder ? reviewDueDays(save.progress, pack.questions) : []
  }), [pack, reminder, save.streak, save.progress]);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const refresh = () => {
      void replaceOwnedReminders(reminderPlans({
        frequency: reminder ? reminderFrequency ?? 'daily' : 'off',
        hour: reminderHour as ReminderSettings['hour'],
        now: new Date(),
        ...JSON.parse(reminderFacts)
      })).then(() => {
        if (alive) setReminderError(false);
      }).catch(() => {
        if (alive) setReminderError(true);
      });
    };
    refresh();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') refresh();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [ready, reminder, reminderHour, reminderFrequency, reminderFacts, today, reminderAttempt]);
  if (loadError) return <LoadErrorScreen kind={loadError.kind} resetError={resetError} onRetry={() => setLoadAttempt(n => n + 1)} onReset={() => {
    if (loadError.kind !== 'broken') return;
    void backupBrokenSave(loadError.raw).then(() => {
      setResetError(false);
      setLoadAttempt(n => n + 1);
    }).catch(() => setResetError(true));
  }} />;
  if (!ready || !pack) return <>{fallback}</>;
  return <GameContext.Provider value={{
    pack,
    save,
    sessions,
    today,
    equipDecoration: id => persist(d => equipPlaced(d, id)).then(next => next.decorations.equipped.includes(id), () => true),
    saveBarnLayout: layout => persist(d => applyBarnLayout(d, layout), undefined, true).then(() => {}),
    unequipDecoration: id => {
      void persist(d => unequipDecoration(d, id)).catch(() => {});
    },
    unequipDecorations: () => {
      void persist(unequipAll).catch(() => {});
    },
    markDecorationsSeen: () => {
      void persist(markDecorationsSeen).catch(() => {});
    },
    counts,
    lastRound,
    lastMode,
    previousSave,
    lastPracticeType,
    toggleStar,
    answerCard,
    updateCrossword,
    makePuzzle,
    updateSettings,
    resetRecords
  }}>
      <View style={{
      flex: 1
    }}>
        {children}
        {(writeError || reminderError) && <NoticeStack>
            {writeError && <Notice message="저장하지 못했어요" action="다시 시도" onPress={() => {
            void drainWrites().catch(() => {});
          }} />}
            {reminderError && <Notice message="기기에 알림을 예약하지 못했어요" action="다시 예약" onPress={() => setReminderAttempt(n => n + 1)} />}
          </NoticeStack>}
      </View>
    </GameContext.Provider>;
}
