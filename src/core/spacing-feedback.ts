import type { ChoicePart } from './choice-diff';
import { gapsToSentence, spacingGaps } from './grading';
export function spacingFeedback(input: boolean[], answers: string[]): {
  target: boolean[];
  wrongIndices: number[];
} {
  const candidates = answers.map(a => spacingGaps(a).gaps).filter(g => g.length === input.length);
  const distance = (g: boolean[]) => g.reduce((sum, v, i) => sum + Number(v !== input[i]), 0);
  const target = candidates.reduce<boolean[] | null>((best, g) => !best || distance(g) < distance(best) ? g : best, null) ?? [...input];
  return {
    target,
    wrongIndices: target.flatMap((v, i) => v !== input[i] ? [i] : [])
  };
}

// 틀린 띄어쓰기를 가장 가까운 정답과 견준다. 다른 자리는 양옆 글자까지 표시하고, 거기서 띄운 곳은 ∨로 보인다.
export function compareSpacing(input: string, answers: string[]): {
  text: string;
  mine: ChoicePart[];
  answer: ChoicePart[];
} | null {
  const { syllables, gaps } = spacingGaps(input);
  const { target, wrongIndices } = spacingFeedback(gaps, answers);
  if (!wrongIndices.length) return null;
  const wrong = new Set(wrongIndices);
  const toParts = (g: boolean[]) => {
    const parts: ChoicePart[] = [];
    const add = (text: string, differs: boolean) => {
      const last = parts.at(-1);
      if (last?.differs === differs) last.text += text;
      else parts.push({ text, differs });
    };
    syllables.forEach((ch, i) => {
      add(ch, wrong.has(i - 1) || wrong.has(i));
      if (g[i]) add(wrong.has(i) ? '∨' : ' ', wrong.has(i));
    });
    return parts;
  };
  return { text: gapsToSentence(syllables, target), mine: toParts(gaps), answer: toParts(target) };
}
