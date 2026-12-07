import React from 'react';
import type { ContentBlock, DocsPage } from './types';

export interface PageRendererProps {
  page: DocsPage;
}

export const PageRenderer: React.FC<PageRendererProps> = ({ page }) => {
  return (
    <article className="prose prose-sm mx-auto max-w-2xl px-6 py-8">
      {/* Breadcrumbs */}
      <div className="mb-6 text-[11px] text-[#6E6A85]">
        {page.section}
        {page.subsection && ` > ${page.subsection}`}
      </div>

      {/* Title */}
      <h1 className="mb-6 text-2xl font-bold text-[#1B1530]">{page.title}</h1>

      {/* Content */}
      <div className="space-y-4 text-[13px] leading-relaxed text-[#1B1530]">
        {page.content.map((block, idx) => (
          <ContentBlockRenderer key={idx} block={block} />
        ))}
      </div>

      {/* Footer */}
      <div className="mt-12 border-t border-[#E4E0F0] pt-6 text-[11px] text-[#6E6A85]">
        <div className="flex justify-between">
          <button className="text-[#6C3BE8] hover:underline">← Previous</button>
          <button className="text-[#6C3BE8] hover:underline">Next →</button>
        </div>
      </div>
    </article>
  );
};

interface ContentBlockRendererProps {
  block: ContentBlock;
}

const ContentBlockRenderer: React.FC<ContentBlockRendererProps> = ({ block }) => {
  switch (block.type) {
    case 'h1':
      return <h1 className="text-2xl font-bold text-[#1B1530] mt-8 mb-4">{block.text}</h1>;

    case 'h2':
      return (
        <h2 id={block.id} className="text-xl font-bold text-[#1B1530] mt-6 mb-3 pb-2 border-b border-[#E4E0F0]">
          {block.text}
        </h2>
      );

    case 'h3':
      return <h3 className="text-lg font-semibold text-[#1B1530] mt-4 mb-2">{block.text}</h3>;

    case 'p':
      return <p className="text-[13px] leading-relaxed text-[#1B1530]">{block.text}</p>;

    case 'ol':
      return (
        <ol className="list-decimal list-inside space-y-1 text-[13px] text-[#1B1530]">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ol>
      );

    case 'ul':
      return (
        <ul className="list-disc list-inside space-y-1 text-[13px] text-[#1B1530]">
          {block.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );

    case 'code':
      return (
        <pre className="bg-[#F6F5FB] rounded-lg p-4 overflow-x-auto text-[11px] font-mono text-[#1B1530]">
          <code>{block.code}</code>
        </pre>
      );

    case 'tip':
      return (
        <div className="bg-[#D1FAE5] border-l-4 border-[#1FA971] p-3 rounded-r text-[12px] text-[#1B1530]">
          <strong className="text-[#1FA971]">Tip:</strong> {block.text}
        </div>
      );

    case 'warn':
      return (
        <div className="bg-[#FEF3C7] border-l-4 border-[#D97706] p-3 rounded-r text-[12px] text-[#1B1530]">
          <strong className="text-[#D97706]">Warning:</strong> {block.text}
        </div>
      );

    case 'note':
      return (
        <div className="bg-[#EDE9FE] border-l-4 border-[#6C3BE8] p-3 rounded-r text-[12px] text-[#1B1530]">
          <strong className="text-[#6C3BE8]">Note:</strong> {block.text}
        </div>
      );

    case 'tryIt':
      return (
        <div className="bg-[#EFE9FF] border-l-4 border-[#6C3BE8] p-3 rounded-r text-[12px]">
          <strong className="text-[#6C3BE8]">Try it: {block.title}</strong>
          <p className="mt-2 text-[#1B1530]">{block.description}</p>
          <p className="mt-2 text-[#1B1530]">
            <em>Expected result:</em> {block.expectedResult}
          </p>
        </div>
      );

    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#EFEAFD]">
                {block.headers.map((h, i) => (
                  <th key={i} className="border border-[#E4E0F0] p-2 text-left font-semibold text-[#1B1530]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i} className={i % 2 === 0 ? 'bg-white' : 'bg-[#F9F8FB]'}>
                  {row.map((cell, j) => (
                    <td key={j} className="border border-[#E4E0F0] p-2 text-[#1B1530]">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case 'example':
      return (
        <div className="bg-[#F6F5FB] border border-[#E4E0F0] rounded-lg p-3 text-[12px]">
          <strong className="text-[#6C3BE8]">Example:</strong>
          <p className="mt-1 text-[#1B1530]">{block.description}</p>
        </div>
      );

    case 'link':
      return (
        <a href={block.href} className="text-[#6C3BE8] hover:underline font-medium">
          {block.text}
        </a>
      );

    case 'image':
      return (
        <figure className="my-4">
          <img src={block.src} alt={block.alt} className="rounded-lg w-full" />
          {block.caption && <figcaption className="text-[11px] text-[#6E6A85] mt-2 text-center">{block.caption}</figcaption>}
        </figure>
      );

    case 'diagram':
      return (
        <figure className="my-4">
          <div dangerouslySetInnerHTML={{ __html: block.content }} className="bg-[#F9F8FB] rounded-lg p-4" />
          <figcaption className="text-[11px] text-[#6E6A85] mt-2 text-center">{block.alt}</figcaption>
        </figure>
      );

    default:
      return null;
  }
};
