import { describe, expect, it } from "vitest";
import { calculateExamScore } from "./db";

describe("exam grading", () => {
  it("grades a single or multiple correct choice exactly", () => {
    const result = calculateExamScore([
      { id: 1, questionType: "choice", points: 2, correctOption: "a", correctOptions: '["a"]' },
      { id: 2, questionType: "choice", points: 3, correctOption: "a", correctOptions: '["a","c"]' },
    ], { "1": "a", "2": ["c", "a"] });
    expect(result).toEqual({ score: 5, total: 5, hasEssay: false });
  });

  it("does not auto-grade essay answers and reports them for manual review", () => {
    const result = calculateExamScore([
      { id: 10, questionType: "essay", points: 5, correctOption: "a", correctOptions: null },
      { id: 11, questionType: "choice", points: 1, correctOption: "b", correctOptions: '["b"]' },
    ], { "10": "إجابة الطالب", "11": "b" });
    expect(result).toEqual({ score: 1, total: 6, hasEssay: true });
  });
});
