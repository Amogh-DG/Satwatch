import React, { useEffect } from 'react';
import { useTrackerStore, trackerStore } from './store/useTrackerStore';
import { getTelemetrySnapshot, refreshTelemetry } from './services/celestrak';
import { GlobeCanvas } from './components/Globe/GlobeCanvas';
import { MenuButton } from './components/Common/MenuButton';
import { ControlPanel } from './components/Panel/ControlPanel';
import { TelemetryCard } from './components/HUD/TelemetryCard';

export const App: React.FC = () => {
  const {
    satellites,
    positions,
    selectedSatelliteId,
    isPanelOpen,
    savedSatelliteIds,
    filters,
    setSelectedSatelliteId,
    togglePanel,
    toggleBookmark,
    setFilters
  } = useTrackerStore();

  useEffect(() => {
    const publishSnapshot = () => {
      const { satellites, lastUpdated, isLive } = getTelemetrySnapshot();
      trackerStore.setSatellites(satellites, lastUpdated, isLive);
    };

    // Show cached/bundled orbits at once, then swap in live data as it arrives
    publishSnapshot();
    refreshTelemetry(publishSnapshot);

    // Only requests data that is out of date or failed last time
    const intervalId = setInterval(() => refreshTelemetry(publishSnapshot), 15 * 60 * 1000);
    return () => clearInterval(intervalId);
  }, []);

  // Clicking the selected satellite again (on the globe or in the list) deselects it
  const handleSatelliteClick = (id: string) =>
    setSelectedSatelliteId(id === selectedSatelliteId ? null : id);

  const selectedSatellite = satellites.find((s) => s.id === selectedSatelliteId) || null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-charcoal select-none">
      {/* 3D Real-Time Globe Viewport */}
      <GlobeCanvas
        satellites={satellites}
        selectedSatelliteId={selectedSatelliteId}
        onSatelliteClick={handleSatelliteClick}
        onEmptyClick={() => setSelectedSatelliteId(null)}
        onPositionsUpdate={(posMap) => trackerStore.setPositions(posMap)}
      />

      {/* Top-Left Square Menu Button */}
      <MenuButton
        isOpen={isPanelOpen}
        onClick={togglePanel}
      />

      {/* Slide-In Mission Control Panel */}
      <ControlPanel
        isOpen={isPanelOpen}
        satellites={satellites}
        positions={positions}
        selectedSatelliteId={selectedSatelliteId}
        savedSatelliteIds={savedSatelliteIds}
        filters={filters}
        onSelectSatellite={handleSatelliteClick}
        onToggleBookmark={toggleBookmark}
        onFilterChange={setFilters}
      />

      {/* Telemetry HUD Card for Selected Satellite */}
      {selectedSatellite && (
        <TelemetryCard
          satellite={selectedSatellite}
          position={positions.get(selectedSatellite.id)}
          isSaved={savedSatelliteIds.has(selectedSatellite.id)}
          onToggleBookmark={toggleBookmark}
          onClose={() => setSelectedSatelliteId(null)}
        />
      )}
    </div>
  );
};

export default App;
