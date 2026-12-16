// 앱 시나리오: 실제 _layout·화면·GameProvider·내장 문제 묶음으로 앱 전체를 띄우고,
// 사용자가 겪는 흐름(메뉴 이동, 한 판, 하트 소진·담기, 껐다 켜고 이어 하기, 판 끝내기, 레벨업 결과 왕복,
// 깨진 저장, 설정 유지, 퍼즐, 연속 학습)이 끝까지 정상인지 본다. 도구는 src/test-utils/app-harness.tsx.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { addDays, localDay, xpForLevel } from '../core/growth';
import { SAVE_KEY } from '../data/save';
import { answer, back, freshStorage, next, openApp, press, pressRole, restartApp, storedSave, waitForHome } from '../test-utils/app-harness';

jest.mock('../data/pack-store', () => {
  const actual = jest.requireActual('../data/pack-store');
  return { ...actual, loadPack: () => actual.loadPack({ read: async () => null, write: async () => {} }), refreshPack: async () => null };
});
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(async () => {}),
  impactAsync: jest.fn(async () => {}),
  notificationAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 's', Error: 'e', Warning: 'w' },
}));
// 레벨업 영상: 실제 플레이어 대신, 영상 칸이 붙어 있는지만 볼 수 있게 testID를 단다.
jest.mock('expo-video', () => {
  const { View } = require('react-native');
  const player = { play() {}, pause() {}, addListener: () => ({ remove() {} }) }; // 실제 훅처럼 같은 플레이어를 돌려준다
  return {
    useVideoPlayer: () => player,
    VideoView: (props: object) => <View testID="levelup-video" {...props} />,
  };
});
jest.setTimeout(60000);
afterEach(() => { jest.restoreAllMocks(); });

// 테스트 모드를 켠 저장으로 시작한다(문제마다 '정답 제출/오답 제출' 버튼이 생긴다).
const testMode = () => freshStorage(s => { s.settings.testMode = true; });

// 문제 한 판을 끝까지 푼다. answers[i]가 i번째 문제를 맞힐지 정한다(모자라면 마지막 값을 쓴다).
async function playRound(answers: boolean[]) {
  for (let i = 0; i < 30; i++) {
    if (await screen.findByText(/한 판 끝!|하트를 다 썼어요|복습 끝!|연습 끝!/, undefined, { timeout: 200 }).catch(() => null)) return;
    await screen.findByText(/정답 제출/, undefined, { timeout: 5000 });
    await answer(answers[Math.min(i, answers.length - 1)]);
    await next();
  }
  throw new Error('30문제 안에 판이 끝나지 않았어요');
}

test('처음 연 앱: 모든 메뉴 화면이 열리고 뒤로 가면 홈으로 돌아온다', async () => {
  await freshStorage();
  await openApp();
  await waitForHome();
  const menus: [string | RegExp, string][] = [
    ['기록', '내 기록'],
    ['설정', '설정'],
    [/^곳간 꾸미기/, '곳간 장식'],
    [/^낱말 도감/, '낱말 도감'],
    [/^가로세로 퍼즐/, '주제 퍼즐'],
    [/^오답노트/, '오답노트'],
  ];
  for (const [button, title] of menus) {
    await pressRole(button);
    await screen.findAllByText(title);
    await back();
    await waitForHome();
  }
  expect(screen.queryByText('문제가 생겼어요')).toBeNull();
});

test('기본 게임을 모두 맞히면 결과·낱알이 저장되고, 앱을 다시 열어도 남는다', async () => {
  await testMode();
  await openApp();
  await waitForHome();
  await pressRole(/^기본 게임/);
  await playRound([true]);
  expect(screen.getByText('한 판 끝!')).toBeTruthy();
  const saved = await storedSave();
  expect(saved.totalGrains).toBeGreaterThan(0);
  expect(saved.activeSession).toBeFalsy();
  expect(screen.getByText(`+${saved.lastOutcome!.afterGrains - saved.lastOutcome!.beforeGrains}`)).toBeTruthy();

  await restartApp();
  await waitForHome();
  expect((await storedSave()).totalGrains).toBe(saved.totalGrains);
  // 진행 중인 판이 없으니 이어 하기가 아니라 새 판, 그리고 최근 결과를 다시 볼 수 있다.
  expect(screen.getByText('10문제 · 끝까지')).toBeTruthy();
  // 껐다 켠 뒤에도 최근 결과(정답 수 포함)를 그대로 다시 볼 수 있다.
  await press('최근 결과 보기');
  await screen.findByText('한 판 끝!');
  expect(screen.getByText(`${saved.lastOutcome!.session.round.results.length} / ${saved.lastOutcome!.session.round.results.length}`)).toBeTruthy();
});

test('기본 게임은 다 틀려도 10문제를 끝까지 풀고, 틀린 문제를 담으면 오답노트에 보인다', async () => {
  await testMode();
  await openApp();
  await waitForHome();
  await pressRole(/^기본 게임/);
  await playRound([false]);
  await screen.findByText('한 판 끝!');
  const saved = await storedSave();
  expect(saved.lastOutcome?.session.round.results).toHaveLength(10);
  await press(/^틀린 문제 보기/);
  const stars = await screen.findAllByRole('button', { name: '담기' });
  expect(stars.length).toBeGreaterThan(0);
  await fireEvent.press(stars[0]);
  await waitFor(async () => {
    const st = (await storedSave()).progress.stats;
    expect(Object.values(st).filter(s => s.starred).length).toBe(1);
  });
  await pressRole('홈');
  await waitForHome();
  await pressRole(/^오답노트/);
  await screen.findByText('⭐ 담은 문제 1');
});

test('판 도중 멈추고 앱을 껐다 켜도, 이어 하기로 같은 판을 끝까지 풀 수 있다', async () => {
  await testMode();
  await openApp();
  await waitForHome();
  await pressRole(/^기본 게임/);
  await screen.findByText(/정답 제출/);
  await answer(true);
  await next();
  await screen.findByText(/정답 제출/);
  const before = await storedSave();
  expect(before.activeSession).toBeTruthy();
  const id = before.activeSession!.id;

  await restartApp();
  await waitForHome();
  expect(screen.getByText('이어 하기')).toBeTruthy();
  await pressRole(/^기본 게임/);
  // 다시 열면 멈춘 상태로 보여 주고, 같은 자리(두 번째 문제)부터 잇는다.
  await screen.findByText('잠시 멈췄어요');
  expect(screen.getByText(/^2 \/ \d+$/)).toBeTruthy();
  await press('이어서 풀기');
  await screen.findByText(/정답 제출/);
  expect((await storedSave()).activeSession!.id).toBe(id);
  await playRound([true]);
  const done = await storedSave();
  expect(done.activeSession).toBeFalsy();
  expect(done.lastOutcome!.session.id).toBe(id);
});

test('진행 중인 판을 홈에서 끝내면 이어 하기가 사라지고 낱알은 받지 않는다', async () => {
  await testMode();
  await openApp();
  await waitForHome();
  await pressRole(/^기본 게임/);
  await screen.findByText(/정답 제출/);
  await answer(true);
  await next();
  await screen.findByText(/정답 제출/);
  await press('잠시 멈추기');
  // 멈춤 확인 창에서 '멈추고 홈으로'를 고른 것처럼, 그리고 끝내기 확인 창에서 '이 판 끝내기'를 고른 것처럼 누른다.
  const pick = (text: string) => jest.spyOn(Alert, 'alert').mockImplementationOnce((_t, _m, buttons) => {
    buttons?.find(b => b.text === text)?.onPress?.();
  });
  await restartApp();
  await waitForHome();
  expect(screen.getByText('이어 하기')).toBeTruthy();
  pick('이 판 끝내기');
  await press('진행 중인 판 끝내기');
  await screen.findByText('10문제 · 끝까지');
  const saved = await storedSave();
  expect(saved.activeSession).toBeFalsy();
  expect(saved.totalGrains).toBe(0);
});

test('레벨이 오른 결과에서 곳간 꾸미기에 다녀오면 영상 대신 그림이 남는다', async () => {
  await freshStorage(s => {
    s.settings.testMode = true;
    s.totalGrains = xpForLevel(2) - 1; // 한 문제만 맞혀도 레벨이 오른다
    s.decorations.unlocked = ['leaf-flag'];
  });
  await openApp();
  await waitForHome();
  await pressRole(/^기본 게임/);
  await playRound([true]);
  await screen.findByText(/^레벨 업! Lv\.\d+$/);
  expect(screen.getByTestId('levelup-video')).toBeTruthy();
  await press(/곳간 꾸미기 · 장식|곳간에 놓으러 가기/);
  await screen.findByText('곳간 장식');
  await back();
  await screen.findByText(/^레벨 업! Lv\.\d+$/);
  expect(screen.queryByTestId('levelup-video')).toBeNull();
});

test('기록이 깨져 있으면 안내를 보이고, 원문을 보관한 채 새로 시작할 수 있다', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem(SAVE_KEY, '{깨진 기록');
  await openApp();
  await screen.findByText(/기록이 손상되어 읽을 수 없어/);
  await press('새로 시작하기');
  await waitForHome();
  const keys = await AsyncStorage.getAllKeys();
  const backup = keys.find(k => k.startsWith(`${SAVE_KEY}.broken.`));
  expect(backup).toBeTruthy();
  expect(await AsyncStorage.getItem(backup!)).toBe('{깨진 기록');
});

test('설정에서 바꾼 값은 앱을 다시 열어도 그대로다', async () => {
  await freshStorage();
  await openApp();
  await waitForHome();
  await pressRole('설정');
  const haptics = await screen.findByLabelText('진동');
  const was = haptics.props.value;
  await fireEvent(haptics, 'valueChange', !was);
  await waitFor(async () => expect((await storedSave()).settings.haptics).toBe(!was));
  await restartApp();
  await waitForHome();
  await pressRole('설정');
  expect((await screen.findByLabelText('진동')).props.value).toBe(!was);
});

test('주제 퍼즐을 열어 화면이 뜨고, 뒤로 가면 목록으로 돌아온다', async () => {
  await freshStorage();
  await openApp();
  await waitForHome();
  await pressRole(/^가로세로 퍼즐/);
  const starts = await screen.findAllByText('시작 ›');
  await fireEvent.press(starts[0]);
  await waitFor(() => expect(screen.queryAllByText('퍼즐을 찾을 수 없어요')).toHaveLength(0));
  await screen.findAllByText(/^가로|세로/);
  await back();
  await screen.findAllByText('주제 퍼즐');
  expect(screen.queryByText('문제가 생겼어요')).toBeNull();
});

test('어제 학습했다면 오늘 한 판으로 연속 학습이 2일이 되고, 하루를 건너뛰면 처음부터 센다', async () => {
  const today = localDay(new Date());
  // 날짜를 가짜로 멈추면 앱 안의 시간 흐름이 멈춰 버린다. 대신 '어제 한 판 했다'는 기록을 기기에 남겨 둔다.
  await freshStorage(s => { s.settings.testMode = true; s.streak = { ...s.streak, lastDay: addDays(today, -1), days: 1 }; });
  await openApp();
  await waitForHome();
  await screen.findByText('🔥 1일 연속');
  await pressRole(/^기본 게임/);
  await playRound([true]);
  await pressRole('홈');
  await screen.findByText('🔥 2일 연속');
  await restartApp();
  await screen.findByText('🔥 2일 연속');

  await freshStorage(s => { s.settings.testMode = true; s.streak = { ...s.streak, lastDay: addDays(today, -3), days: 5 }; });
  await restartApp();
  await screen.findByText('오늘 첫 학습을 시작해요');
  await pressRole(/^기본 게임/);
  await playRound([true]);
  await pressRole('홈');
  await screen.findByText('🔥 1일 연속');
});

test('게임 버튼을 빠르게 두 번 눌러도 판은 하나만 열리고, 홈에 돌아오면 다시 열 수 있다', async () => {
  await testMode();
  await openApp();
  await waitForHome();
  const button = await screen.findByRole('button', { name: /^기본 게임/ });
  await act(async () => { fireEvent.press(button); fireEvent.press(button); });
  await screen.findAllByText(/정답 제출/);
  expect(screen.getAllByText('정답 제출')).toHaveLength(1);
  await playRound([true]);
  await pressRole('홈');
  await waitForHome();
  await pressRole(/^기본 게임/);
  await screen.findByText(/정답 제출/);
});

test('다른 화면에 가려진 판은 멈춘다(보이지 않는 동안 시간이 흐르지 않는다)', async () => {
  await testMode();
  await openApp();
  await waitForHome();
  await pressRole(/^기본 게임/);
  await screen.findByText(/정답 제출/);
  // 판을 다시 읽으면 늘 멈춘 상태로 바뀌므로 paused 대신, 멈춤이 저장되며 오르는 revision을 본다.
  const before = (await storedSave()).activeSession!.revision;
  await act(async () => { router.push('/settings'); });
  await waitFor(async () => expect((await storedSave()).activeSession!.revision).toBeGreaterThan(before));
});
