import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { PlayScreen } from '../PlayScreen';
import { timeLimitMs } from '../../core/timing';
import type { AppQuestion } from '../../core/types';
import { AppState, type AppStateStatus } from 'react-native';
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: {
    Light: 'light'
  },
  NotificationFeedbackType: {
    Success: 's',
    Error: 'e'
  }
}));
const kbsChoice: AppQuestion = {
  key: 'broadcast:1',
  type: 'broadcast',
  kind: 'choice',
  prompt: '바른 말은?',
  answer: '설거지',
  explain: '',
  choices: ['설거지', '설겆이'],
  source: 'kbs',
  easy: true
};
const originalChoice: AppQuestion = {
  key: 'spelling:2',
  type: 'spelling',
  kind: 'choice',
  prompt: '맞춤법은?',
  answer: '오뚝이',
  explain: '',
  choices: ['오뚝이', '오똑이'],
  source: 'original',
  easy: true
};
const typedQ: AppQuestion = {
  key: 'meaning:3',
  type: 'meaning',
  kind: 'typed',
  prompt: '품에 껴안다',
  answer: '포옹',
  explain: '',
  hint: {
    chosung: 'ㅍㅇ',
    syllables: 2
  },
  source: 'original',
  easy: true
};
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
const advance = (ms: number) => act(async () => {
  jest.advanceTimersByTime(ms);
});

test('background_pause_keeps_fifteen_seconds_and_exposes_numeric_accessible_time', async () => {
  let changed: (state: AppStateStatus) => void = () => {};
  const previous = AppState.addEventListener;
  AppState.addEventListener = ((_type: string, listener: typeof changed) => {
    changed = listener;
    return { remove: () => {} };
  }) as typeof AppState.addEventListener;
  try {
    await render(<PlayScreen questions={[typedQ, originalChoice]} onFinish={jest.fn()} />);
    await advance(5000);
    await act(async () => changed('background'));
    await advance(1800000);
    await act(async () => changed('active'));
    await fireEvent.press(screen.getByText('이어서 풀기'));
    expect(screen.getByRole('progressbar').props.accessibilityValue.text).toBe('15초 남음');
  } finally {
    AppState.addEventListener = previous;
  }
});
test('문제 화면에 방송 이름을 표시하지 않는다', async () => {
  await render(<PlayScreen questions={[kbsChoice, originalChoice]} onFinish={jest.fn()} />);
  expect(screen.queryByText(/KBS|우리말 겨루기|방송/)).toBeNull();
});
test('오답 3번이면 판이 끝난다', async () => {
  const onFinish = jest.fn();
  const qs = [originalChoice, {
    ...originalChoice,
    key: 'spelling:4'
  }, {
    ...originalChoice,
    key: 'spelling:5'
  }, {
    ...originalChoice,
    key: 'spelling:6'
  }];
  await render(<PlayScreen questions={qs} onFinish={onFinish} hearts={3} />);
  for (let i = 0; i < 3; i++) {
    await fireEvent.press(screen.getByText('오똑이'));
    await fireEvent.press(screen.getByText('다음 문제'));
  }
  expect(onFinish).toHaveBeenCalledTimes(1);
  const round = onFinish.mock.calls[0][0];
  expect(round.hearts).toBe(0);
  expect(round.results).toHaveLength(3);
});
test('제한 시간이 지나면 하트가 하나 줄어든다', async () => {
  await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} hearts={3} />);
  expect(screen.getAllByLabelText('남은 하트')).toHaveLength(3);
  await advance(timeLimitMs(originalChoice) + 200);
  expect(screen.getAllByLabelText('남은 하트')).toHaveLength(2);
  expect(screen.getByText('시간 초과')).toBeTruthy();
});
test('입력형에서 빈 답을 내면 다음 문제로 넘어가지 않는다', async () => {
  await render(<PlayScreen questions={[typedQ, originalChoice]} onFinish={jest.fn()} />);
  expect(screen.getByText('ㅍㅇ')).toBeTruthy();
  await fireEvent(screen.getByLabelText('답 입력'), 'submitEditing');
  await advance(1300);
  expect(screen.getByText('품에 껴안다')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('답 입력'), '포옹');
  await fireEvent(screen.getByLabelText('답 입력'), 'submitEditing');
  expect(screen.getByText('정답!')).toBeTruthy();
});
test('소제목이 있는 문제는 소제목(무엇을 고르는지)을 함께 보여 준다', async () => {
  await render(<PlayScreen questions={[{
    ...kbsChoice,
    label: '한 단어 찾기(바른 말 고르기)'
  }, originalChoice]} onFinish={jest.fn()} />);
  expect(screen.getByText('종합 문제 · 한 단어 찾기(바른 말 고르기)')).toBeTruthy();
});
test('틀리면 자동으로 넘기지 않고, 해설을 끝까지 보여 준 뒤 눌러야 넘어간다', async () => {
  const longExplain = '해설 '.repeat(200);
  await render(<PlayScreen questions={[{
    ...originalChoice,
    explain: longExplain
  }, kbsChoice]} onFinish={jest.fn()} />);
  await fireEvent.press(screen.getByText('오똑이'));
  await advance(10_000);
  expect(screen.getByText('아쉬워요')).toBeTruthy();
  await fireEvent.press(screen.getByText('해설 더 보기'));
  expect(screen.getByText(longExplain).props.numberOfLines).toBeUndefined();
  await fireEvent.press(screen.getByText('다음 문제'));
  expect(screen.getByText('바른 말은?')).toBeTruthy();
});
test('자동 진행을 켜면 정답은 3초 뒤 넘어간다', async () => {
  await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} autoAdvanceCorrect />);
  await fireEvent.press(screen.getByText('오뚝이'));
  await advance(3100);
  expect(screen.getByText('바른 말은?')).toBeTruthy();
});
test('오늘의 문제: 하트를 숨기고 세 번 틀려도 끝까지 푼다', async () => {
  const onFinish = jest.fn();
  const qs = [1, 2, 3, 4, 5].map(n => ({
    ...originalChoice,
    key: `spelling:${n}`
  }));
  await render(<PlayScreen questions={qs} onFinish={onFinish} hearts={5} showHearts={false} />);
  expect(screen.queryAllByLabelText('남은 하트')).toHaveLength(0);
  for (let i = 0; i < 4; i++) {
    await fireEvent.press(screen.getByText('오똑이'));
    await fireEvent.press(screen.getByText('다음 문제'));
  }
  expect(onFinish).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('오뚝이'));
  await fireEvent.press(screen.getByText('다음 문제'));
  expect(onFinish).toHaveBeenCalledTimes(1);
  expect(onFinish.mock.calls[0][0].results).toHaveLength(5);
});
describe('모르겠어요', () => {
  test('누르면 하트가 줄고 정답과 모르겠어요가 보인다', async () => {
    await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} hearts={3} />);
    await fireEvent.press(screen.getByText('모르겠어요'));
    expect(screen.getAllByLabelText('남은 하트')).toHaveLength(2);
    expect(screen.getByText('정답: 오뚝이')).toBeTruthy();
    expect(screen.getByText('다음 문제')).toBeTruthy();
    expect(screen.getByText('모르겠어요')).toBeTruthy(); // 판정 문구
  });
  test('두 번 눌러도 결과는 하나', async () => {
    const onFinish = jest.fn();
    await render(<PlayScreen questions={[originalChoice]} onFinish={onFinish} hearts={3} />);
    const btn = screen.getByText('모르겠어요');
    await fireEvent.press(btn);
    await fireEvent.press(btn);
    await fireEvent.press(screen.getByText('다음 문제'));
    expect(onFinish).toHaveBeenCalledTimes(1);
    const round = onFinish.mock.calls[0][0];
    expect(round.results).toHaveLength(1);
    expect(round.results[0]).toMatchObject({
      gaveUp: true,
      correct: false
    });
    expect(round.hearts).toBe(2);
  });
  test('입력형에도 있다', async () => {
    await render(<PlayScreen questions={[typedQ]} onFinish={jest.fn()} />);
    expect(screen.getByText('모르겠어요')).toBeTruthy();
  });
});
describe('⭐ 담기', () => {
  test('별을 누르면 onToggleStar(key)가 불리고 다음 문제로 넘어가지 않는다', async () => {
    const onToggleStar = jest.fn();
    await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} starred={() => false} onToggleStar={onToggleStar} />);
    expect(screen.queryByLabelText('담기')).toBeNull(); // 문제 푸는 중에는 없음
    await fireEvent.press(screen.getByText('오똑이'));
    await fireEvent.press(screen.getByLabelText('담기'));
    expect(onToggleStar).toHaveBeenCalledWith('spelling:2');
    expect(screen.getByText('다음 문제')).toBeTruthy();
  });
  test('담긴 문제는 담기 취소로 보인다', async () => {
    await render(<PlayScreen questions={[originalChoice]} onFinish={jest.fn()} starred={() => true} onToggleStar={jest.fn()} />);
    await fireEvent.press(screen.getByText('오똑이'));
    expect(screen.getByLabelText('담기 취소')).toBeTruthy();
  });
  test('onToggleStar가 없으면 별이 없다', async () => {
    await render(<PlayScreen questions={[originalChoice]} onFinish={jest.fn()} />);
    await fireEvent.press(screen.getByText('오똑이'));
    expect(screen.queryByLabelText('담기')).toBeNull();
  });
});
test('해설 화면의 "문제가 이상해요"는 그 문제로 신고를 부르고, 판은 넘어가지 않는다', async () => {
  const onReport = jest.fn();
  await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} onReport={onReport} />);
  expect(screen.queryByText('문제가 이상해요')).toBeNull();
  await fireEvent.press(screen.getByText('오똑이'));
  await fireEvent.press(screen.getByText('문제가 이상해요'));
  expect(onReport).toHaveBeenCalledWith(expect.objectContaining({
    key: 'spelling:2'
  }));
  expect(screen.getByText('맞춤법은?')).toBeTruthy();
});
test('신고 기능을 넘기지 않으면 신고 버튼이 없다', async () => {
  await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} />);
  await fireEvent.press(screen.getByText('오똑이'));
  expect(screen.queryByText('문제가 이상해요')).toBeNull();
});
describe('오답 때 보기 다시 보기', () => {
  test('보기 문제를 틀리면 보기를 다시 보여 주고 고른 답과 정답을 표시한다', async () => {
    await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} />);
    await fireEvent.press(screen.getByText('오똑이'));
    expect(screen.getByLabelText('오똑이 · 내가 고른 답')).toBeTruthy();
    expect(screen.getByLabelText('오뚝이 · 정답')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('오뚝이 · 정답'));
    expect(screen.getByText('다음 문제')).toBeTruthy(); // 눌러도 아무 일 없다
  });
  test('시간 초과면 정답만 표시한다', async () => {
    await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} />);
    await advance(timeLimitMs(originalChoice) + 200);
    expect(screen.getByLabelText('오뚝이 · 정답')).toBeTruthy();
    expect(screen.queryByLabelText(/내가 고른 답$/)).toBeNull();
  });
  test('맞히면 보기 목록을 다시 보여 주지 않는다', async () => {
    await render(<PlayScreen questions={[originalChoice, kbsChoice]} onFinish={jest.fn()} />);
    await fireEvent.press(screen.getByText('오뚝이'));
    expect(screen.queryByLabelText('오뚝이 · 정답')).toBeNull();
  });
  test('고른 답의 앞뒤 공백은 무시하고 찾는다', async () => {
    const { ChoiceReview } = require('../answers');
    await render(<ChoiceReview choices={['오뚝이', '오똑이']} answer="오뚝이" picked=" 오똑이 " />);
    expect(screen.getByLabelText('오똑이 · 내가 고른 답')).toBeTruthy();
  });
  test('띄어쓰기만 다른 보기에서도 정답과 고른 답을 하나씩만 표시한다', async () => {
    const choices = ['읽을수도 있다.', '읽을 수도 있다.', '읽을 수 도 있다.', '읽을수 도 있다.'];
    const spacingChoice: AppQuestion = { ...originalChoice, key: 'usage:spacing', type: 'usage', answer: choices[1], choices };
    await render(<PlayScreen questions={[spacingChoice, kbsChoice]} onFinish={jest.fn()} />);
    await fireEvent.press(screen.getAllByRole('button').find(b => within(b).queryByText(choices[0]))!);
    expect(screen.getAllByLabelText(/ · 정답$/)).toHaveLength(1);
    expect(screen.getByLabelText(`${choices[1]} · 정답`)).toBeTruthy();
    expect(screen.getAllByLabelText(/ · 내가 고른 답$/)).toHaveLength(1);
    expect(screen.getByLabelText(`${choices[0]} · 내가 고른 답`)).toBeTruthy();
  });
});
describe('단계 겨루기 화면', () => {
  const { createSession, policyFor, reduceSession } = require('../../core/session');
  const lap = ['chosung', 'meaning', 'spelling', 'proverb', 'spacing'];
  const types = [...lap, ...lap.flatMap(t => [t, t]), ...lap];
  const qs: AppQuestion[] = types.map((type, i) => ({ ...typedQ, key: `${type}:${i}`, type: type as AppQuestion['type'], answer: `답${i}` }));
  const at = (mode: 'stages' | 'normal', index: number) => {
    let s = createSession(qs, { mode, day: '2026-12-13', packVersion: 'p', rulesVersion: '1' }, Date.now(), 's', policyFor(mode));
    for (let i = 0; i < index; i++) s = reduceSession(reduceSession(s, { kind: 'answer', input: `답${i}`, answeredAt: Date.now() }), { kind: 'next' });
    return s;
  };
  test('단계 겨루기 문제 화면에 단계 띠와 남은 기회를 보인다', async () => {
    await render(<PlayScreen questions={qs} initialSession={at('stages', 9)} onFinish={jest.fn()} />);
    expect(screen.getByText('8단계 · 맞춤법')).toBeTruthy();
    expect(screen.getByLabelText('남은 기회 3번')).toBeTruthy();
    await fireEvent.press(screen.getByText('모르겠어요'));
    expect(screen.getByLabelText('남은 기회 2번')).toBeTruthy();
  });
  test("기본 게임은 하트 대신 '기본 게임'을 보인다", async () => {
    await render(<PlayScreen questions={qs} initialSession={at('normal', 0)} onFinish={jest.fn()} />);
    expect(screen.queryAllByLabelText('남은 하트')).toHaveLength(0);
    expect(screen.getByText('기본 게임')).toBeTruthy();
  });
});
const spacingQ: AppQuestion = {
  key: 'spacing:1',
  type: 'spacing',
  kind: 'spacing',
  prompt: '바르게 띄어 쓰세요',
  answer: '가 나다',
  answers: ['가 나다'],
  syllables: ['가', '나', '다'],
  explain: '',
  source: 'original',
  easy: true
};
test('띄어쓰기를 틀리면 내 답과 정답을 나란히 보여 준다', async () => {
  await render(<PlayScreen questions={[spacingQ, originalChoice]} onFinish={jest.fn()} />);
  await fireEvent.press(screen.getByLabelText('2번째 글자 뒤 띄우기'));
  await fireEvent.press(screen.getByText('확인'));
  expect(screen.getByLabelText('내 답: 가나 다')).toBeTruthy();
  expect(screen.getByLabelText('정답: 가 나다')).toBeTruthy();
  expect(screen.queryByText('정답: 가 나다')).toBeNull(); // 아래 칸에 정답을 되풀이하지 않는다
});
test('띄어쓰기에서 모르겠어요를 누르면 비교 없이 정답만 보여 준다', async () => {
  await render(<PlayScreen questions={[spacingQ, originalChoice]} onFinish={jest.fn()} />);
  await fireEvent.press(screen.getByText('모르겠어요'));
  expect(screen.queryByLabelText(/^내 답/)).toBeNull();
  expect(screen.getByText('정답: 가 나다')).toBeTruthy();
});
