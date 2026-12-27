import { SKIRMISH_MAPS } from '@roe/game-data';
import { startSlotsOf, type MapDefinition } from '@roe/shared';
import { useEffect, useRef } from 'react';
import { mapPreviewPixels, PREVIEW_SIZE, previewPoint } from './mapPreview';

/** Previews are drawn once per map and session: about 9,000 terrain samples each. */
const previews = new Map<string, ImageData>();

function previewOf(map: MapDefinition): ImageData {
  let image = previews.get(map.id);
  if (!image) {
    image = new ImageData(mapPreviewPixels(map), PREVIEW_SIZE, PREVIEW_SIZE);
    previews.set(map.id, image);
  }
  return image;
}

/** The map's picture, with its starts (white dots) and the Shrine (a gold diamond). */
function MapPreview({ map }: { map: MapDefinition }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.putImageData(previewOf(map), 0, 0);
    context.fillStyle = '#d9b445';
    context.strokeStyle = '#2a2116';
    for (const landmark of map.landmarks ?? []) {
      const { x, z } = previewPoint(map, landmark);
      context.beginPath();
      context.moveTo(x, z - 5);
      context.lineTo(x + 5, z);
      context.lineTo(x, z + 5);
      context.lineTo(x - 5, z);
      context.closePath();
      context.fill();
      context.stroke();
    }
    context.fillStyle = '#f4efe2';
    for (const slot of startSlotsOf(map)) {
      const { x, z } = previewPoint(map, slot);
      context.beginPath();
      context.arc(x, z, 3.5, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }
  }, [map]);
  return (
    <canvas
      ref={canvas}
      className="setup-map-preview"
      width={PREVIEW_SIZE}
      height={PREVIEW_SIZE}
      aria-hidden="true"
    />
  );
}

/** The skirmish maps to choose from, one card each. */
export function MapPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="setup-maps" role="group" aria-label="Map">
      {SKIRMISH_MAPS.map(({ map, description }) => (
        <button
          key={map.id}
          type="button"
          className="setup-map"
          aria-pressed={map.id === value}
          disabled={disabled}
          onClick={() => onChange(map.id)}
        >
          <MapPreview map={map} />
          <span className="setup-map-text">
            <strong>{map.name}</strong>
            <span className="setup-muted">
              {startSlotsOf(map).length > 1 ? `2–${startSlotsOf(map).length} players` : '1 player'}
            </span>
            <span>{description}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
