// 곳간 꾸미기·낱말 도감·학습 알림 설정 화면.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import Collection from '../../app/collection';
import Words from '../../app/words';
import Settings from '../../app/settings';
import { localDay } from '../../core/growth';
import { emptyProgress, notebookCounts, type Progress } from '../../core/progress';
import type { AppPack, AppQuestion } from '../../core/types';
import { REPORT_UID_KEY } from '../../data/report';
import { defaultSave, type SaveData } from '../../data/save';
import { GameContextProvider, type Game } from '../../state/GameProvider';
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../../data/pack-store', () => ({
  loadPack: jest.fn(),
  refreshPack: jest.fn()
}));
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn()
  }
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({
    children
  }: {
    children: unknown;
  }) => children
}));
const usage: AppQuestion = {
  key: 'usage:word-32',
  type: 'usage',
  kind: 'choice',
  prompt: '‘겉돌다’를 잘못 쓴 문장은?',
  answer: '동네를 겉돌며 구경했다.',
  choices: ['기름이 물에 겉돌았다.', '동네를 겉돌며 구경했다.'],
  explain: '기름이 물에 겉돌았다.: 섞이지 않는 모습으로 바른 쓰임입니다.\n동네를 겉돌며 구경했다.: 돌아다닌다는 뜻은 쏘다니다입니다.',
  source: 'original',
  easy: true
};
const word = (n: number, answer: string): AppQuestion => ({
  key: `meaning:${n}`,
  type: 'meaning',
  kind: 'typed',
  prompt: '뜻',
  answer,
  explain: `${answer} · 명사`,
  source: 'original',
  easy: true
});
const questions = [usage, word(1, '난방기'), word(2, '가늘다')];
function game(over: Partial<SaveData> = {}, extra: Partial<Game> = {}): Game {
  const save = {
    ...defaultSave(),
    ...over
  };
  return {
    pack: {
      questions
    } as unknown as AppPack,
    save,
    counts: notebookCounts(save.progress, questions, localDay(new Date())),
    lastRound: null,
    lastMode: 'normal',
    previousSave: null,
    lastPracticeType: null,
    toggleStar: jest.fn(),
    answerCard: jest.fn(),
    updateCrossword: jest.fn(),
    makePuzzle: jest.fn(),
    updateSettings: jest.fn(),
    resetRecords: jest.fn(),
    ...extra
  };
}
const show = (el: React.ReactElement, g: Game) => render(<GameContextProvider value={g}>{el}</GameContextProvider>);
test('낱말 도감: 배운·외운 낱말을 숫자와 백분율로만 보이고 낱말 목록은 보이지 않는다', async () => {
  const stat = { seen: 3, correct: 3, lastAt: 1, needsReview: false, box: 0 as const, dueDay: null, wrong: 1 };
  const progress: Progress = { ...emptyProgress(), stats: { 'meaning:1': { ...stat, mastered: true }, 'meaning:2': stat } };
  await show(<Words />, game({ progress }));
  expect(screen.getByLabelText('배운 낱말 100%, 낱말 2개 중 2개')).toBeTruthy();
  expect(screen.getByLabelText('외운 낱말 50%, 낱말 2개 중 1개')).toBeTruthy();
  expect(screen.queryByText('난방기')).toBeNull();
  expect(screen.queryByText('가늘다')).toBeNull();
});
test('곳간 꾸미기: 장식 도감만 보인다', async () => {
  await show(<Collection />, game());
  expect(screen.getByText('곳간 꾸미기')).toBeTruthy();
  expect(screen.getByText('곳간 장식')).toBeTruthy();
  expect(screen.queryByText('낱말 도감')).toBeNull();
});
describe('학습 알림 설정', () => {
  test('켜면 권한을 묻고, 허용하면 켠다. 켜져 있으면 시각을 고른다', async () => {
    const updateSettings = jest.fn();
    await show(<Settings />, game({}, {
      updateSettings
    }));
    await fireEvent(screen.getByLabelText('학습 알림'), 'valueChange', true);
    expect(Notifications.getPermissionsAsync).toHaveBeenCalled();
    expect(updateSettings).toHaveBeenCalledWith({
      reminder: true
    });
  });
  test('권한을 거절하면 켜지 않는다', async () => {
    (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      canAskAgain: false
    });
    const updateSettings = jest.fn();
    await show(<Settings />, game({}, {
      updateSettings
    }));
    await fireEvent(screen.getByLabelText('학습 알림'), 'valueChange', true);
    expect(updateSettings).not.toHaveBeenCalled();
  });
  test('시각 고르기', async () => {
    const updateSettings = jest.fn();
    await show(<Settings />, game({
      settings: {
        ...defaultSave().settings,
        reminder: true
      }
    }, {
      updateSettings
    }));
    await fireEvent.press(screen.getByText('오전 8시'));
    expect(updateSettings).toHaveBeenCalledWith({
      reminderHour: 8
    });
  });
});
test('설정의 리뷰 남기기는 앱 안 리뷰 창이 아니라 Play 스토어 화면을 연다', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show(<Settings />, game({}));
  await fireEvent.press(screen.getByText('Play 스토어에 리뷰 남기기'));
  expect(open).toHaveBeenCalledWith(expect.stringContaining('play.google.com/store/apps/details?id=kr.co.woorimalcontest.app'));
  open.mockRestore();
});
describe('의견 보내기', () => {
  test('누르면 버전 정보를 채운 메일을 연다', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show(<Settings />, game({}));
    await fireEvent.press(screen.getByText('의견 보내기'));
    expect(open).toHaveBeenCalledTimes(1);
    const url = open.mock.calls[0][0];
    expect(url.startsWith('mailto:woorimal3488@gmail.com?')).toBe(true);
    expect(decodeURIComponent(url)).toContain('묶음 ');
    open.mockRestore();
  });
  test('메일 앱이 없으면 주소를 알려 준다', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await show(<Settings />, game({}));
    await fireEvent.press(screen.getByText('의견 보내기'));
    expect(alert).toHaveBeenCalledWith('메일 앱을 열 수 없어요', expect.stringContaining('woorimal3488@gmail.com'));
    open.mockRestore();
    alert.mockRestore();
  });
});

describe('제보 기록 삭제 요청', () => {
  beforeEach(() => AsyncStorage.clear());

  test('제보한 적이 없으면 서버에 보낸 기록이 없다고 알린다', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await show(<Settings />, game({}));
    await fireEvent.press(screen.getByText('제보 기록 삭제 요청'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('보낸 제보가 없어요', expect.stringContaining('보낸 문제 제보가 없어요')));
    alert.mockRestore();
  });

  test('제보한 적이 있으면 익명 번호를 채운 삭제 요청 메일을 연다', async () => {
    await AsyncStorage.setItem(REPORT_UID_KEY, 'anon-uid-99');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await show(<Settings />, game({}));
    await fireEvent.press(screen.getByText('제보 기록 삭제 요청'));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    expect(decodeURIComponent(open.mock.calls[0][0])).toContain('anon-uid-99');
    open.mockRestore();
  });
});
