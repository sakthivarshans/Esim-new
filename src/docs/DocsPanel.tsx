import React, { useEffect, useRef, useState } from 'react';
import { X, Search } from 'lucide-react';
import type { ContentBlock, DocsPage } from './types';
import { searchPages, buildSearchIndex, pageToText, pageToHtml } from './contentBlocks';
import { PageRenderer } from './PageRenderer';

export interface DocsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  currentPageId?: string;
}

export const DocsPanel: React.FC<DocsPanelProps> = ({ isOpen, onClose, currentPageId }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedPageId, setSelectedPageId] = useState(currentPageId);
  const [pages, setPages] = useState<DocsPage[]>([]);
  const [searchIndex, setSearchIndex] = useState<Map<string, string>>(new Map());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'Escape') {
        onClose();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (searchQuery.trim()) {
      const results = searchPages(searchQuery, pages, searchIndex);
      setSearchResults(results);
    } else {
      setSearchResults([]);
    }
  }, [searchQuery, pages, searchIndex]);

  if (!isOpen) return null;

  const currentPage = pages.find((p) => p.id === selectedPageId);

  return (
    <div className="fixed inset-0 z-40 flex bg-black/40">
      {/* Overlay panel */}
      <div className="relative ml-auto w-full max-w-4xl bg-white shadow-xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E0F0] px-6 py-4">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6A85]" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search docs (Ctrl+K)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] py-2 pl-10 pr-4 text-[13px] focus:outline-none focus:ring-2 focus:ring-[#6C3BE8]"
              />
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6E6A85] hover:bg-[#EFEAFD] focus:outline-none focus:ring-2 focus:ring-[#6C3BE8]"
            title="Close (Esc)"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content area */}
        <div className="flex flex-1 overflow-hidden">
          {/* Left navigation (skeleton) */}
          <div className="w-64 border-r border-[#E4E0F0] overflow-y-auto bg-[#F9F8FB] p-4">
            <nav className="space-y-1 text-[12px]">
              <div className="font-semibold text-[#1B1530] mb-3">Start Here</div>
              <div className="font-semibold text-[#1B1530] mb-3 mt-4">Electronics</div>
              <div className="font-semibold text-[#1B1530] mb-3 mt-4">Interface</div>
              <div className="font-semibold text-[#1B1530] mb-3 mt-4">Components</div>
              <div className="font-semibold text-[#1B1530] mb-3 mt-4">Reference</div>
            </nav>
          </div>

          {/* Center content */}
          {searchResults.length > 0 ? (
            <div className="flex-1 overflow-y-auto p-6">
              <h2 className="mb-4 text-lg font-semibold">Search Results</h2>
              <div className="space-y-2">
                {searchResults.slice(0, 20).map((result, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      setSelectedPageId(result.pageId);
                      setSearchQuery('');
                    }}
                    className="cursor-pointer rounded-lg border border-[#E4E0F0] p-3 hover:bg-[#EFEAFD]"
                  >
                    <div className="font-semibold text-[#1B1530]">{result.pageTitle}</div>
                    <div className="text-[11px] text-[#6E6A85]">{result.section}</div>
                    <div className="mt-1 line-clamp-2 text-[12px] text-[#1B1530]">
                      ...{result.snippet}...
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : currentPage ? (
            <div className="flex-1 overflow-y-auto">
              <PageRenderer page={currentPage} />
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-[#6E6A85]">
              <div className="text-center">
                <div className="mb-2 text-[13px]">No page selected</div>
                <div className="text-[11px]">Use the navigation to browse or search above</div>
              </div>
            </div>
          )}

          {/* Right outline (skeleton) */}
          <div className="w-48 border-l border-[#E4E0F0] overflow-y-auto bg-[#F9F8FB] p-4">
            <div className="text-[11px] font-semibold text-[#1B1530] mb-3">On this page</div>
            {currentPage && (
              <nav className="space-y-1 text-[11px] text-[#6E6A85]">
                {/* Headings will be extracted from currentPage.content */}
              </nav>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
