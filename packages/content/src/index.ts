import articlesJson from "../../../content/articles/nec-2023-articles.json";
import lessonsJson from "../../../content/lessons/lessons.json";
import questionsJson from "../../../content/questions/questions.json";
import glossaryJson from "../../../content/glossary/glossary.json";
import type { NecArticle, NecLesson, NecQuestion, GlossaryTerm } from "./types";

export * from "./types";

export const articles: NecArticle[] = articlesJson;
export const lessons: NecLesson[] = lessonsJson;
export const questions: NecQuestion[] = questionsJson;
export const glossary: GlossaryTerm[] = glossaryJson;
