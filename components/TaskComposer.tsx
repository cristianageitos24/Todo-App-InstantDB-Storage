'use client';

import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {CaptureKind, QuickEntry, taskLines} from '@/lib/workroom-capture';
import {isSmart, Place, projectNameOf} from '@/lib/workroom-views';
import {Icon} from './WorkUI';
import ProjectPicker from './ProjectPicker';

type Props = {
  place: Place;
  projects: string[];
  today: string;
  notesView: boolean;
  focusSignal: number;
  onCreate: (entry: QuickEntry) => boolean;
  onCreateProject: (name: string) => string | null;
};

export default function TaskComposer({
  place,
  projects,
  today,
  notesView,
  focusSignal,
  onCreate,
  onCreateProject,
}: Props) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const inToday = isSmart(place, 'today');
  const defaultProject = projectNameOf(place) || 'General';
  const [kind, setKind] = useState<CaptureKind>(notesView ? 'note' : 'task');
  const [project, setProject] = useState(defaultProject);
  const [planned, setPlanned] = useState(inToday);
  const [failed, setFailed] = useState(false);
  const activeProject = projects.includes(project) ? project : defaultProject;
  const lines = taskLines(text);
  const isTask = kind === 'task';
  const hasDraft = !!text.trim();

  // A draft keeps its original destination if you look something up mid-entry.
  const previous = useRef({place, notesView});
  useEffect(() => {
    const changed = previous.current.place !== place || previous.current.notesView !== notesView;
    previous.current = {place, notesView};
    if (!changed || hasDraft) return;
    setProject(defaultProject);
    setKind(notesView ? 'note' : 'task');
    setPlanned(inToday);
  }, [place, notesView, hasDraft, inToday, defaultProject]);

  useEffect(() => {
    if (focusSignal) input.current?.focus();
  }, [focusSignal]);

  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    if (field.scrollHeight) field.style.height = field.scrollHeight + 'px';
  }, [text, focusSignal]);

  const selectProject = (name: string) => {
    setProject(name);
    input.current?.focus();
  };

  function submit(forceToday = false) {
    if (!hasDraft) return;
    const saved = onCreate({
      kind,
      text,
      project: activeProject,
      today: isTask && (planned || forceToday) ? today : '',
    });
    setFailed(!saved);
    if (saved) {
      setText('');
      setPlanned(inToday);
    }
    input.current?.focus();
  }

  const action = !isTask
    ? 'Save note'
    : lines.length > 1
      ? 'Add ' + lines.length + ' tasks'
      : 'Add task';
  return (
    <section className="quick-entry" aria-label="Quick capture">
      <div className="quick-main">
        <textarea
          ref={input}
          rows={1}
          aria-label={isTask ? 'Quick add task' : 'Quick add note'}
          placeholder={isTask ? 'Add a task or paste a list…' : 'Write a note…'}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setFailed(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            submit(event.ctrlKey || event.metaKey);
          }}
        />
        <button className="quick-submit" type="button" disabled={!hasDraft} onClick={() => submit()}>
          {action}
          <span aria-hidden="true">↵</span>
        </button>
      </div>
      <div className="quick-options">
        <div role="group" aria-label="Capture as" className="quick-kinds">
          {(['task', 'note'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={kind === option}
              onClick={() => {
                setKind(option);
                input.current?.focus();
              }}
            >
              {option === 'task' ? 'Task' : 'Note'}
            </button>
          ))}
        </div>
        {isTask && (
          <button
            type="button"
            className="quick-today"
            aria-pressed={planned}
            title="Ctrl+Enter to add for today"
            onClick={() => {
              setPlanned(!planned);
              input.current?.focus();
            }}
          >
            <Icon name="star" size={15} /> Do today
          </button>
        )}
        <ProjectPicker
          value={activeProject}
          projects={projects}
          onSelect={selectProject}
          onCreate={(name) => {
            const error = onCreateProject(name);
            if (!error) selectProject(name.trim());
            return error;
          }}
        />
      </div>
      {failed && (
        <p role="alert" className="quick-error">
          Couldn’t save. Your draft is still here. Try again.
        </p>
      )}
      {hasDraft && (
        <p className="quick-guide">
          {isTask
            ? 'Enter to add · Shift+Enter for another line · Ctrl+Enter for today'
            : 'Enter to save · Shift+Enter for a new line'}
        </p>
      )}
    </section>
  );
}
