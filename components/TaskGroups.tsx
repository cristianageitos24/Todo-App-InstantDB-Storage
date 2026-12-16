'use client';
import {useMemo, ReactNode} from 'react';
import {WorkTask} from '@/lib/workroom';
import {
  buildTaskList,
  emptyCopy,
  quietGroup,
  FilterChip,
  GroupBy,
  SortMode,
  Place,
} from '@/lib/workroom-views';
import {Icon} from './WorkUI';

type Props = {
  tasks: WorkTask[];
  place: Place;
  chips: FilterChip[];
  sort: SortMode;
  groupBy: GroupBy;
  showCompleted: boolean;
  today: string;
  now: number;
  renderRow: (task: WorkTask) => ReactNode;
};

export default function TaskGroups({
  tasks,
  place,
  chips,
  sort,
  groupBy,
  showCompleted,
  today,
  now,
  renderRow,
}: Props) {
  const asOf = chips.includes('overdue') ? now : 0;
  const list = useMemo(
    () =>
      buildTaskList({tasks, place, search: '', chips, sort, groupBy, showCompleted, today, now: asOf}),
    [tasks, place, chips, sort, groupBy, showCompleted, today, asOf],
  );
  const empty = emptyCopy(place, '', chips.length > 0);
  return (
    <div className="task-groups">
      {list.groups.map(([label, group]) => (
        <div className="task-group" key={label}>
          <div
            className={`group-heading ${quietGroup(place, groupBy, '', label) ? 'quiet-group' : ''} ${label === 'Completed' ? 'completed-group' : ''}`}
          >
            <span className={label.startsWith('Overdue') ? 'group-dot' : ''} />
            <h3>{label}</h3>
            <span>{group.length}</span>
          </div>
          {group.map(renderRow)}
        </div>
      ))}
      {!list.groups.length && (
        <div className="wr-empty">
          <Icon name="check" size={29} />
          <h3>{empty.title}</h3>
          <p>{empty.body}</p>
        </div>
      )}
    </div>
  );
}
