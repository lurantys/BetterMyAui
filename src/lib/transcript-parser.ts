import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).href;

export interface ParsedCourse {
  code: string;
  title: string;
  credits: number;
  grade: string;
}

export interface ParsedSemester {
  label: string;
  term: "fall" | "spring" | "summer";
  year: number;
  courses: ParsedCourse[];
}

export interface ParsedTranscript {
  semesters: ParsedSemester[];
  cumulativeGpa: number | null;
}

const SEMESTER_RE = /(\d{4})\s*[-\u2013\u2014]\s*(\d{4})\s+Academic\s+Year\s*:?\s*(Fall|Spring|Summer)(?:\s+[IVX]+)?\s+(?:Semester|Session)/i;
const COURSE_RE = /^[A-Z]{2,5}\s*\d{4}(?:-L)?$/i;
const GRADE_RE = /^(?:A\+?|A-|B\+?|B-|C\+?|C-|D\+?|D-|F|P|W|I|NG|WIP)$/i;
const EXCLUDED_TITLE_RE = /^(?:course\s+)?(?:number|title|grade|credits?|cr|type|repeat|hours?|gpa|semester|academic\s+year|totals?)\b/i;

interface TextItem {
  str: string;
  x: number;
  y: number;
  page: number;
}

interface TextLine {
  text: string;
  y: number;
  page: number;
  items: TextItem[];
}

function buildLines(items: TextItem[]): TextLine[] {
  const sorted = [...items].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const lines: TextLine[] = [];

  for (const item of sorted) {
    let line = lines[lines.length - 1];
    if (!line || line.page !== item.page || Math.abs(line.y - item.y) > 3) {
      line = { text: "", y: item.y, page: item.page, items: [] };
      lines.push(line);
    }
    line.items.push(item);
    line.items.sort((a, b) => a.x - b.x);
    line.text = line.items.map((part) => part.str).join(" ");
  }
  return lines;
}

function extractCumulativeGpa(lines: TextLine[]): number | null {
  // AUI's transcript prints the cumulative value in the final column of each
  // "Career Totals" row rather than beside a literal "Cumulative GPA" label.
  const careerTotalRows = lines.filter((line) =>
    /\bcareer\s+totals?\b/i.test(line.text) && !/\bdivision\b/i.test(line.text)
  );
  for (const row of careerTotalRows.reverse()) {
    const lastNumericField = [...row.items].reverse().find((item) => /^\d+(?:\.\d+)?$/.test(item.str));
    const value = lastNumericField ? Number(lastNumericField.str) : Number.NaN;
    if (Number.isFinite(value) && value >= 0 && value <= 4) return value;
  }

  const label = /\b(?:cumulative|overall|career|cum\.?)\s+(?:(?:grade\s*point)\s+)?(?:gpa|grade\s*point\s+average)\b|\bcgpa\b/i;
  const scores = /(?:^|[^\d.])((?:[0-3](?:\.\d{1,3})?|4(?:\.0{1,3})?))(?=$|[^\d.])/g;
  const readScore = (text: string): number | null => {
    const scoreText = text.replace(/\([^)]*(?:scale|out\s+of)[^)]*\)/gi, " ");
    for (const match of scoreText.matchAll(scores)) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value >= 0 && value <= 4) return value;
    }
    return null;
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const match = label.exec(line.text);
    if (!match) continue;
    const sameLineScore = readScore(line.text.slice(match.index + match[0].length));
    if (sameLineScore !== null) return sameLineScore;

    for (const nextLine of lines.slice(index + 1, index + 3)) {
      if (nextLine.page !== line.page || Math.abs(nextLine.y - line.y) > 48) break;
      const nextLineScore = readScore(nextLine.text);
      if (nextLineScore !== null) return nextLineScore;
    }
  }
  return null;
}

function normalizeCode(value: string): string {
  return value.replace(/\s+/g, " ").replace(/^([A-Z]{2,5})(\d)/i, "$1 $2").toUpperCase();
}

function isCourseCode(value: string): boolean {
  return COURSE_RE.test(value.replace(/\s+/g, ""));
}

function parseCourseLine(line: TextLine): ParsedCourse | null {
  const codeItem = line.items.find((item) => isCourseCode(item.str));
  const gradeItem = [...line.items].reverse().find((item) => GRADE_RE.test(item.str.trim()));
  if (!codeItem || !gradeItem) return null;

  const code = normalizeCode(codeItem.str);
  const grade = gradeItem.str.trim().toUpperCase();
  const between = line.items.filter((item) => item.x > codeItem.x && item.x < gradeItem.x);
  const numbers = between
    .map((item) => ({ item, value: Number.parseFloat(item.str.replace(/,/g, "")) }))
    .filter(({ item, value }) => Number.isFinite(value) && value > 0 && value <= 6 && /^\d+(?:\.\d+)?$/.test(item.str));
  const creditItem = numbers.find(({ item }) => /(?:cr|credit)/i.test(item.str)) ?? numbers[0];
  const titleParts = between
    .filter(({ x }) => x !== creditItem?.item.x)
    .map((item) => item.str)
    .filter((part) => !EXCLUDED_TITLE_RE.test(part));
  const title = titleParts.join(" ").replace(/\s+/g, " ").replace(/\s+(?:LG|NG)$/i, "").trim();

  return {
    code,
    title: title || code,
    credits: /-L$/i.test(code) || grade === "NG"
      ? 0
      : (creditItem?.value ?? Number.parseInt(code.match(/^[A-Z]{2,5}\s*\d(\d)/i)?.[1] ?? "0", 10) ?? 0),
    grade,
  };
}

export async function parseTranscript(file: File): Promise<ParsedTranscript> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Please select a PDF transcript.");
  }

  const buffer = await file.arrayBuffer();
  const task = pdfjsLib.getDocument({ data: buffer });
  const items: TextItem[] = [];

  try {
    const pdf = await task.promise;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      for (const item of content.items) {
        if (!("str" in item) || !item.str.trim()) continue;
        items.push({
          str: item.str.trim(),
          x: item.transform[4],
          y: item.transform[5],
          page: pageNumber,
        });
      }
    }
  } finally {
    await task.destroy();
  }

  const lines = buildLines(items);
  const semesters: ParsedSemester[] = [];
  let current: ParsedSemester | null = null;
  const seen = new Set<string>();

  for (const line of lines) {
    const header = line.text.match(SEMESTER_RE);
    if (header) {
      const term = header[3].toLowerCase() as ParsedSemester["term"];
      const year = Number.parseInt(term === "fall" ? header[1] : header[2], 10);
      current = semesters.find((semester) => semester.year === year && semester.term === term) ?? {
        label: header[0], year, term, courses: [],
      };
      if (!semesters.includes(current)) semesters.push(current);
      continue;
    }

    if (!current) continue;
    const course = parseCourseLine(line);
    if (!course || course.grade === "W") continue;

    const key = `${current.term}-${current.year}-${course.code}`;
    if (seen.has(key)) continue;
    seen.add(key);
    current.courses.push(course);
  }

  return {
    semesters: semesters.filter((semester) => semester.courses.length > 0),
    cumulativeGpa: extractCumulativeGpa(lines),
  };
}

export function gradeToPoints(grade: string): number | null {
  const map: Record<string, number | null> = {
    "A+": 4.0, A: 4.0, "A-": 3.67,
    "B+": 3.33, B: 3.0, "B-": 2.67,
    "C+": 2.33, C: 2.0, "C-": 1.67,
    "D+": 1.33, D: 1.0, "D-": 0.67, F: 0.0,
    P: null, W: null, I: null, NG: null,
  };
  const normalizedGrade = grade.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(map, normalizedGrade)
    ? map[normalizedGrade]
    : null;
}
