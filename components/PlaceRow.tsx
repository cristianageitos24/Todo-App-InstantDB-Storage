'use client';

import {isSmart, Place, SMART_PLACES} from '@/lib/workroom-views';
import ProjectPicker from './ProjectPicker';

type Props = {
  place: Place;
  projects: string[];
  projectCounts: Record<string, number>;
  todayCount: number;
  onPlace: (place: Place) => void;
  onCreate: (name: string) => string | null;
};

export default function PlaceRow({
  place,
  projects,
  projectCounts,
  todayCount,
  onPlace,
  onCreate,
}: Props) {
  return (
    <div className="place-row">
      {SMART_PLACES.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={isSmart(place, item.id)}
          onClick={() => onPlace({kind: 'smart', id: item.id})}
        >
          {item.label}
          {item.id === 'today' && todayCount > 0 && <span>{todayCount}</span>}
        </button>
      ))}
      <div className={'place-projects' + (place.kind === 'project' ? ' is-current' : '')}>
        <ProjectPicker
          label="Projects"
          value={place.kind === 'project' ? place.name : ''}
          projects={projects}
          counts={projectCounts}
          onCreate={onCreate}
          onSelect={(name) =>
            onPlace({kind: 'project', name, notes: place.kind === 'project' && place.notes})
          }
        />
      </div>
    </div>
  );
}
