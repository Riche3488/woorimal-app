import type { QuestionType } from './types';

// 웹 quiz-types.mjs의 유형 이름을 따른다.
export const TYPE_LABELS: Record<QuestionType, string> = {
  meaning: '뜻 보고 낱말',
  usage: '낱말·문장 쓰임',
  spacing: '띄어쓰기',
  spelling: '맞춤법',
  proverb: '속담 빈칸',
  chosung: '첫소리',
  broadcast: '종합 문제',
};

// 설정 화면의 출처 표시. 뜻풀이는 표준국어대사전(CC BY-SA 2.0 KR)을 쓰므로 늘 밝힌다.
// 그림·영상은 AI로 만들었음을 밝힌다(법 의무는 없지만 Higgsfield 약관 5.2·5.5에 맞춤, docs/design/assets.md).
// 방송사·프로그램 이름은 앱에 보이지 않는다. 방송 문장이 든 묶음은 웹 빌드 관문(pack-check.mjs broadcast-name)이 막는다.
export const CREDIT_LINES = ['뜻풀이: 국립국어원 표준국어대사전(CC BY-SA 2.0 KR)', '그림·영상: AI 생성(Higgsfield)'];
