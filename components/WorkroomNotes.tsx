'use client';

import {useRef, useState} from 'react';
import {
  captureTasks,
  isMeetingTask,
  noteDayLabel,
  noteProject,
  WorkNote,
  WorkTask,
} from '@/lib/workroom';
import {Icon} from './WorkUI';
import ProjectPicker from './ProjectPicker';

type Props = {
  notes: WorkNote[];
  tasks: WorkTask[];
  projects: string[];
  selected: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onEdit: (id: string, patch: Partial<WorkNote>) => boolean;
  onRemove: (id: string) => void;
  onProject: (name: string, id: string) => string | null;
  onActions: (note: WorkNote, items: WorkTask[]) => boolean;
  onTask: (id: string) => void;
  onToggle: (task: WorkTask) => void;
};

export default function WorkroomNotes(props: Props) {
  const {notes, tasks, selected, onCreate, onSelect} = props;
  const current = notes.find((n) => n.id === selected) || notes[0];
  if (!current)
    return (
      <div className="wr-empty small">
        <Icon name="note" size={24} />
        <h3>No notes yet</h3>
        <p>Jot something down above or open the editor.</p>
        <button className="wr-secondary" onClick={onCreate}>
          New note
        </button>
      </div>
    );
  return (
    <div className="notes-workspace">
      <div className="notes-index">
        <div className="list-heading">
          <h2>
            Notes <span>{notes.length}</span>
          </h2>
        </div>
        {notes.map((note) => (
          <button
            key={note.id}
            className={'note-index-item' + (current.id === note.id ? ' selected' : '')}
            onClick={() => onSelect(note.id)}
            aria-pressed={current.id === note.id}
          >
            <span>
              <small>{noteProject(note, tasks)}</small>
              <small>{noteDayLabel(note)}</small>
            </span>
            <strong>{note.title || 'Untitled note'}</strong>
          </button>
        ))}
      </div>
      <NoteEditor key={current.id} {...props} note={current} />
    </div>
  );
}

function NoteEditor({
  note,
  projects,
  tasks,
  onEdit,
  onProject,
  onRemove,
  onActions,
  onTask,
  onToggle,
}: Props & {note: WorkNote}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState('');
  const linked = tasks.filter((task) => task.noteId === note.id && !isMeetingTask(task));
  const project = noteProject(note, tasks);

  function addActions(text: string) {
    const items = captureTasks(
      text,
      {project, priority: 'Medium', dueAt: '', remindAt: '', noteId: note.id},
      () => crypto.randomUUID(),
    );
    if (!items.length) {
      setMessage('Select text in the note first.');
      return false;
    }
    if (!onActions(note, items)) return false;
    setMessage(items.length === 1 ? 'Linked task created.' : items.length + ' linked tasks created.');
    return true;
  }

  return (
    <section className="note-editor">
      <div className="note-editor-toolbar">
        <ProjectPicker
          label="Note project"
          value={project}
          projects={projects}
          onSelect={(next) => onEdit(note.id, {project: next})}
          onCreate={(name) => onProject(name, note.id)}
        />
        <button className="wr-icon" aria-label="Delete note" onClick={() => onRemove(note.id)}>
          <Icon name="trash" size={16} />
        </button>
      </div>
      <input
        className="note-title"
        aria-label="Note title"
        placeholder="Untitled note"
        value={note.title}
        onChange={(event) => onEdit(note.id, {title: event.target.value})}
      />
      <details className="note-schedule" open={!!note.datedAt || undefined}>
        <summary>Meeting date</summary>
        <input
          type="date"
          aria-label="Meeting date"
          value={note.datedAt || ''}
          onChange={(event) => onEdit(note.id, {datedAt: event.target.value})}
        />
      </details>
      <textarea
        ref={field}
        className="note-body"
        aria-label="Note body"
        placeholder="Write a note…"
        value={note.body}
        onChange={(event) => onEdit(note.id, {body: event.target.value})}
      />
      <div className="note-convert">
        <button
          className="wr-secondary"
          onClick={() => {
            const el = field.current;
            if (el) addActions(el.value.slice(el.selectionStart, el.selectionEnd));
          }}
        >
          <Icon name="plus" size={14} />
          Create task from selection
        </button>
        {message && <small role="status">{message}</small>}
      </div>
      <div className="linked-tasks">
        <div className="detail-section-title">
          <h3>
            Action items <span>{linked.length}</span>
          </h3>
        </div>
        {linked.map((task) => (
          <div key={task.id}>
            <button
              className={'wr-check' + (task.done ? ' checked' : '')}
              aria-label={(task.done ? 'Reopen ' : 'Complete ') + task.title}
              onClick={() => onToggle(task)}
            >
              {task.done && <Icon name="check" size={12} />}
            </button>
            <button className={task.done ? 'struck' : ''} onClick={() => onTask(task.id)}>
              {task.title}
              <Icon name="arrow" size={14} />
            </button>
          </div>
        ))}
      </div>
      <form
        className="step-add"
        onSubmit={(event) => {
          event.preventDefault();
          if (action.trim() && addActions(action)) setAction('');
        }}
      >
        <input
          aria-label="New linked action"
          value={action}
          maxLength={300}
          onChange={(event) => setAction(event.target.value)}
          placeholder="Add an action…"
        />
        <button type="submit" aria-label="Add action">
          ↵
        </button>
      </form>
    </section>
  );
}
