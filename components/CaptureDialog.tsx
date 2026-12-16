'use client';

import {useState} from 'react';
import {
  captureMeeting,
  captureTasks,
  groupCapturePreview,
  isMeetingTask,
  parseCapture,
  Priority,
  WorkNote,
  WorkTask,
} from '@/lib/workroom';
import {Icon, Modal} from './WorkUI';
import CaptureActionItems from './CaptureActionItems';
import ProjectPicker from './ProjectPicker';
import {ReminderPresets} from './TaskDetails';

type Props = {
  modal: 'capture' | 'newTask';
  project: string;
  projects: string[];
  today: string;
  inToday: boolean;
  due: string;
  onClose: () => void;
  onProject: (name: string) => string | null;
  onSave: (tasks: WorkTask[], note: WorkNote | null) => boolean;
  setToast: (text: string) => void;
};

export default function CaptureDialog({
  modal,
  project,
  projects,
  today,
  inToday,
  due,
  onClose,
  onProject,
  onSave,
  setToast,
}: Props) {
  const [captureTitle, setCaptureTitle] = useState('');
  const [captureNotes, setCaptureNotes] = useState('');
  const [captureText, setCaptureText] = useState('');
  const [captureProject, setCaptureProject] = useState(project);
  const [capturePriority, setCapturePriority] = useState<Priority>('Medium');
  const [captureDue, setCaptureDue] = useState(due);
  const [captureReminder, setCaptureReminder] = useState('');
  const [captureDatedAt, setCaptureDatedAt] = useState(today);
  const [planned, setPlanned] = useState(inToday);
  const [failed, setFailed] = useState(false);
  const capturePreview = parseCapture(captureText);
  const captureCount = capturePreview.filter((l, i) => l.indent === 0 || i === 0).length;

  function saveCapture() {
    const note: WorkNote | null =
      modal === 'capture'
        ? {
            id: crypto.randomUUID(),
            title: captureTitle.trim() || 'Untitled meeting',
            body: captureNotes,
            createdAt: new Date().toISOString(),
            project: captureProject,
            ...(captureDatedAt ? {datedAt: captureDatedAt} : {}),
          }
        : null;
    const options = {
      project: captureProject,
      priority: capturePriority,
      dueAt: captureDue,
      remindAt: captureReminder,
      noteId: note?.id || null,
    };
    const id = () => crypto.randomUUID();
    const tasks =
      note && captureCount
        ? captureMeeting(captureText, {...options, title: note.title}, id)
        : captureTasks(captureText, options, id);
    const items = planned ? tasks.map((task) => (isMeetingTask(task) ? task : {...task, today})) : tasks;
    if (!onSave(items, note)) setFailed(true);
  }

  return (
    <Modal
      title={modal === 'capture' ? 'Capture a meeting' : 'Capture your next steps'}
      onClose={onClose}
      wide
    >
      <form
        className="capture-form"
        onSubmit={(e) => {
          e.preventDefault();
          saveCapture();
        }}
      >
        {modal === 'capture' && (
          <>
            <label>
              Meeting title
              <input
                value={captureTitle}
                onChange={(e) => setCaptureTitle(e.target.value)}
                placeholder="e.g. Monday project check-in"
                maxLength={300}
              />
            </label>
            <label>
              Meeting notes
              <textarea
                value={captureNotes}
                onChange={(e) => setCaptureNotes(e.target.value)}
                placeholder="e.g. Decisions, open questions, and context"
                rows={3}
              />
            </label>
            <label>
              Meeting date
              <input
                type="date"
                value={captureDatedAt}
                onChange={(e) => setCaptureDatedAt(e.target.value)}
              />
            </label>
          </>
        )}
        <CaptureActionItems value={captureText} onChange={setCaptureText} count={captureCount} />
        <p className="field-hint">
          Press Enter for a new action item. Tab indents checklist items and sub-items.
        </p>
        <label className="capture-today">
          <input
            type="checkbox"
            checked={planned}
            onChange={(event) => setPlanned(event.target.checked)}
          />
          Do today
        </label>
        <details className="capture-options" open={!!captureDue || undefined}>
          <summary>
            <span>Schedule & details</span>
            <Icon name="chevron" size={14} />
          </summary>
          <div className="capture-fields">
            <label>
              Project
              <ProjectPicker
                value={captureProject}
                projects={projects}
                onSelect={setCaptureProject}
                onCreate={(name) => {
                  const error = onProject(name);
                  if (!error) setCaptureProject(name.trim().slice(0, 80));
                  return error;
                }}
              />
            </label>
            <label>
              Priority
              <select
                value={capturePriority}
                onChange={(e) => setCapturePriority(e.target.value as Priority)}
              >
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
            </label>
            <label>
              Due date
              <input
                type="datetime-local"
                value={captureDue}
                onChange={(e) => setCaptureDue(e.target.value)}
              />
            </label>
            <label>
              Reminder
              <input
                type="datetime-local"
                value={captureReminder}
                onChange={(e) => setCaptureReminder(e.target.value)}
              />
            </label>
          </div>
          <ReminderPresets
            dueAt={captureDue}
            remindAt={captureReminder}
            onRemind={setCaptureReminder}
            onMissingDue={() => setToast('Set a due date first.')}
          />
        </details>
        {capturePreview.length > 0 && (
          <div className="capture-preview">
            <strong>
              {modal === 'capture'
                ? `1 meeting · ${captureCount} action item${captureCount === 1 ? '' : 's'} · ${capturePreview.length - captureCount} checklist items`
                : `${captureCount} separate task${captureCount === 1 ? '' : 's'} · ${capturePreview.length - captureCount} checklist items`}
            </strong>
            {groupCapturePreview(capturePreview).map((item, i) => (
              <article className="capture-preview-item" key={i}>
                <div className="capture-preview-main">
                  <span className="capture-preview-num">{i + 1}</span>
                  <span>{item.title}</span>
                </div>
                {item.steps.map((step, j) => (
                  <div
                    className="capture-preview-step"
                    key={j}
                    style={{paddingLeft: Math.min(step.indent * 8, 96)}}
                  >
                    <Icon name="sub" size={13} />
                    {step.title}
                  </div>
                ))}
              </article>
            ))}
          </div>
        )}
        {failed && (
          <p className="wr-error" role="alert">
            Couldn’t save. Your draft is still here.
          </p>
        )}
        <div className="modal-actions">
          <span>Reminders run while this page is open.</span>
          <button
            className="wr-primary"
            disabled={
              modal === 'newTask'
                ? !captureCount
                : !captureCount && !captureTitle.trim() && !captureNotes.trim()
            }
            type="submit"
          >
            {modal === 'capture' ? 'Save meeting & tasks' : 'Create tasks'}
            <Icon name="arrow" size={15} />
          </button>
        </div>
      </form>
    </Modal>
  );
}
