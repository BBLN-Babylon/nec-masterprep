export interface NecArticle {
  article: string;
  title: string;
  chapter: number;
  examWeight: string;
  summary: string;
  keyNumbers: { label: string; value: string }[];
}

export interface NecLesson {
  id: string;
  number: number;
  title: string;
  articles: string[];
  essentials: string[];
  examTrap: string;
  workedExample: string;
}

export interface NecQuestion {
  id: string;
  moduleId: string;
  article: string;
  prompt: string;
  choices: string[];
  answerIndex: number;
  typedAnswer: string;
  citation: string;
  explanation: string;
}

export interface GlossaryTerm {
  id: string;
  term: string;
  definition: string;
  citation: string;
}
