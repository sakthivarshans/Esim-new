import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { getDefaultProps, PART_CATEGORIES, PARTS_CATALOG } from '../solver/partsCatalog';
import type { PartCategory, PartType, SymbolStandard } from '../solver/types';
import { PartSymbol } from './PartSymbol';

interface PartsPaletteProps {
  symbolStandard: SymbolStandard;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onPlacePartAtCenter: (type: PartType) => void;
}

export const PartsPalette: React.FC<PartsPaletteProps> = ({
  symbolStandard,
  searchInputRef,
  onPlacePartAtCenter,
}) => {
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<PartCategory, boolean>>({
    'Sources & Ground': false,
    Passives: false,
    Switches: false,
    Semiconductors: false,
    'Digital & Logic': false,
    Electromechanical: false,
    Microcontrollers: false,
    Instruments: false,
  });

  const filteredByCategory = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<PartCategory, typeof PARTS_CATALOG>();
    for (const cat of PART_CATEGORIES) {
      const items = PARTS_CATALOG.filter((p) => {
        if (p.category !== cat) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.type.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      });
      if (items.length > 0) map.set(cat, items);
    }
    return map;
  }, [query]);

  return (
    <aside
      aria-label="Parts Palette"
      className="panel-surface flex w-[240px] h-full shrink-0 flex-col rounded-2xl overflow-hidden"
    >
      <div className="border-b border-[#E4E0F0] px-3 py-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6A85]">
            Parts Palette
          </h2>
          <span className="font-mono-num text-[10px] text-[#6E6A85]">
            {PARTS_CATALOG.length} parts
          </span>
        </div>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#6E6A85]" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search parts ( / )"
            aria-label="Search parts"
            className="w-full rounded-lg border border-[#E4E0F0] bg-[#F6F5FB] py-1.5 pl-8 pr-7 text-[12px] text-[#1B1530] placeholder-[#6E6A85] transition-colors focus:border-[#6C3BE8] focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1.5 rounded p-0.5 text-[#6E6A85] hover:text-[#1B1530]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto p-2">
        {PART_CATEGORIES.map((category) => {
          const items = filteredByCategory.get(category);
          if (!items) return null;
          const isCollapsed = collapsed[category] && !query.trim();

          return (
            <div key={category} className="mb-2">
              <button
                type="button"
                onClick={() =>
                  setCollapsed((prev) => ({ ...prev, [category]: !prev[category] }))
                }
                aria-expanded={!isCollapsed}
                className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-left text-[10px] font-semibold uppercase tracking-wider text-[#6E6A85] hover:bg-[#F6F5FB] hover:text-[#1B1530] focus-visible:outline-2 focus-visible:outline-[#6C3BE8]"
              >
                <span>{category}</span>
                {isCollapsed ? (
                  <ChevronRight className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {!isCollapsed && (
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  {items.map((def) => (
                    <button
                      key={def.type}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/voltbench-part', def.type);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onDoubleClick={() => onPlacePartAtCenter(def.type)}
                      title={`${def.name} — Drag onto canvas or double-click to place`}
                      className="group flex flex-col items-center justify-between rounded-lg border border-[#E4E0F0] bg-white p-2 text-center transition-colors hover:border-[#6C3BE8] hover:bg-[#EFEAFD]/40 active:bg-[#EFEAFD] focus-visible:outline-2 focus-visible:outline-[#6C3BE8] cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex h-11 w-full items-center justify-center">
                        <svg
                          width="84"
                          height="48"
                          viewBox="-45 -32 90 64"
                          className="overflow-visible"
                        >
                          <PartSymbol
                            type={def.type}
                            props={getDefaultProps(def.type)}
                            standard={symbolStandard}
                            isPalette
                          />
                        </svg>
                      </div>
                      <span className="mt-1 w-full truncate text-[11px] font-medium text-[#1B1530] group-hover:text-[#6C3BE8]">
                        {def.name}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {filteredByCategory.size === 0 && (
          <div className="px-2 py-6 text-center text-[12px] text-[#6E6A85]">
            No parts match "{query}".
          </div>
        )}
      </div>

      <div className="border-t border-[#E4E0F0] px-3 py-2 text-[11px] text-[#6E6A85]">
        Drag to canvas or double-click to insert.
      </div>
    </aside>
  );
};
