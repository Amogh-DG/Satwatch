import React, { useState } from 'react';

interface SearchBarProps {
  value: string;
  onChange: (query: string) => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({ value, onChange }) => {
  const [showTeaserNote, setShowTeaserNote] = useState(false);

  return (
    <div className="flex flex-col space-y-2.5 w-full">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search satellites"
        aria-label="Search satellites"
        className="w-full h-11 bg-inset border border-hairline px-3 text-[13px] text-offwhite placeholder:text-muted focus:outline-none focus:border-amber font-mono"
      />
      {/* Phase 2 entry point: intentionally not functional yet */}
      <button
        type="button"
        onClick={() => setShowTeaserNote((shown) => !shown)}
        aria-expanded={showTeaserNote}
        className="text-left text-[13px] leading-4 font-medium text-amber hover:underline cursor-pointer font-sans self-start"
      >
        Describe what to track
      </button>
      {showTeaserNote && (
        <p className="text-xs text-muted font-sans">Not available yet. Coming in Phase 2.</p>
      )}
    </div>
  );
};
