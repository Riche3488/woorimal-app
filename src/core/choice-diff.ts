// 보기가 거의 같은 문장일 때 서로 다른 부분만 찾는다(화면에서 밑줄로 표시).
// 모든 보기에서 같은 자리를 표시하므로 어느 것이 정답인지는 드러나지 않는다.
export type ChoicePart = { text: string; differs: boolean };

const hasLetter = (word: string) => /[\p{L}\p{N}]/u.test(word);

function toParts(words: string[], marks: boolean[]): ChoicePart[] {
  const parts: ChoicePart[] = [];
  words.forEach((word, i) => {
    const last = parts.at(-1);
    if (last && last.differs === marks[i]) last.text += ` ${word}`;
    else if (!last) parts.push({ text: word, differs: marks[i] });
    // 사이 띄움은 밑줄이 없는 쪽에 붙인다.
    else if (last.differs) parts.push({ text: ` ${word}`, differs: false });
    else { last.text += ' '; parts.push({ text: word, differs: true }); }
  });
  return parts;
}

// 글자는 모두 같고 띄어쓰기만 다른 보기: 띄움이 갈리는 자리의 양옆 말을 표시한다.
function spacingMarks(sentences: string[][]): boolean[][] {
  const ends = sentences.map(words => {
    let n = 0;
    return words.map(w => (n += w.length));
  });
  const differs = (at: number) => ends.some(e => e.includes(at)) && !ends.every(e => e.includes(at));
  return sentences.map((words, s) => words.map((w, i) => {
    const end = ends[s][i];
    for (let at = end - w.length; at <= end; at++) if (differs(at)) return true;
    return false;
  }));
}

// 낱말 수가 같고 절반 이상이 같은 보기: 다른 낱말만 표시한다.
function wordMarks(sentences: string[][]): boolean[][] | null {
  const [first] = sentences;
  if (!sentences.every(words => words.length === first.length)) return null;
  const marks = first.map((_, i) => sentences.some(words => words[i] !== first[i]));
  return marks.filter(Boolean).length * 2 <= marks.length ? sentences.map(() => marks) : null;
}

// 표시할 것이 없으면(낱말 보기, 서로 다른 문장) null. 글은 바꾸지 않는다: 조각을 이으면 원래 보기다.
export function markDifferences(choices: string[]): ChoicePart[][] | null {
  if (choices.length < 2 || new Set(choices).size !== choices.length) return null;
  const sentences = choices.map(c => c.split(' '));
  const letters = sentences.map(words => words.join(''));
  const marks = letters.every(l => l === letters[0]) ? spacingMarks(sentences) : wordMarks(sentences);
  if (!marks) return null;
  // 같은 부분이 하나도 없으면 표시가 도움이 되지 않는다.
  if (!marks.every((m, s) => m.some((on, i) => !on && hasLetter(sentences[s][i])))) return null;
  return sentences.map((words, s) => toParts(words, marks[s]));
}
