import type { PartType, McuArch } from '../solver/types';

/** Structured content block that can be rendered to multiple formats */
export type ContentBlock =
  | { type: 'h1'; text: string }
  | { type: 'h2'; text: string; id?: string }
  | { type: 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ol'; items: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'code'; language: string; code: string }
  | { type: 'tip'; text: string }
  | { type: 'warn'; text: string }
  | { type: 'note'; text: string }
  | { type: 'tryIt'; title: string; description: string; expectedResult: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'example'; exampleId: string; description: string }
  | { type: 'link'; text: string; href: string }
  | { type: 'image'; src: string; alt: string; caption?: string }
  | { type: 'diagram'; content: string; alt: string };

/** Documentation for a single part/component */
export interface PartDoc {
  description?: string;
  summary?: string;
  realWorldExample?: string;
  pinExplanations?: Record<string, string>;
  wiringInstructions?: ContentBlock[];
  operatingStates?: ContentBlock[];
  commonMistakes?: ContentBlock[];
  exampleCircuitId?: string;
  tryItExercises?: ContentBlock[];
}

/** Command/menu item/button documentation */
export interface CommandDoc {
  id: string;
  label: string;
  shortcut?: string;
  description: string;
  category: 'menu' | 'toolbar' | 'canvas' | 'inspector' | 'overlay' | 'dock' | 'run-control';
  whatHappens: string;
}

/** Error/warning/info message documentation */
export interface ErrorMessageDoc {
  id: string;
  pattern: string | RegExp;
  severity: 'error' | 'warning' | 'info';
  whatCausesIt: string;
  howToFix: ContentBlock[];
  relatedTerms?: string[];
}

/** Microcontroller instruction documentation */
export interface InstructionDoc {
  mnemonic: string;
  syntax: string;
  description: string;
  flagsAffected?: string[];
  cycles?: number;
  byteSize?: number;
  example?: string;
  notes?: string;
}

/** A page in the docs */
export interface DocsPage {
  id: string;
  title: string;
  section: string;
  subsection?: string;
  content: ContentBlock[];
  keywords?: string[];
}

/** Navigation structure */
export interface DocsSection {
  id: string;
  title: string;
  subsections?: DocsSubsection[];
  pages?: DocsPage[];
}

export interface DocsSubsection {
  id: string;
  title: string;
  pages: DocsPage[];
}

/** Search result */
export interface SearchResult {
  pageId: string;
  pageTitle: string;
  section: string;
  subsection?: string;
  snippet: string;
  matchStart: number;
  matchEnd: number;
}

/** Interface tour callout */
export interface TourCallout {
  number: number;
  region: 'menu' | 'palette' | 'canvas' | 'inspector' | 'dock' | 'run-controls' | 'toolbar';
  selector?: string;
  title: string;
  description: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}
