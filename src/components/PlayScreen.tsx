import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TYPE_LABELS } from '../core/labels';
import type { Round } from '../core/round';
import { createSession, policyFor, type SessionSnapshot } from '../core/session';
import { correctInput, wrongInput } from '../core/testmode';
import { timeLimitMs } from '../core/timing';
import type { AnswerInput, AppQuestion } from '../core/types';
import { usePlaySession } from '../state/usePlaySession';
import { useRevealAnswer } from '../ui/keyboard';
import { C, pageColumn, paperCard, R, T } from '../ui/theme';
import { ChoiceAnswer, ChoiceReview, SpacingAnswer, SpacingReview, TypedAnswer } from './answers';
import { stageOf } from '../core/stages';
import { Hearts, TimerBar } from './bits';
import { QuizFeedback } from './QuizFeedback';
import { spacingGaps } from '../core/grading';
import { compareSpacing, spacingFeedback } from '../core/spacing-feedback';
import { recordExperienceEvent } from '../data/experience-events';
type Props = {
  questions: AppQuestion[];
  onFinish(round: Round): void | Promise<void>;
  initialSession?: SessionSnapshot;
  onCheckpoint?(s: SessionSnapshot): Promise<SessionSnapshot | void>;
  onExit?(): void;
  focused?: boolean; // 다른 화면에 가려지면 false. 보이지 않는 동안 시간이 흐르지 않게 멈춘다
  haptics?: boolean;
  testMode?: boolean;
  hearts?: number;
  showHearts?: boolean;
  autoAdvanceCorrect?: boolean;
  starred?(key: string): boolean;
  onToggleStar?(key: string): void;
  onReport?(q: AppQuestion): void;
};
export function PlayScreen({
  questions,
  onFinish,
  initialSession,
  onCheckpoint,
  onExit,
  focused = true,
  haptics = true,
  testMode = false,
  hearts,
  showHearts = true,
  autoAdvanceCorrect = false,
  starred,
  onToggleStar,
  onReport
}: Props) {
  const [initial] = useState(() => initialSession ?? createSession(questions, {
    mode: showHearts ? 'normal' : 'challenge',
    day: '2000-01-01',
    packVersion: 'local',
    rulesVersion: '1'
  }, Date.now(), 'local', {
    ...policyFor(showHearts ? 'normal' : 'challenge', {
      autoAdvanceCorrect
    }),
    ...(hearts === undefined ? {} : {
      hearts
    })
  }));
  const control = usePlaySession(initial, onCheckpoint);
  const {
      session,
      dispatch,
      saveStatus
    } = control,
    {
      round,
      phase
    } = session;
  const finished = useRef(false),
    lastHaptic = useRef(initial.round.results.length);
  const [finishError, setFinishError] = useState(false);
  const qIndex = phase === 'question' ? round.index : Math.max(0, round.index - 1);
  const q = round.questions[qIndex];
  const mode = session.context.mode;
  const last = round.results.at(-1);
  const wrongPositions = q?.kind === 'spacing' && last && phase === 'retry' ? spacingFeedback(spacingGaps(last.userAnswer).gaps, q.answers ?? [q.answer]).wrongIndices : [];
  const comparison = q?.kind === 'spacing' && last && !last.correct && (phase === 'feedback' || phase === 'ready-to-finish') ? compareSpacing(last.userAnswer, q.answers ?? [q.answer]) : null;
  useEffect(() => {
    if (round.results.length > lastHaptic.current) {
      lastHaptic.current = round.results.length;
      if (haptics) void Haptics.notificationAsync(last?.correct ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  }, [round.results.length, haptics, last?.correct]);
  useEffect(() => {
    if (phase === 'ready-to-finish' && saveStatus === 'saved' && !session.paused && !finished.current && !finishError) {
      finished.current = true;
      Promise.resolve(onFinish(round)).catch(() => {
        finished.current = false;
        setFinishError(true);
      });
    }
  }, [phase, saveStatus, session.paused, onFinish, round, finishError]);
  useEffect(() => {
    if (!focused) dispatch({
      kind: 'pause'
    });
  }, [focused, dispatch]);
  const { scrollRef, onScrollLayout, onAnswerLayout, onInputLayout } = useRevealAnswer();
  // 저장이 안 되면(저장 공간 부족 등) 알리고, 다시 저장하거나 그냥 나갈 수 있게 한다.
  const saveAndExit = useCallback(() => {
    control.pauseAndSave().then(() => onExit?.(), () => Alert.alert('아직 저장하지 못했어요', '지금 나가면 마지막으로 저장한 곳부터 이어 풀어요. 휴대폰 저장 공간을 확인해 주세요.', [{
      text: '머무르기',
      style: 'cancel'
    }, {
      text: '저장하지 않고 나가기',
      onPress: () => onExit?.()
    }, {
      text: '다시 저장',
      onPress: () => saveAndExit()
    }], {
      cancelable: false
    }));
  }, [control.pauseAndSave, onExit]);
  const exit = useCallback(() => {
    dispatch({
      kind: 'pause'
    });
    Alert.alert('잠시 멈출까요?', '저장한 곳에서 이어 풀 수 있어요.', [{
      text: '계속 풀기',
      style: 'cancel',
      onPress: () => dispatch({
        kind: 'resume'
      })
    }, {
      text: '멈추고 홈으로',
      onPress: saveAndExit
    }], {
      cancelable: false
    });
  }, [dispatch, saveAndExit]);
  useEffect(() => {
    if (!onExit) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      exit();
      return true;
    });
    return () => sub.remove();
  }, [onExit, exit]);
  const cancel = () => dispatch({
    kind: 'cancelAutoAdvance'
  });
  const submit = (input: AnswerInput) => dispatch({
    kind: 'answer',
    input,
    answeredAt: Date.now()
  });
  if (!q) return null;
  return <KeyboardAvoidingView behavior="padding" testID="keyboard-area" style={s.area}><View style={s.screen}>
    <View style={s.top}>
      {mode === 'stages' && round.hearts !== null ? <Text style={s.chances} accessibilityLabel={`남은 기회 ${round.hearts}번`}>{'●'.repeat(round.hearts)}{'○'.repeat(Math.max(0, (session.policy.hearts ?? 0) - round.hearts))}</Text> : showHearts && round.hearts !== null ? <Hearts hearts={round.hearts} /> : <Text style={s.progress}>{mode === 'challenge' ? '오늘의 문제' : mode === 'normal' ? '기본 게임' : '차근차근 학습'}</Text>}
      <Text style={s.progress}>{Math.min(round.index + (phase === 'question' ? 1 : 0), questions.length)} / {questions.length}</Text>
      <Text style={s.progress}>예상 낱알 {round.grains}</Text>
    </View>
    {mode === 'stages' && <Text style={[s.stage, (qIndex === 0 || stageOf(qIndex, questions.length) !== stageOf(qIndex - 1, questions.length)) && phase === 'question' && s.stageNew]}>{stageOf(qIndex, questions.length)}단계 · {TYPE_LABELS[q.type]}</Text>}
    {session.policy.timed && phase === 'question' && !session.paused && <><TimerBar ratio={Math.max(0, 1 - session.questionElapsedMs / timeLimitMs(q))} remainingSeconds={Math.ceil(Math.max(0,timeLimitMs(q)-session.questionElapsedMs)/1000)} /><Text accessibilityLiveRegion="none" style={s.time}>{Math.ceil(Math.max(0, timeLimitMs(q) - session.questionElapsedMs) / 1000)}초 남음</Text></>}
    {onExit && <Pressable accessibilityRole="button" onPress={exit} style={s.small}><Text style={s.link}>잠시 멈추기</Text></Pressable>}
    {saveStatus === 'error' && <View accessibilityRole="alert" style={s.notice}><Text>저장하지 못했어요</Text><Pressable accessibilityRole="button" onPress={() => {
        void control.retrySave().catch(() => {});
      }}><Text style={s.link}>다시 저장</Text></Pressable></View>}
    {finishError && <View accessibilityRole="alert" style={s.notice}><Text>결과를 저장하지 못했어요</Text><Pressable onPress={() => setFinishError(false)} accessibilityRole="button"><Text>다시 시도</Text></Pressable></View>}
    {session.paused ? <View style={s.paused}><Text style={s.prompt}>잠시 멈췄어요</Text><Text>입력과 남은 시간을 이어갈 수 있어요.</Text><Pressable accessibilityRole="button" onPress={() => dispatch({
        kind: 'resume'
      })} style={s.button}><Text style={s.buttonText}>이어서 풀기</Text></Pressable></View> : <ScrollView ref={scrollRef} onLayout={onScrollLayout} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
      {round.streak>=3&&phase==='question'&&<Text style={s.link}>🔥 {round.streak}연속 정답</Text>}
      <Text style={s.link}>{TYPE_LABELS[q.type]}{q.label ? ` · ${q.label}` : ''}</Text>
      <View style={s.card}><Text style={s.prompt}>{q.prompt}</Text></View>
      {!!wrongPositions.length && <View style={s.notice}><Text>틀린 자리: {wrongPositions.map(i => `${i + 1}번째 글자 뒤`).join(', ')}</Text><Text>표시한 자리의 띄어쓰기를 다시 확인해 보세요.</Text></View>}
      {testMode && phase === 'question' && <View style={s.notice}><Text>테스트 · 정답: {q.answer}</Text>
        <Pressable onPress={() => submit(correctInput(q))}><Text>정답 제출</Text></Pressable><Pressable onPress={() => submit(wrongInput(q))}><Text>오답 제출</Text></Pressable>
        <Pressable onPress={() => dispatch({
          kind: 'tick',
          deltaMs: timeLimitMs(q) + 1,
          answeredAt: Date.now()
        })}><Text>시간 초과로 넘기기</Text></Pressable></View>}
      {(phase === 'question' || phase === 'retry') && <View key={`${q.key}-${phase}`} onLayout={q.kind === 'typed' ? onAnswerLayout : undefined}>
        {phase === 'retry' && <Text style={s.prompt}>아쉬워요. 한 번 더 생각해 볼까요?</Text>}
        {q.kind === 'choice' && <ChoiceAnswer choices={q.choices ?? []} disabled={saveStatus === 'error'} onPick={input => phase === 'retry' ? dispatch({
          kind: 'retry',
          input
        }) : submit(input)} />}
        {q.kind === 'typed' && <View onLayout={onInputLayout}><TypedAnswer chosung={q.hint?.chosung} value={typeof session.draft === 'string' ? session.draft : ''} onChange={input => dispatch({
          kind: 'draft',
          input
        })} disabled={saveStatus === 'error'} onSubmit={input => phase === 'retry' ? dispatch({
          kind: 'retry',
          input
        }) : submit(input)} /></View>}
        {q.kind === 'spacing' && <SpacingAnswer syllables={q.syllables ?? []} value={Array.isArray(session.draft) ? session.draft : undefined} onChange={input => dispatch({
          kind: 'draft',
          input
        })} disabled={saveStatus === 'error'} onSubmit={input => phase === 'retry' ? dispatch({
          kind: 'retry',
          input
        }) : submit(input)} />}
        <Pressable style={s.small} disabled={saveStatus !== 'saved'} accessibilityRole="button" onPress={() => phase === 'retry' ? dispatch({
          kind: 'reveal'
        }) : dispatch({
          kind: 'giveup',
          answeredAt: Date.now()
        })}><Text style={s.link}>{phase === 'retry' ? '정답 보기' : '모르겠어요'}</Text></Pressable>
      </View>}
      {(phase === 'feedback' || phase === 'ready-to-finish') && last && q.kind === 'choice' && !last.correct && <ChoiceReview choices={q.choices ?? []} answer={q.answer} picked={last.timedOut || last.gaveUp ? null : last.userAnswer} />}
      {comparison && last && <SpacingReview userAnswer={last.userAnswer} comparison={comparison} />}
      {(phase === 'feedback' || phase === 'ready-to-finish') && last && <QuizFeedback key={q.key} hideAnswer={comparison?.text === q.answer} question={q} result={last} retryCorrect={session.retryCorrect} disabled={saveStatus !== 'saved' || phase === 'ready-to-finish'} onNext={() => dispatch({
        kind: 'next'
      })} onExpand={() => {
        cancel();
        void recordExperienceEvent({
          id: `${session.id}:expanded:${round.index}`,
          at: Date.now(),
          kind: 'feedback_expanded',
          sessionId: session.id,
          index: round.index - 1
        }).catch(() => {});
      }} starred={starred?.(q.key)} onToggleStar={onToggleStar ? () => {
        cancel();
        onToggleStar(q.key);
      } : undefined} onReport={onReport ? () => {
        cancel();
        onReport(q);
      } : undefined} />}
      {saveStatus === 'saving' && <Text style={s.time}>저장 중…</Text>}
    </ScrollView>}
  </View></KeyboardAvoidingView>;
}
const s = StyleSheet.create({
  area: {
    flex: 1,
    backgroundColor: C.bg
  },
  screen: {
    ...pageColumn,
    flex: 1,
    backgroundColor: C.bg,
    padding: 18
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8
  },
  progress: {
    ...T.num,
    fontSize: 14,
    color: C.sub
  },
  chances: {
    fontSize: 16,
    letterSpacing: 2,
    color: C.accent
  },
  stage: {
    alignSelf: 'center',
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: R.pill,
    backgroundColor: C.grainSoft,
    color: C.ink,
    fontSize: 15,
    fontWeight: '800'
  },
  stageNew: {
    backgroundColor: C.accent,
    color: C.paper
  },
  time: {
    fontSize: 12,
    color: C.sub,
    textAlign: 'right',
    marginTop: 4
  },
  body: {
    paddingVertical: 16,
    gap: 16
  },
  card: {
    ...paperCard,
    padding: 22
  },
  prompt: {
    fontSize: 20,
    lineHeight: 31,
    color: C.ink,
    fontWeight: '600'
  },
  link: {
    fontSize: 14,
    color: C.accent,
    fontWeight: '700'
  },
  small: {
    paddingVertical: 12,
    alignSelf: 'center'
  },
  notice: {
    padding: 16,
    gap: 10,
    backgroundColor: C.grainSoft,
    borderRadius: R.card
  },
  paused: {
    flex: 1,
    justifyContent: 'center',
    gap: 20
  },
  button: {
    backgroundColor: C.ink,
    padding: 18,
    borderRadius: R.button,
    alignItems: 'center'
  },
  buttonText: {
    color: C.grainLight,
    fontSize: 18,
    fontWeight: '800'
  }
});
