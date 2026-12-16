import {isMeetingTask, noteProject, WorkNote, WorkTask} from './workroom';

export type SearchHit = {
  id: string;
  title: string;
  project: string;
  detail: string;
  done?: boolean;
};

function excerpt(text: string, query: string) {
  const at = text.toLowerCase().indexOf(query);
  if (at < 0) return '';
  const start = Math.max(0, at - 55);
  const end = at + query.length + 80;
  return (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

// Search the actual task, including individual meeting actions, independently
// of the last list, active filters, or the open notes editor.
export function searchWorkspace(tasks: WorkTask[], notes: WorkNote[], text: string) {
  const query = text.trim().toLowerCase();
  const results: {tasks: SearchHit[]; notes: SearchHit[]} = {tasks: [], notes: []};
  if (!query) return results;
  const matches = (value: string) => value.toLowerCase().includes(query);
  for (const task of tasks) {
    const step = task.steps.find((item) => matches(item.title));
    const detail =
      excerpt(task.body, query) || (step ? 'Checklist · ' + excerpt(step.title, query) : '');
    if (!detail && !matches(task.title) && !matches(task.project)) continue;
    // The linked note already represents the meeting title. Keep distinct
    // meeting context and project hits, as well as all matching actions.
    if (
      isMeetingTask(task) &&
      !detail &&
      notes.some(
        (note) =>
          note.id === task.noteId &&
          note.title === task.title &&
          noteProject(note, tasks) === task.project,
      )
    )
      continue;
    results.tasks.push({id: task.id, title: task.title, project: task.project, detail, done: task.done});
  }
  for (const note of notes) {
    const project = noteProject(note, tasks);
    const detail = excerpt(note.body, query);
    if (detail || matches(note.title) || matches(project)) {
      results.notes.push({id: note.id, title: note.title, project, detail});
    }
  }
  results.tasks.sort((a, b) => Number(a.done) - Number(b.done));
  return results;
}
