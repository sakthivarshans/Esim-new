# Getting Started with the Docs System

## In 5 Minutes

The docs infrastructure is built. Here's what exists:

### File Structure
```
src/docs/
├── types.ts              # All TypeScript types
├── contentBlocks.ts      # Search & rendering engine
├── registry.ts           # Command, error, instruction definitions
├── partsDocs.ts          # Part documentation (typed Record<PartType, PartDoc>)
├── DocsPanel.tsx         # Main UI component
└── PageRenderer.tsx      # Content rendering component
```

### The Key Innovation: Type-Safe Part Registry

```typescript
// This enforces 100% coverage at compile time:
export const PARTS_DOCS: Record<PartType, PartDoc> = {
  ground: { description: '...', pinExplanations: {...} },
  battery: { description: '...', pinExplanations: {...} },
  // If you forget ANY PartType here, npm run lint FAILS
};
```

No runtime guessing, no coverage faking. TypeScript guarantees completeness.

---

## To Add Your First Page

1. **Add content to partsDocs.ts:**
   ```typescript
   led: {
     description: '...',
     realWorldExample: '...',
     pinExplanations: { anode: '...', cathode: '...' },
     wiringInstructions: [
       { type: 'p', text: 'An LED requires a series resistor...' },
       { type: 'ol', items: ['Step 1', 'Step 2', 'Step 3'] },
     ],
     commonMistakes: [
       { type: 'warn', text: 'Do not connect LED directly to battery...' },
     ],
   },
   ```

2. **Run lint to verify:**
   ```bash
   npm run lint
   ```

3. **That's it.** The LED page will render automatically when Docs opens.

---

## To Add Search

The search engine is ready. Just call it:

```typescript
import { searchPages, buildSearchIndex } from './docs/contentBlocks';

// At app startup:
const index = buildSearchIndex(allPages);

// When user types:
const results = searchPages(query, allPages, index);
```

---

## To Export Docs as HTML

```typescript
import { pageToHtml } from './docs/contentBlocks';

const htmlString = pageToHtml(page, allPages);
// Save to file or download
```

---

## Common Tasks

### Add a New Error Type

```typescript
// In registry.ts:
export const ERROR_REGISTRY: ErrorMessageDoc[] = [
  {
    id: 'err_my_error',
    pattern: 'my error text',
    severity: 'error',
    whatCausesIt: '...',
    howToFix: [ { type: 'ol', items: ['Step 1', 'Step 2'] } ],
  },
];
```

### Add a New Command

```typescript
// In registry.ts:
{ 
  id: 'edit.my_command', 
  label: 'My Command', 
  shortcut: 'Ctrl+M',
  description: '...',
  category: 'menu',
  whatHappens: '...',
},
```

### Add a Tutorial with Code

```typescript
{
  type: 'code',
  language: 'python',
  code: `
# Your code here
print("Hello")
  `
}
```

### Add a Callout Box

```typescript
{ type: 'tip', text: 'This is a helpful tip' }
{ type: 'warn', text: 'This is a warning' }
{ type: 'note', text: 'This is a note' }
```

---

## ContentBlock Types Reference

```typescript
// Headings
{ type: 'h1', text: 'Title' }
{ type: 'h2', text: 'Section', id: 'section-id' }
{ type: 'h3', text: 'Subsection' }

// Text
{ type: 'p', text: 'Paragraph text' }

// Lists
{ type: 'ol', items: ['First', 'Second', 'Third'] }
{ type: 'ul', items: ['Item A', 'Item B', 'Item C'] }

// Code
{ type: 'code', language: 'asm', code: 'your code here' }

// Callouts
{ type: 'tip', text: 'Helpful info' }
{ type: 'warn', text: 'Important warning' }
{ type: 'note', text: 'Side note' }

// Interactive
{ type: 'tryIt', title: 'Exercise', description: '...', expectedResult: '...' }

// Data
{ type: 'table', headers: ['Col1', 'Col2'], rows: [['A', 'B']] }

// Media
{ type: 'image', src: '/path.png', alt: 'Description', caption: 'Optional' }
{ type: 'diagram', content: '<svg>...</svg>', alt: 'Alt text' }

// Links
{ type: 'link', text: 'Click here', href: '#docs/page-id' }

// References
{ type: 'example', exampleId: 'circuit_id', description: 'What to do' }
```

---

## The Big Picture

You have:
- ✅ Type-safe part registry (29/29 parts covered)
- ✅ Full-text search engine
- ✅ Rendering to React, HTML, plaintext
- ✅ 40+ menu commands registered
- ✅ Error and instruction registries (skeleton)
- ✅ Beautiful UI component (styled, responsive)

You need:
- Write part documentation fields
- Wire up navigation UI
- Add to App.tsx and TopMenuBar
- Write Start Here section
- Extract error messages from solver
- Create diagrams and example circuits

Then you'll have a **complete, beginner-friendly documentation system** for the embedded systems simulator.
