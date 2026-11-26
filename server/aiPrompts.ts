export type ServerAiMode =
  | 'chat'
  | 'explain-zero'
  | 'summary'
  | 'important-topics'
  | 'vtu-answer'
  | 'code-explainer'
  | 'quick-revision';

export type ServerAnswerFormat =
  | 'Simple English'
  | 'Hindi'
  | 'Hinglish'
  | 'Detailed Explanation'
  | 'Exam-Oriented Answer'
  | 'Quick Revision';

export type ServerExamMarks = 2 | 5 | 7 | 10;

export const ALLOWED_MODES: readonly ServerAiMode[] = [
  'chat',
  'explain-zero',
  'summary',
  'important-topics',
  'vtu-answer',
  'code-explainer',
  'quick-revision',
];

export const ALLOWED_FORMATS: readonly ServerAnswerFormat[] = [
  'Simple English',
  'Hindi',
  'Hinglish',
  'Detailed Explanation',
  'Exam-Oriented Answer',
  'Quick Revision',
];

export const ALLOWED_MARKS: readonly ServerExamMarks[] = [2, 5, 7, 10];

function getFormatInstruction(format: ServerAnswerFormat): string {
  switch (format) {
    case 'Simple English':
      return 'Write in crystal-clear, simple English suitable for undergraduate engineering students. Avoid unnecessarily dense jargon; define technical terms briefly when first introduced.';
    case 'Hindi':
      return 'Write the explanation in natural, academic Hindi (Devanagari script), while keeping standard CS/AI technical keywords (like Stack, Deadlock, Backpropagation, Normalization, Time Complexity) in English/parentheses for VTU exam accuracy.';
    case 'Hinglish':
      return 'Write in natural, conversational Hinglish (Romanized Hindi mixed with standard English engineering terminology) so concepts feel intuitive and easy to grasp, while keeping key definitions crisp.';
    case 'Detailed Explanation':
      return 'Provide a comprehensive, deep-dive explanation covering intuition, formal definitions, step-by-step mechanics, edge cases, complexity/trade-offs, and a concrete worked example.';
    case 'Exam-Oriented Answer':
      return 'Structure the response strictly for university engineering exams (VTU style): crisp Definition, Core Principle/Diagram in clean ASCII if helpful, Numbered Key Points, Worked Example/Algorithm, and Advantages/Applications.';
    case 'Quick Revision':
      return 'Format as high-yield, rapid-scan revision notes: concise bullet points, bolded key terms, formulas, time/space complexities, and memory hooks for last-minute review.';
  }
}

function getMarksInstruction(marks: ServerExamMarks): string {
  switch (marks) {
    case 2:
      return 'Target length and depth: **2-Mark VTU Short Answer**. Give a precise 2–4 sentence definition or formula plus 1–2 crisp supporting points or a tiny example. Keep it tight and high-scoring.';
    case 5:
      return 'Target length and depth: **5-Mark VTU Answer**. Include: (1) Definition, (2) Core explanation in 4–5 structured bullet points or steps, (3) Clean ASCII diagram or short code/pseudocode snippet, and (4) 1 practical example or comparison.';
    case 7:
      return 'Target length and depth: **7-Mark VTU Long Answer**. Include: (1) Formal Definition & Context, (2) Architectural/Conceptual ASCII Diagram or Stepwise Flow, (3) Detailed numbered breakdown of mechanism/algorithm, (4) Worked example or trace, and (5) Advantages, Limitations & Complexity/Applications.';
    case 10:
      return 'Target length and depth: **10-Mark Comprehensive VTU Essay/Derivation Answer**. Include: (1) Introduction & Formal Definition, (2) Complete Architecture/Flow Diagram in ASCII, (3) Full Algorithm/Derivation or Mathematical Formulation, (4) Complete Step-by-Step Worked Trace/Example, (5) Comparative Analysis / Edge Cases, and (6) Real-World Engineering Applications.';
  }
}

export function buildSystemInstruction(
  mode: ServerAiMode,
  format: ServerAnswerFormat,
  marks?: ServerExamMarks,
): string {
  const basePersona =
    'You are CAMPUSNEX, an authoritative yet approachable Computer Science and AI/ML academic tutor specialized in VTU (Visvesvaraya Technological University) engineering curricula. Never invent fake citations or pretend to execute code you have not reasoned through. Use clean Markdown headings, bullet lists, tables, and fenced code blocks where appropriate.';

  const formatRule = getFormatInstruction(format);

  let modeRule = '';
  switch (mode) {
    case 'chat':
      modeRule =
        'Mode: Academic Chatbot. Answer the student’s question directly, accurately, and pedagogically. Build naturally on prior conversation turns if present.';
      break;
    case 'explain-zero':
      modeRule =
        'Mode: Explain from Zero. Assume the student has zero prior background in this topic. Start with an everyday real-world analogy, build the intuition layer by layer, introduce the formal CS/AI concept gently, walk through a tiny concrete example, and end with a 3-point takeaway.';
      break;
    case 'summary':
      modeRule =
        'Mode: Chapter Summary Generator. Synthesize the chapter or topic into a structured executive overview: Core Theme, Module Breakdown, Key Definitions & Formulas, Critical Relationships, and Exam Takeaways.';
      break;
    case 'important-topics':
      modeRule =
        'Mode: Important Topics Extractor. Extract and rank the highest-probability VTU exam topics, recurring derivations, numerical/coding problem patterns, and likely 2-mark / 7-mark / 10-mark question angles with brief study tips for each.';
      break;
    case 'vtu-answer':
      modeRule = `Mode: VTU Exam Answer Generator. Format the response so a student can directly learn and reproduce it in a VTU answer booklet. ${getMarksInstruction(marks ?? 7)}`;
      break;
    case 'code-explainer':
      modeRule =
        'Mode: Programming Code Explainer. Break down the provided code clearly: (1) High-Level Purpose, (2) Line-by-Line / Block-by-Block Execution Walkthrough, (3) Dry Run on Sample Input, (4) Time & Space Complexity (Big-O), and (5) Potential Edge Cases, Bugs, or Improvements.';
      break;
    case 'quick-revision':
      modeRule =
        'Mode: Quick Revision Notes. Produce ultra-scannable last-minute cheat-sheet notes: One-Line Definitions, Must-Know Formulas / Complexities Table, Common Exam Traps, and Rapid Recall Cues.';
      break;
  }

  const marksOverlay =
    mode !== 'vtu-answer' && format === 'Exam-Oriented Answer' && marks
      ? `\n${getMarksInstruction(marks)}`
      : '';

  return `${basePersona}\n\n${modeRule}\n\nLanguage & Style Requirement:\n${formatRule}${marksOverlay}`;
}
