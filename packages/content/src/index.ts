import articlesJson from "../../../content/articles/nec-2023-articles.json";
import lessonsJson from "../../../content/lessons/lessons.json";
import questionsJson from "../../../content/questions/questions.json";
import glossaryJson from "../../../content/glossary/glossary.json";
import referenceJson from "../../../content/reference/reference.json";
import type {
  NecArticle,
  NecLesson,
  NecQuestion,
  GlossaryTerm,
  ReferenceData,
} from "./types";

export * from "./types";
export * from "./refs";
export * from "./search";

export const articles: NecArticle[] = articlesJson;
export const lessons: NecLesson[] = lessonsJson;
export const questions: NecQuestion[] = questionsJson as NecQuestion[];
export const glossary: GlossaryTerm[] = glossaryJson;
export const reference: ReferenceData = referenceJson;
