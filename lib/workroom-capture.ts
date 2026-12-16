import {emptyTask, WorkNote, WorkState, WorkTask} from './workroom';

export type CaptureKind = 'task' | 'note';
export type QuickEntry = {
  kind: CaptureKind;
  text: string;
  project: string;
  today: string;
};

export function taskLines(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

// A paste is a single save. Keep the original text in context when a title is too long.
export function quickItems(entry: QuickEntry, id: () => string): Pick<WorkState, 'tasks' | 'notes'> {
  const {project, today} = entry;
  const lines = taskLines(entry.text);
  if (!lines.length) return {tasks: [], notes: []};
  const capturedAt = Date.now();
  if (entry.kind === 'note') {
    const [first, ...rest] = entry.text.trim().split(/\r\n?|\n/);
    const note: WorkNote = {
      id: id(),
      project,
      title: first.trim().slice(0, 100),
      body: first.trim().length > 100 ? entry.text.trim() : rest.join('\n'),
      createdAt: new Date(capturedAt).toISOString(),
    };
    return {tasks: [], notes: [note]};
  }

  const tasks = lines.map((line, index): WorkTask => {
    const title = line.replace(/^(?:[-*•]|\d+[.)])\s+(?:\[[ xX]\]\s*)?/, '').trim() || line;
    return {
      ...emptyTask(title.slice(0, 300), id()),
      // The sync query has no insertion order. Break ties in newest-first order.
      createdAt: new Date(capturedAt - index).toISOString(),
      project,
      today,
      body: title.length > 300 ? line : '',
    };
  });
  return {tasks, notes: []};
}

export function prependItems(state: WorkState, items: Pick<WorkState, 'tasks' | 'notes'>): WorkState {
  return {
    ...state,
    tasks: items.tasks.length ? [...items.tasks, ...state.tasks] : state.tasks,
    notes: items.notes.length ? [...items.notes, ...state.notes] : state.notes,
  };
}
