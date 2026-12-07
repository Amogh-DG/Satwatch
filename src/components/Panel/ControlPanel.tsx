import React from 'react';
import { Satellite, PropagatedPosition, FilterSelection } from '../../types/satellite';
import { SearchBar } from './SearchBar';
import { FilterGroup } from './FilterGroup';
import { SatelliteList } from './SatelliteList';

interface ControlPanelProps {
  isOpen: boolean;
  satellites: Satellite[];
  positions: Map<string, PropagatedPosition>;
  selectedSatelliteId: string | null;
  savedSatelliteIds: Set<string>;
  filters: FilterSelection;
  onSelectSatellite: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onFilterChange: (filters: Partial<FilterSelection>) => void;
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  isOpen,
  satellites,
  positions,
  selectedSatelliteId,
  savedSatelliteIds,
  filters,
  onSelectSatellite,
  onToggleBookmark,
  onFilterChange
}) => {
  return (
    <aside
      className={`fixed top-0 left-0 bottom-0 z-40 w-[360px] max-w-full bg-panel border-r border-hairline flex flex-col p-6 space-y-5 transition-[transform,visibility] duration-200 select-none ${
        isOpen ? 'translate-x-0 visible' : '-translate-x-full invisible' // invisible keeps Tab out of the closed panel
      }`}
      style={{
        transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)'
      }}
    >
      {/* Top Row: Close Button Spacer + Search Bar */}
      <div className="flex items-start space-x-3">
        {/* Placeholder spacer matching width and height of MenuButton (44px = w-11) */}
        <div className="w-11 h-11 shrink-0" aria-hidden="true" />

        <div className="flex-1">
          <SearchBar
            value={filters.searchQuery}
            onChange={(q) => onFilterChange({ searchQuery: q })}
          />
        </div>
      </div>

      {/* Filter Buttons: Flush with left padding */}
      <div>
        <FilterGroup
          filters={filters}
          onChange={onFilterChange}
        />
      </div>

      {/* Satellite Catalog List */}
      <SatelliteList
        satellites={satellites}
        positions={positions}
        selectedSatelliteId={selectedSatelliteId}
        savedSatelliteIds={savedSatelliteIds}
        filters={filters}
        onSelectSatellite={onSelectSatellite}
        onToggleBookmark={onToggleBookmark}
      />
    </aside>
  );
};
