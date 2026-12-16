'use client';

import {useMemo} from 'react';
import {WorkNote, WorkTask} from '@/lib/workroom';
import {searchWorkspace, SearchHit} from '@/lib/workroom-search';
import {Icon} from './WorkUI';

function Highlight({text, query}: {text: string; query: string}) {
  const start = text.toLowerCase().indexOf(query.toLowerCase());
  if (start === -1) return <>{text}</>;
  const end = start + query.length;
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export default function WorkspaceSearch({
  tasks,
  notes,
  query,
  onTask,
  onNote,
}: {
  tasks: WorkTask[];
  notes: WorkNote[];
  query: string;
  onTask: (id: string) => void;
  onNote: (id: string) => void;
}) {
  const results = useMemo(() => searchWorkspace(tasks, notes, query), [tasks, notes, query]);

  function section(label: string, hits: SearchHit[], open: (id: string) => void) {
    if (!hits.length) return null;
    return (
      <section aria-label={label}>
        <h2>
          {label} <span>{hits.length}</span>
        </h2>
        {hits.map((hit) => (
          <button className="workspace-hit" key={hit.id} onClick={() => open(hit.id)}>
            <Icon name={hit.done ? 'check' : hit.done === undefined ? 'note' : 'list'} size={16} />
            <span>
              <strong>
                <Highlight text={hit.title || 'Untitled'} query={query} />
              </strong>
              {hit.done && <small> · Completed</small>}
              {hit.detail && (
                <span className="hit-detail">
                  <Highlight text={hit.detail} query={query} />
                </span>
              )}
            </span>
            <small>
              <Highlight text={hit.project} query={query} />
            </small>
          </button>
        ))}
      </section>
    );
  }
  return (
    <div className="workspace-results">
      {!results.tasks.length && !results.notes.length && (
        <p className="wr-empty" role="status">
          No matching tasks or notes.
        </p>
      )}
      {section('Tasks', results.tasks, onTask)}
      {section('Notes', results.notes, onNote)}
    </div>
  );
}
