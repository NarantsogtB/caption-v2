export interface WordToken {
  wordIndex: number;
  text: string;
  lineIndex: number;
}

export function tokenizeCaption(text: string): WordToken[][] {
  let globalIdx = 0;
  return text.split("\n").map((line, li) =>
    line
      .split(" ")
      .filter(Boolean)
      .map((word) => ({ wordIndex: globalIdx++, text: word, lineIndex: li }))
  );
}
