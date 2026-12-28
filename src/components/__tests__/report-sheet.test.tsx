import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';
import { ReportError, sendReport } from '../../data/report';
import type { AppQuestion } from '../../core/types';
import { ReportSheet } from '../ReportSheet';

jest.mock('../../data/report', () => ({ ...jest.requireActual('../../data/report'), sendReport: jest.fn() }));
const send = sendReport as jest.Mock;
const question: AppQuestion = { key: 'usage:a', type: 'usage', kind: 'choice', prompt: '바르게 적은 문장은?', answer: '가', explain: '', choices: ['가', '나'], source: 'original', easy: true };
const show = async () => {
  const onClose = jest.fn();
  await render(<ReportSheet question={question} packVersion="v1" onClose={onClose} />);
  return onClose;
};
beforeEach(() => { send.mockReset(); send.mockResolvedValue(undefined); });

test('브라우저를 열지 않고 고른 이유와 글을 그 문제로 보낸 뒤 고맙다고 알린다', async () => {
  const open = jest.spyOn(Linking, 'openURL');
  const onClose = await show();
  await fireEvent.press(screen.getByText('문제나 보기가 이상해요'));
  await fireEvent.changeText(screen.getByLabelText('자세한 내용'), '밑줄이 안 보여요');
  await fireEvent.press(screen.getByText('보내기'));
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith({ kind: 'data', message: '문제나 보기가 이상해요: 밑줄이 안 보여요', target: expect.stringContaining('[앱] usage:a · 정답 가 · 묶음 v1') });
  expect(open).not.toHaveBeenCalled();
  expect(screen.getByText('제보를 보냈어요')).toBeTruthy();
  await fireEvent.press(screen.getByText('계속 풀기'));
  expect(onClose).toHaveBeenCalled();
  open.mockRestore();
});

test('이유를 고르지 않으면 보내지 않고 알려 준다', async () => {
  await show();
  await fireEvent.press(screen.getByText('보내기'));
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByText('무엇이 이상한지 골라 주세요.')).toBeTruthy();
});

test('실패하면 적은 글을 남긴 채 이유를 알리고 다시 보낼 수 있다', async () => {
  send.mockRejectedValueOnce(new ReportError('offline'));
  await show();
  await fireEvent.press(screen.getByText('정답이 틀렸어요'));
  await fireEvent.changeText(screen.getByLabelText('자세한 내용'), '나도 맞아요');
  await fireEvent.press(screen.getByText('보내기'));
  expect(screen.getByText(/인터넷 연결을 확인/)).toBeTruthy();
  expect(screen.getByLabelText('자세한 내용').props.value).toBe('나도 맞아요');
  await fireEvent.press(screen.getByText('보내기'));
  expect(screen.getByText('제보를 보냈어요')).toBeTruthy();
});

test('연락처로 보이는 글은 한 번 더 묻고 나서 보낸다', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await show();
  await fireEvent.press(screen.getByText('정답이 틀렸어요'));
  await fireEvent.changeText(screen.getByLabelText('자세한 내용'), '010-1234-5678로 연락 주세요');
  await fireEvent.press(screen.getByText('보내기'));
  expect(send).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2]!;
  await act(async () => { buttons.find(b => b.text === '그대로 보내기')!.onPress!(); });
  expect(send).toHaveBeenCalledTimes(1);
  alert.mockRestore();
});

test('전송 안내에 도배 방지용 익명 번호 고지가 있고 개인정보처리방침을 열 수 있다', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await show();
  expect(screen.getByText(/도배 방지용 익명 번호/)).toBeTruthy();
  await fireEvent.press(screen.getByText('개인정보처리방침 보기'));
  expect(open).toHaveBeenCalledWith('https://woorimal-contest.co.kr/app/privacy.html');
  open.mockRestore();
});
