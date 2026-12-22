import React, { useState } from 'react';
import { BookOpen, FileUp, ScanText, FileText, ListChecks, Layers } from 'lucide-react';

const STUDY_TOOLS = [
  {
    id: 'syllabus',
    name: 'SYLLABUS',
    icon: BookOpen,
    badge: 'ACADEMIC CONTEXT',
    title: 'Upload Your Syllabus to Guide Learning',
    desc: 'Bring your course syllabus into Notes & Study so topics and reviewed academic material can inform what you focus on across ANVIX.',
    preview: {
      type: 'diagram',
      nodes: ['Upload Syllabus', 'Extract Topics', 'Review & Save', 'Guide Study Sessions'],
      note: 'Reviewed academic material stays linked to your study workspace',
    },
  },
  {
    id: 'documents',
    name: 'DOCUMENTS',
    icon: FileUp,
    badge: 'NOTES & STUDY',
    title: 'Work With Supported Study Uploads',
    desc: 'Keep your class notes and supported documents organized in one library alongside AI-assisted study actions.',
    preview: {
      type: 'code',
      content: `My Study Library\n├── Uploaded Syllabus\n├── Supported Lecture Notes\n├── Saved AI Summaries & Guides\n└── Flashcard Decks & Review History`,
      note: 'Authenticated workspace saved to your account',
    },
  },
  {
    id: 'ocr',
    name: 'OCR & TEXT',
    icon: ScanText,
    badge: 'EXTRACTION',
    title: 'Text Extraction & OCR Where Supported',
    desc: 'ANVIX extracts readable text from supported uploaded files and images where OCR is available so you can review and study from it directly.',
    preview: {
      type: 'notes',
      ink: 'Uploaded Note Page / PDF',
      detected: 'EXTRACTED TEXT -> AVAILABLE FOR REVIEW, SUMMARIES & QUESTIONS',
      note: 'Extraction quality depends on source clarity and supported file formats',
    },
  },
  {
    id: 'summaries',
    name: 'SUMMARIES',
    icon: FileText,
    badge: 'DOCUMENT-GROUNDED',
    title: 'AI-Generated Summaries Grounded in Your Material',
    desc: 'Generate concise summaries referencing your uploaded and saved notes so revision starts from the material your course actually covers.',
    preview: {
      type: 'sim',
      params: 'Input: Saved Study Sources · Output: Structured Summary with References',
      status: 'GROUNDED IN YOUR SELECTED NOTES & SYLLABUS',
      note: 'Review AI-generated output alongside your original source material',
    },
  },
  {
    id: 'guides',
    name: 'STUDY GUIDES',
    icon: ListChecks,
    badge: 'REVISION SUPPORT',
    title: 'Structured Study Guides You Can Save',
    desc: 'Turn dense chapters into organized study guides with key concepts, checkpoints, and saved entries you can revisit after reloading.',
    preview: {
      type: 'diagram',
      nodes: ['Core Concepts', 'Key Definitions', 'Worked Checkpoints', 'Saved for Revision'],
      note: 'Saved inside Notes & Study for ongoing exam preparation',
    },
  },
  {
    id: 'flashcards',
    name: 'FLASHCARDS',
    icon: Layers,
    badge: 'ACTIVE RECALL',
    title: 'Flashcard Generation & Review Persistence',
    desc: 'Create flashcards from your study material and track review progress as you return to revise key terms and ideas.',
    preview: {
      type: 'sim',
      params: 'Deck Creation -> Prompt / Answer Cards -> Review Tracking',
      status: 'PROGRESS PERSISTED TO YOUR ACCOUNT',
      note: 'Supports repeated active recall across study sessions',
    },
  },
];

export default function SectionMultimodal() {
  const [activeTool, setActiveTool] = useState(STUDY_TOOLS[0]);

  return (
    <section className="section-multimodal" id="multimodal">
      <div className="section-inner">
        {/* Editorial Subheader */}
        <div className="section-meta-header">
          <div className="meta-tag">
            <span className="meta-index">SECTION 07</span>
            <span className="meta-bar">/</span>
            <span className="meta-title">NOTES &amp; STUDY</span>
          </div>
          <div className="meta-date">SYLLABUS INTEGRATION</div>
        </div>

        <div className="multimodal-hero-header">
          <h2 className="editorial-huge-title">
            Learn from your own<br />
            <span className="highlight-text-editorial">study material.</span>
          </h2>
          <p className="editorial-lead-para">
            Inside Notes &amp; Study, upload supported academic documents and syllabi, extract
            readable text where supported, generate summaries and study guides, and revise with
            saved flashcards built around the material you already trust.
          </p>
        </div>

        {/* Horizontal Ribbon Navigation */}
        <div className="modalities-horizontal-rail">
          {STUDY_TOOLS.map((mod, idx) => {
            const Icon = mod.icon;
            const isSelected = activeTool.id === mod.id;
            return (
              <React.Fragment key={mod.id}>
                <button
                  type="button"
                  className={`modality-tab-chip ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setActiveTool(mod)}
                >
                  <Icon size={16} className="modality-chip-icon" />
                  <span className="modality-chip-name">{mod.name}</span>
                </button>
                {idx < STUDY_TOOLS.length - 1 && (
                  <span className="modality-rail-arrow">→</span>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Active Study Tool Showcase */}
        <div className="modality-stage-card">
          <div className="modality-stage-header">
            <div className="modality-stage-badge">
              <span className="badge-dot" />
              <span>NOTES &amp; STUDY: {activeTool.name}</span>
            </div>
            <div className="modality-stage-meta">{activeTool.badge}</div>
          </div>

          <div className="modality-stage-content">
            <div className="stage-left-info">
              <h3 className="stage-info-title">{activeTool.title}</h3>
              <p className="stage-info-desc">{activeTool.desc}</p>
              <div className="stage-info-hint">
                <span className="hint-label">HOW IT HELPS:</span>
                <span className="hint-text">{activeTool.preview.note}</span>
              </div>
            </div>

            <div className="stage-right-preview">
              {activeTool.preview.type === 'code' && (
                <div className="preview-code-block">
                  <div className="code-header">
                    <span className="code-title">WORKSPACE_STRUCTURE</span>
                    <span className="code-lang">NOTES &amp; STUDY</span>
                  </div>
                  <pre className="code-pre">{activeTool.preview.content}</pre>
                </div>
              )}

              {activeTool.preview.type === 'notes' && (
                <div className="preview-notes-block">
                  <div className="notes-paper">
                    <div className="handwriting-sample">{activeTool.preview.ink}</div>
                  </div>
                  <div className="ocr-translation-badge">
                    <code>&gt; {activeTool.preview.detected}</code>
                  </div>
                </div>
              )}

              {activeTool.preview.type === 'diagram' && (
                <div className="preview-diagram-block">
                  <div className="diagram-flow-nodes">
                    {activeTool.preview.nodes.map((n, i) => (
                      <div key={n} className="diagram-node">
                        <span className="node-step">0{i + 1}</span>
                        <span className="node-text">{n}</span>
                        {i < activeTool.preview.nodes.length - 1 && (
                          <span className="node-link-arrow">↓</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTool.preview.type === 'sim' && (
                <div className="preview-sim-block">
                  <div className="sim-sliders-preview">
                    <div className="sim-spec-row">
                      <span className="sim-k">WORKFLOW OVERVIEW</span>
                      <code className="sim-v">{activeTool.preview.params}</code>
                    </div>
                    <div className="sim-status-banner">
                      <code>&gt; {activeTool.preview.status}</code>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
