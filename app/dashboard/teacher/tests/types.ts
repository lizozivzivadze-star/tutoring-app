export type TestTemplate = "type1" | "type2" | "type3" | "national";

export type TestSummary = {
  id: string;
  type: TestTemplate;
  order: number;
  title: string;
  published: boolean;
  activated: boolean;
  updatedAt: string;
  publishedAt: string | null;
  // სტატისტიკისთვის (/api/themes)
  _count?: { questions: number };
  publishedQuestionCount?: number;
};

export type ThemeRecord = {
  id: string;
  name: string;
  order: number;
  iconUpdatedAt?: string | null;
  tests: TestSummary[];
};

export type OptionDraft = {
  id?: string; // present once saved
  clientId: string; // stable key for React before it's saved
  text: string;
  isCorrect: boolean;
};

export type QuestionDraft = {
  id?: string;
  clientId: string;
  prompt: string;
  options: OptionDraft[];
};

export type PublishedSnapshot = {
  title: string;
  instruction: string | null;
  mapImageId?: string | null; // რუკის ანალიზი
  questions: {
    prompt: string;
    options: { text: string; isCorrect: boolean }[];
  }[];
};

export type TestDetail = {
  id: string;
  themeId: string;
  type: TestTemplate;
  title: string;
  instruction: string | null;
  mapImageId: string | null; // რუკის ანალიზი
  published: boolean;
  activated: boolean;
  updatedAt: string;
  publishedAt: string | null;
  publishedSnapshot: PublishedSnapshot | null;
  locked: boolean;
  questions: {
    id: string;
    prompt: string;
    options: { id: string; text: string; isCorrect: boolean }[];
  }[];
};

// "national" ტიპი UI-დან ამოღებულია (ბაზაში რჩება, მაგრამ აღარსად ჩანს)
export const TYPES: TestTemplate[] = ["type1", "type2", "type3"];
export const TYPE_LABELS: Record<TestTemplate, string> = {
  type1: "MCQ ტესტი",
  type2: "რუკის ანალიზი",
  type3: "წყაროს ანალიზი",
  national: "ეროვნული ტესტი",
};


export const SHORT_TYPE_LABELS: Record<TestTemplate, string> = {
  type1: "MCQ ტესტი",
  type2: "რუკის ანალიზი",
  type3: "წყაროს ანალიზი",
  national: "ეროვნული ტესტი",
};
