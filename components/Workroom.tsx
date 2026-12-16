'use client';
import {useEffect, useRef, useState, useMemo} from 'react';
import {
  addBundleChild,
  deleteProject,
  groupTasks,
  groupingProject,
  isBundleTask,
  isGroupTask,
  noteProject,
  isTodayEntry,
  isMeetingTask,
  isMeetingComplete,
  childTasks,
  restoreProject,
  withNoteActions,
  applyMeetingCompletion,
  selectionSpansProjects,
  syncMeetingParents,
  ungroupTasks,
  applyDueChange,
  calendarDay,
  createProjectName,
  dueAtForDay,
  focusMinutes,
  isRepeatFreq,
  isWorkState,
  rescheduleToDay,
  rollRepeatingTask,
  skipRepeat,
  toLocalDateTime,
  WorkNote,
  WorkState,
  WorkTask,
} from '@/lib/workroom';
import {
  FilterChip,
  GroupBy,
  isSmart,
  isNotesPlace,
  isTaskSurface,
  loadListPrefs,
  parsePlace,
  placeId,
  placeTitle,
  Place,
  projectNameOf,
  projectOpenCounts,
  saveListPrefs,
  SmartPlace,
  SortMode,
  tasksPlace,
} from '@/lib/workroom-views';
import {Icon, Modal} from './WorkUI';
import CaptureDialog from './CaptureDialog';
import WorkroomNotes from './WorkroomNotes';
import WorkspaceHeader from './WorkspaceHeader';
import WorkspaceSearch from './WorkspaceSearch';
import {prependItems, quickItems, QuickEntry} from '@/lib/workroom-capture';
import CreateMenu from './CreateMenu';
import DisplayMenu, {ActiveChips} from './DisplayMenu';
import PlaceRow from './PlaceRow';
import ProjectPicker from './ProjectPicker';
import TaskComposer from './TaskComposer';
import TaskDetails from './TaskDetails';
import TaskGroups from './TaskGroups';
import WorkTaskRow from './WorkTaskRow';
import WorkroomCalendar from './WorkroomCalendar';
import {useWorkroomClock} from '@/lib/use-workroom-clock';
import {useWorkroomStore} from '@/lib/use-workroom-store';
import {WorkroomAccount} from './WorkroomAccount';

function when(value: string, now: number) {
  if (!value) return 'No date';
  const d = new Date(value),
    today = toLocalDateTime(new Date(now)).slice(0, 10);
  const date = value.slice(0, 10);
  return `${date === today ? 'Today' : d.toLocaleDateString('en-US', {month: 'short', day: 'numeric'})}, ${d.toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'})}`;
}
function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0')}`;
}
export default function Workroom({userId, email}: {userId: string | null; email?: string}) {
  const {data, setData, saveError, status, retry, importDevice, restoreBackup, pending} =
    useWorkroomStore(userId);

  const [place, setPlace] = useState<Place>(tasksPlace());
  const [selected, setSelected] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [chips, setChips] = useState<FilterChip[]>([]);
  const [sort, setSort] = useState<SortMode>('recommended');
  const [modal, setModal] = useState<'capture' | 'settings' | 'newTask' | 'project' | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [toast, setToast] = useState('');
  const {now, permission, notifyPermission} = useWorkroomClock(data, setData, setToast, setSelected);
  const [noteId, setNoteId] = useState<string | null>(null);
  const [initialDue, setInitialDue] = useState('');
  const [projectName, setProjectName] = useState('');
  const [receipt, setReceipt] = useState<{
    kind: 'task' | 'note';
    id: string;
    project: string;
    count: number;
  } | null>(null);
  const [monthDay, setMonthDay] = useState('');
  const [undo, setUndo] = useState<WorkTask[] | null>(null);
  const [calUndo, setCalUndo] = useState<{
    id: string;
    dueAt: string;
    remindAt: string;
    notifiedAt: string;
  } | null>(null);
  const [projectUndo, setProjectUndo] = useState<{
    name: string;
    taskIds: string[];
    noteIds: string[];
  } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showCompleted, setShowCompleted] = useState(false);
  const [grouping, setGrouping] = useState(false);
  const [groupPick, setGroupPick] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupBy, setGroupBy] = useState<GroupBy>('none');
  const [composerFocus, setComposerFocus] = useState(0);
  const [pendingPlace, setPendingPlace] = useState<string | null>(null);
  const [prefsReady, setPrefsReady] = useState(false);
  const lastTaskPlace = useRef<Place>(tasksPlace());
  const searchRef = useRef<HTMLInputElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const prefs = loadListPrefs();
    if (prefs) {
      setSort(prefs.sort);
      setGroupBy(prefs.groupBy);
      setShowCompleted(prefs.showCompleted);
      setPendingPlace(prefs.place);
    }
    setPrefsReady(true);
  }, []);
  useEffect(() => {
    if (!data || pendingPlace === null) return;
    const next = parsePlace(pendingPlace, data.projects);
    setPlace(next);
    if (isTaskSurface(next))
      lastTaskPlace.current = next.kind === 'project' ? {kind: 'project', name: next.name} : next;
    setPendingPlace(null);
  }, [data, pendingPlace]);
  useEffect(() => {
    if (!prefsReady || pendingPlace !== null) return;
    saveListPrefs({place: placeId(place), sort, groupBy, showCompleted});
  }, [place, sort, groupBy, showCompleted, prefsReady, pendingPlace]);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (modal || selected || alertsOpen || event.isComposing || event.defaultPrevented) return;
      const command = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (command && key === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (command && event.shiftKey && key === 'm') {
        event.preventDefault();
        setInitialDue('');
        setModal('capture');
      } else if (key === 'escape' && grouping) {
        setGrouping(false);
        setGroupPick([]);
        setGroupName('');
      } else if (
        !command &&
        !event.altKey &&
        key === 'q' &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest('input,textarea,select,[contenteditable]')
        )
      ) {
        event.preventDefault();
        setSearch('');
        setComposerFocus((n) => n + 1);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [modal, selected, alertsOpen, grouping]);
  useEffect(() => {
    if (!receipt) return;
    const id = setTimeout(() => setReceipt(null), 6000);
    return () => clearTimeout(id);
  }, [receipt]);
  useEffect(() => {
    if (data && place.kind === 'project' && !data.projects.includes(place.name)) {
      lastTaskPlace.current = tasksPlace();
      setPlace(tasksPlace());
    }
  }, [data, place]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const today = toLocalDateTime(new Date(now)).slice(0, 10);
  const currentProject = projectNameOf(place);

  const {projectCounts, todayCount} = useMemo(() => {
    const tasks = data?.tasks || [];
    return {
      projectCounts: projectOpenCounts(tasks, data?.projects || []),
      todayCount: tasks.filter((t) => isTodayEntry(t, today) && !t.done).length,
    };
  }, [data?.tasks, data?.projects, today]);
  const visibleNotes = useMemo(() => {
    const notes = data?.notes || [];
    if (!currentProject) return notes;
    return notes.filter((note) => noteProject(note, data?.tasks || []) === currentProject);
  }, [data?.tasks, data?.notes, currentProject]);
  if (!data)
    return (
      <div className="wr-loading">
        <span>W</span>
        {saveError || 'Opening your workspace…'}
        {saveError && <button onClick={() => window.location.reload()}>Reload</button>}
      </div>
    );
  const tasks = data.tasks;

  const currentTask = tasks.find((t) => t.id === selected);
  const unread = data.alerts.filter((a) => !a.read).length;
  const timerTask = tasks.find((t) => t.id === data.timer?.taskId);
  const timerSeconds = data.timer
    ? data.timer.endsAt
      ? Math.max(0, Math.ceil((data.timer.endsAt - now) / 1000))
      : data.timer.remaining
    : 0;
  const taskSurface = isTaskSurface(place);
  const query = search.trim();
  const notesView = isNotesPlace(place);

  const change = (fn: (d: WorkState) => WorkState) => setData((d) => (d ? fn(d) : d));
  const patchTask = (id: string, patch: Partial<WorkTask>) => {
    let rolled = false;
    change((d) => {
      const current = d.tasks.find((t) => t.id === id);
      if (!current) return d;
      const at = typeof patch.completedAt === 'string' ? patch.completedAt : new Date().toISOString();
      if (
        isBundleTask(current) &&
        patch.done !== undefined &&
        patch.done !== isMeetingComplete(d.tasks, current.id)
      ) {
        const nextTasks = applyMeetingCompletion(d.tasks, current, patch.done, at);
        const timed =
          d.timer &&
          (d.timer.taskId === id ||
            childTasks(d.tasks, current.id).some((c) => c.id === d.timer?.taskId));
        return {...d, tasks: nextTasks, timer: patch.done && timed ? null : d.timer};
      }
      let nextTasks = d.tasks.map((t) => (t.id === id ? {...t, ...patch} : t));
      if (patch.done === true && !current.done && isRepeatFreq(current.repeat) && current.dueAt) {
        nextTasks = [rollRepeatingTask(current, crypto.randomUUID()), ...nextTasks];
        rolled = true;
      }
      nextTasks = syncMeetingParents(nextTasks, at);
      const notes =
        patch.title != null && isMeetingTask(current) && current.noteId
          ? d.notes.map((n) => (n.id === current.noteId ? {...n, title: patch.title || n.title} : n))
          : d.notes;
      return {
        ...d,
        tasks: nextTasks,
        notes,
        timer: patch.done && d.timer?.taskId === id ? null : d.timer,
      };
    });
    if (rolled) setToast('Completed. Next occurrence is on the calendar.');
  };

  const go = (next: Place) => {
    setPlace(next);
    setSearch('');
    setChips([]);
    setReceipt(null);
    setGrouping(false);
    setGroupPick([]);
    setGroupName('');
    if (isTaskSurface(next))
      lastTaskPlace.current = next.kind === 'project' ? {kind: 'project', name: next.name} : next;
  };
  const goSmart = (id: SmartPlace) => go({kind: 'smart', id});
  function openNote(id: string) {
    setSelected(null);
    setNoteId(id);
    const note = data?.notes.find((item) => item.id === id);
    if (currentProject && note && noteProject(note, tasks) === currentProject)
      go({kind: 'project', name: currentProject, notes: true});
    else goSmart('notes');
  }

  function saveQuick(entry: QuickEntry) {
    const items = quickItems(entry, () => crypto.randomUUID());
    if (!change((state) => prependItems(state, items))) return false;
    const first = items.notes[0] || items.tasks[0];
    if (entry.kind === 'note') setNoteId(first.id);
    const elsewhere =
      entry.kind === 'note'
        ? !notesView
        : notesView ||
          !taskSurface ||
          isSmart(place, 'done') ||
          isSmart(place, 'upcoming') ||
          (isSmart(place, 'today') && !entry.today) ||
          chips.length > 0;
    if (elsewhere || (currentProject && entry.project !== currentProject)) {
      setReceipt({
        kind: entry.kind,
        id: first.id,
        project: entry.project,
        count: items.tasks.length || 1,
      });
    } else setReceipt(null);
    return true;
  }
  const startTimer = (t: WorkTask) => {
    if (isBundleTask(t)) {
      setToast(
        isMeetingTask(t)
          ? 'Choose an action item to start a focus session.'
          : 'Choose a task in this group to start a focus session.',
      );
      return;
    }
    if (
      data.timer &&
      data.timer.taskId !== t.id &&
      !window.confirm('Replace the current focus timer with this task?')
    )
      return;
    const minutes = focusMinutes(t.minutes);
    change((d) => ({
      ...d,
      timer: {taskId: t.id, remaining: minutes * 60, endsAt: Date.now() + minutes * 60000},
    }));
    setToast(`${minutes}-minute focus session started.`);
  };
  const addProject = (
    name: string,
    options?: {assignToTaskId?: string; assignToNoteId?: string; navigate?: boolean; notes?: boolean},
  ) => {
    const result = createProjectName(name, data.projects);
    if (!result.ok) return result.error;
    const saved = change((d) => ({
      ...d,
      projects: [...d.projects, result.name],
      tasks: options?.assignToTaskId
        ? d.tasks.map((t) => (t.id === options.assignToTaskId ? {...t, project: result.name} : t))
        : d.tasks,
      notes: options?.assignToNoteId
        ? d.notes.map((n) => (n.id === options.assignToNoteId ? {...n, project: result.name} : n))
        : d.notes,
    }));
    if (!saved) return 'Could not save this project. Try again.';
    if (options?.navigate) {
      go({kind: 'project', name: result.name, notes: options.notes});
      setComposerFocus((n) => n + 1);
    }
    return null;
  };
  const removeProject = () => {
    if (!currentProject || currentProject === 'General') return;
    if (!window.confirm('Delete “' + currentProject + '”? Its tasks and notes will move to General.'))
      return;
    const result = deleteProject(data, currentProject);
    if (!result.ok) {
      setToast(result.error);
      return;
    }
    if (!change(() => result.state)) return;
    setProjectUndo({name: currentProject, taskIds: result.moved, noteIds: result.movedNotes});
    setUndo(null);
    setCalUndo(null);
    go(tasksPlace());
    setToast('Project deleted. Tasks and notes kept in General.');
  };
  const addMeetingAction = (title: string) => {
    if (!currentTask || !isBundleTask(currentTask)) return;
    change((d) => addBundleChild(d, currentTask.id, title, () => crypto.randomUUID()));
  };
  const toggleTask = (t: WorkTask) => {
    if (isBundleTask(t)) {
      const complete = !isMeetingComplete(tasks, t.id);
      patchTask(t.id, {done: complete, completedAt: complete ? new Date().toISOString() : ''});
      if (complete && childTasks(tasks, t.id).some((c) => !c.done && isRepeatFreq(c.repeat) && c.dueAt))
        return;
      setToast(
        complete
          ? isMeetingTask(t)
            ? 'Meeting and action items completed.'
            : 'Group completed.'
          : isMeetingTask(t)
            ? 'Meeting reopened.'
            : 'Group reopened.',
      );
      return;
    }
    patchTask(t.id, {
      done: !t.done,
      completedAt: t.done ? '' : new Date().toISOString(),
      ...(!t.done ? {steps: t.steps.map((s) => ({...s, done: true}))} : {}),
    });
    if (!t.done && isRepeatFreq(t.repeat) && t.dueAt) return;
    setToast(t.done ? 'Task reopened.' : 'Task and checklist completed.');
  };
  const removeTask = () => {
    if (!currentTask) return;
    const bundled = isBundleTask(currentTask);
    const removed = bundled ? [currentTask, ...childTasks(tasks, currentTask.id)] : [currentTask];
    if (
      bundled &&
      removed.length > 1 &&
      !window.confirm(
        `Delete this ${isMeetingTask(currentTask) ? 'meeting' : 'group'} and ${removed.length - 1} task${removed.length === 2 ? '' : 's'}?`,
      )
    )
      return;
    setUndo(removed);
    const ids = new Set(removed.map((t) => t.id));
    change((d) => ({
      ...d,
      tasks: syncMeetingParents(d.tasks.filter((t) => !ids.has(t.id))),
      timer: d.timer && ids.has(d.timer.taskId) ? null : d.timer,
    }));
    setSelected(null);
    setToast(
      isMeetingTask(currentTask)
        ? 'Meeting deleted. You can undo this below.'
        : isGroupTask(currentTask)
          ? 'Group deleted. You can undo this below.'
          : 'Task deleted. You can undo this below.',
    );
  };
  const dissolveGroup = () => {
    if (!currentTask || !isGroupTask(currentTask)) return;
    const id = currentTask.id;
    change((d) => ungroupTasks(d, id));
    setSelected(null);
    setToast('Group removed. Tasks are back in the list.');
  };
  const groupingProjectName = currentProject || '';
  const submitGroup = () => {
    if (
      selectionSpansProjects(data.tasks, groupPick) &&
      !window.confirm(`Move these into ${groupingProject(data.tasks, groupPick, groupingProjectName)}?`)
    )
      return;
    const result = groupTasks(
      data,
      groupPick,
      groupName,
      () => crypto.randomUUID(),
      groupingProjectName,
    );
    if (!result.ok) {
      setToast(result.error);
      return;
    }
    change(() => result.state);
    setExpanded((e) => ({...e, [result.groupId]: true}));
    setGrouping(false);
    setGroupPick([]);
    setGroupName('');
    setSelected(result.groupId);
    setToast('Group created.');
  };
  const openCapture = (type: 'capture' | 'newTask', due = '') => {
    setInitialDue(due);
    setModal(type);
  };
  const saveCapture = (added: WorkTask[], newNote: WorkNote | null) => {
    if (!change((d) => prependItems(d, {tasks: added, notes: newNote ? [newNote] : []}))) return false;
    const parent = added.find(isMeetingTask);
    if (parent) setExpanded((e) => ({...e, [parent.id]: true}));
    if (isSmart(place, 'calendar') && added[0]?.dueAt) setMonthDay(calendarDay(added[0].dueAt));
    if (newNote && !added.length) openNote(newNote.id);
    setModal(null);
    const count = added.filter((t) => !isMeetingTask(t)).length;
    setToast(
      (newNote ? 'Meeting saved. ' : '') +
        (count ? count + (count === 1 ? ' task added.' : ' tasks added.') : ''),
    );
    return true;
  };
  const addNote = () => {
    const note: WorkNote = {
      id: crypto.randomUUID(),
      title: '',
      body: '',
      project: currentProject || 'General',
      createdAt: new Date().toISOString(),
    };
    if (change((d) => prependItems(d, {tasks: [], notes: [note]}))) setNoteId(note.id);
  };
  const removeNote = (id: string) => {
    if (!window.confirm('Delete this note? Linked tasks will be kept.')) return;
    if (
      change((d) => ({
        ...d,
        notes: d.notes.filter((n) => n.id !== id),
        tasks: d.tasks.map((t) => (t.noteId === id ? {...t, noteId: null} : t)),
      }))
    )
      setNoteId(null);
  };
  const patchNote = (noteId: string, patch: Partial<WorkNote>) =>
    change((d) => ({
      ...d,
      notes: d.notes.map((n) => (n.id === noteId ? {...n, ...patch} : n)),
      tasks:
        patch.title != null
          ? d.tasks.map((t) =>
              isMeetingTask(t) && t.noteId === noteId ? {...t, title: patch.title || t.title} : t,
            )
          : d.tasks,
    }));
  const backup = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = `workroom-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast('Workspace backup exported.');
  };

  const isRowExpanded = (t: WorkTask) => !!expanded[t.id];

  const renderRow = (t: WorkTask) => (
    <WorkTaskRow
      key={t.id}
      task={t}
      tasks={tasks}
      notes={data.notes}
      now={now}
      today={today}
      selected={selected}
      isExpanded={isRowExpanded}
      onStepsChange={patchTask}
      fromTitle={isSmart(place, 'today') || currentProject ? parentTaskTitle(t) : undefined}
      when={when}
      onToggle={toggleTask}
      onOpen={setSelected}
      onExpand={(id) => setExpanded((e) => ({...e, [id]: !e[id]}))}
      onToday={(item) => patchTask(item.id, {today: item.today === today ? '' : today})}
      onNote={openNote}
      onProject={(name) => go({kind: 'project', name})}
      currentProject={currentProject}
      onPriority={(item, priority) => patchTask(item.id, {priority})}
      grouping={grouping}
      picked={groupPick.includes(t.id)}
      onPick={(id) =>
        setGroupPick((current) =>
          current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
        )
      }
    />
  );
  function parentTaskTitle(t: WorkTask) {
    const parent = t.parentId ? tasks.find((x) => x.id === t.parentId) : undefined;
    return parent?.title || undefined;
  }
  const openProjectModal = () => {
    setProjectName('');
    setModal('project');
  };
  const startGrouping = () => {
    setGrouping(true);
    setGroupPick([]);
    setGroupName('');
  };
  const focusComposer = () => {
    setSearch('');
    setComposerFocus((n) => n + 1);
  };
  return (
    <div className="workroom">
      <div className="wr-main">
        <WorkspaceHeader
          active={taskSurface ? 'tasks' : notesView ? 'notes' : 'calendar'}
          onTasks={() => {
            if (!taskSurface) go(lastTaskPlace.current);
            else if (place.kind === 'project' && place.notes) go({kind: 'project', name: place.name});
            else if (query) go(place);
          }}
          onNotes={() => goSmart('notes')}
          onCalendar={() => {
            if (!isSmart(place, 'calendar')) setMonthDay(today);
            goSmart('calendar');
          }}
          search={search}
          setSearch={setSearch}
          searchRef={searchRef}
          unread={unread}
          onAlerts={() => setAlertsOpen(true)}
          onSettings={() => setModal('settings')}
        />
        <main className="wr-content">
          {saveError && (
            <div className="wr-error" role="alert">
              {saveError}
              <button onClick={retry}>Retry</button>
              <button onClick={() => setModal('settings')}>Settings</button>
            </div>
          )}
          <div className="workspace-heading">
            <h1>{placeTitle(place, query)}</h1>
            {!query && (
              <div className="heading-actions">
                {notesView ? (
                  <button className="wr-secondary" onClick={addNote}>
                    <Icon name="plus" size={16} />
                    New note
                  </button>
                ) : isSmart(place, 'calendar') ? (
                  <button
                    className="wr-secondary"
                    onClick={() => openCapture('newTask', dueAtForDay(monthDay || today))}
                  >
                    <Icon name="plus" size={16} />
                    Add to calendar
                  </button>
                ) : (
                  <CreateMenu
                    onAddTask={focusComposer}
                    onAddSeveral={() => openCapture('newTask')}
                    onCaptureMeeting={() => openCapture('capture')}
                    onNewProject={openProjectModal}
                    onMakeGroup={startGrouping}
                    onDeleteProject={
                      currentProject && currentProject !== 'General' ? removeProject : undefined
                    }
                  />
                )}
              </div>
            )}
          </div>
          {!query && taskSurface && (
            <div className="place-toolbar">
              <PlaceRow
                place={place}
                projects={data.projects}
                projectCounts={projectCounts}
                todayCount={todayCount}
                onPlace={go}
                onCreate={(name) => addProject(name, {navigate: true, notes: notesView})}
              />
              {!notesView && (
                <DisplayMenu
                  place={place}
                  sort={sort}
                  groupBy={groupBy}
                  chips={chips}
                  showCompleted={showCompleted}
                  onSort={setSort}
                  onGroupBy={setGroupBy}
                  onChips={setChips}
                  onShowCompleted={setShowCompleted}
                />
              )}
              <ActiveChips
                chips={chips}
                onRemove={(chip) => setChips((current) => current.filter((item) => item !== chip))}
                onClear={() => setChips([])}
              />
            </div>
          )}
          {!query && place.kind === 'project' && (
            <div className="project-sections" role="group" aria-label="Project content">
              <button aria-pressed={!notesView} onClick={() => go({kind: 'project', name: place.name})}>
                Tasks <small>{projectCounts[place.name]}</small>
              </button>
              <button
                aria-pressed={notesView}
                onClick={() => go({kind: 'project', name: place.name, notes: true})}
              >
                Notes <small>{visibleNotes.length}</small>
              </button>
            </div>
          )}
          {!query && isSmart(place, 'notes') && (
            <div className="notes-projects">
              <ProjectPicker
                label="Filter by project"
                value=""
                projects={data.projects}
                onSelect={(name) => go({kind: 'project', name, notes: true})}
                onCreate={(name) => addProject(name, {navigate: true, notes: true})}
              />
            </div>
          )}
          <div hidden={!!query}>
            <TaskComposer
              place={place}
              projects={data.projects}
              today={today}
              notesView={notesView}
              focusSignal={composerFocus}
              onCreate={saveQuick}
              onCreateProject={(name) => addProject(name)}
            />
            {receipt && (
              <div className="quick-receipt" role="status">
                <span>
                  {receipt.kind === 'note'
                    ? 'Note'
                    : receipt.count === 1
                      ? 'Task'
                      : receipt.count + ' tasks'}{' '}
                  added to {receipt.project}
                </span>
                <button
                  onClick={() => {
                    setReceipt(null);
                    if (receipt.kind === 'note') openNote(receipt.id);
                    else if (receipt.count === 1) setSelected(receipt.id);
                    else go({kind: 'project', name: receipt.project});
                  }}
                >
                  Open
                </button>
              </div>
            )}
          </div>
          {query ? (
            <WorkspaceSearch
              tasks={tasks}
              notes={data.notes}
              query={query}
              onTask={setSelected}
              onNote={openNote}
            />
          ) : isSmart(place, 'calendar') ? (
            <WorkroomCalendar
              tasks={tasks}
              notes={data.notes}
              projects={data.projects}
              now={now}
              selectedDay={monthDay || today}
              onSelectDay={setMonthDay}
              onOpenTask={setSelected}
              onOpenNote={openNote}
              onAddForDay={(day) => openCapture('newTask', dueAtForDay(day))}
              onInbox={() => goSmart('inbox')}
              onReschedule={(id, day) => {
                const task = tasks.find((t) => t.id === id);
                if (!task) return;
                setCalUndo({
                  id,
                  dueAt: task.dueAt,
                  remindAt: task.remindAt,
                  notifiedAt: task.notifiedAt,
                });
                setUndo(null);
                patchTask(id, applyDueChange(task, rescheduleToDay(task.dueAt, day)));
                setToast(
                  `Moved to ${new Date(`${day}T12:00`).toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'})}.`,
                );
              }}
              onSkip={(id) => {
                const task = tasks.find((t) => t.id === id);
                if (!task) return;
                setCalUndo({
                  id,
                  dueAt: task.dueAt,
                  remindAt: task.remindAt,
                  notifiedAt: task.notifiedAt,
                });
                setUndo(null);
                patchTask(id, skipRepeat(task));
                setToast('Skipped this occurrence.');
              }}
            />
          ) : notesView ? (
            <WorkroomNotes
              notes={visibleNotes}
              tasks={tasks}
              projects={data.projects}
              selected={noteId}
              onEdit={patchNote}
              onSelect={setNoteId}
              onCreate={addNote}
              onRemove={removeNote}
              onProject={(name, id) => addProject(name, {assignToNoteId: id})}
              onTask={setSelected}
              onToggle={toggleTask}
              onActions={(note, items) =>
                change((d) => ({
                  ...d,
                  tasks: withNoteActions(d.tasks, note, items, () => crypto.randomUUID()),
                }))
              }
            />
          ) : (
            <div className="task-workspace">
              <section className="work-list">
                {grouping && (
                  <div className="group-select-bar" role="region" aria-label="Combine selected tasks">
                    <span>{groupPick.length} selected</span>
                    <input
                      aria-label="Group name"
                      value={groupName}
                      maxLength={80}
                      placeholder="Group name"
                      onChange={(e) => setGroupName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          submitGroup();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="wr-secondary"
                      disabled={groupPick.length < 2}
                      onClick={submitGroup}
                    >
                      Combine into a group
                    </button>
                    <button
                      type="button"
                      className="wr-text"
                      onClick={() => {
                        setGrouping(false);
                        setGroupPick([]);
                        setGroupName('');
                      }}
                    >
                      Done
                    </button>
                  </div>
                )}
                <TaskGroups
                  tasks={tasks}
                  place={place}
                  chips={chips}
                  sort={sort}
                  groupBy={groupBy}
                  showCompleted={showCompleted}
                  today={today}
                  now={now}
                  renderRow={renderRow}
                />
              </section>
            </div>
          )}
          <footer className="wr-footer">
            <span role="status">{status}</span>
          </footer>
        </main>
      </div>
      {currentTask && (
        <Modal
          title={isMeetingTask(currentTask) ? 'Meeting' : isGroupTask(currentTask) ? 'Group' : 'Task'}
          onClose={() => setSelected(null)}
        >
          <TaskDetails
            key={currentTask.id}
            task={currentTask}
            projects={data.projects}
            notes={data.notes}
            actions={isBundleTask(currentTask) ? childTasks(tasks, currentTask.id) : undefined}
            onChange={(patch) => patchTask(currentTask.id, patch)}
            onClose={() => setSelected(null)}
            onDelete={removeTask}
            onTimer={() => startTimer(currentTask)}
            onNote={openNote}
            onShowCalendar={(day) => {
              setMonthDay(day);
              setSelected(null);
              goSmart('calendar');
            }}
            onToggleAction={(id) => {
              const action = tasks.find((t) => t.id === id);
              if (action) toggleTask(action);
            }}
            onOpenAction={setSelected}
            onCreateProject={(name) => addProject(name, {assignToTaskId: currentTask.id})}
            onAddAction={addMeetingAction}
            onUngroup={dissolveGroup}
            onNeedDue={() => setToast('Set a due date first.')}
          />
        </Modal>
      )}
      {(modal === 'capture' || modal === 'newTask') && (
        <CaptureDialog
          modal={modal}
          today={today}
          inToday={isSmart(place, 'today')}
          project={currentProject || 'General'}
          projects={data.projects}
          due={initialDue}
          onClose={() => setModal(null)}
          onSave={saveCapture}
          onProject={addProject}
          setToast={setToast}
        />
      )}
      {modal === 'project' && (
        <Modal title="Create a project" onClose={() => setModal(null)}>
          <form
            className="capture-form"
            onSubmit={(e) => {
              e.preventDefault();
              const error = addProject(projectName, {navigate: true});
              if (error) {
                setToast(error);
                return;
              }
              setModal(null);
            }}
          >
            <label>
              Project name
              <input
                value={projectName}
                maxLength={80}
                onChange={(e) => setProjectName(e.target.value)}
                required
                placeholder="e.g. Quarterly planning"
              />
            </label>
            <div className="modal-actions">
              <button className="wr-primary" type="submit">
                Create project
              </button>
            </div>
          </form>
        </Modal>
      )}
      {alertsOpen && (
        <Modal title="Your reminders" onClose={() => setAlertsOpen(false)}>
          <div className="capture-form">
            <p className="field-hint">
              In-app reminders are active while Workroom is open. Desktop notifications: {permission}.
            </p>
            <div className="alert-tools">
              <button className="wr-secondary" onClick={notifyPermission}>
                Enable desktop notifications
              </button>
              <button
                className="wr-text"
                onClick={() =>
                  change((d) => ({...d, alerts: d.alerts.map((a) => ({...a, read: true}))}))
                }
              >
                Mark all read
              </button>
            </div>
            <div className="alert-list">
              {!data.alerts.length && (
                <p className="wr-empty">You’re all caught up. Set a reminder in any task.</p>
              )}
              {data.alerts.map((a) => (
                <article key={a.id} className={a.read ? 'read' : ''}>
                  <Icon name="bell" size={17} />
                  <div>
                    <strong>{a.title}</strong>
                    <small>{new Date(a.at).toLocaleString()}</small>
                    <div className="alert-tools">
                      {a.taskId && tasks.some((t) => t.id === a.taskId) && (
                        <button
                          className="wr-text"
                          onClick={() => {
                            setSelected(a.taskId);
                            go(tasksPlace());
                            change((d) => ({
                              ...d,
                              alerts: d.alerts.map((x) => (x.id === a.id ? {...x, read: true} : x)),
                            }));
                            setAlertsOpen(false);
                          }}
                        >
                          Open task
                        </button>
                      )}
                      {a.taskId && tasks.some((t) => t.id === a.taskId && !t.done) && (
                        <button
                          className="wr-text"
                          onClick={() => {
                            patchTask(a.taskId!, {
                              remindAt: toLocalDateTime(new Date(Date.now() + 10 * 60000)),
                              notifiedAt: '',
                            });
                            change((d) => ({
                              ...d,
                              alerts: d.alerts.map((x) => (x.id === a.id ? {...x, read: true} : x)),
                            }));
                            setToast('Reminder snoozed for 10 minutes.');
                          }}
                        >
                          Snooze 10 min
                        </button>
                      )}
                      {!a.read && (
                        <button
                          className="wr-text"
                          onClick={() =>
                            change((d) => ({
                              ...d,
                              alerts: d.alerts.map((x) => (x.id === a.id ? {...x, read: true} : x)),
                            }))
                          }
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title="Your workspace" onClose={() => setModal(null)}>
          <div className="capture-form">
            <WorkroomAccount email={email} pending={pending} importDevice={importDevice} />
            <label>
              Your name
              <input
                value={data.name}
                maxLength={80}
                onChange={(e) => change((d) => ({...d, name: e.target.value}))}
              />
            </label>
            <section className="settings-section">
              <h3>Reminders</h3>
              <p>
                Keep Workroom open for reminders and focus alerts. Desktop notifications are optional (
                {permission}).
              </p>
              <button className="wr-secondary" onClick={notifyPermission}>
                Enable desktop notifications
              </button>
            </section>
            <section className="settings-section">
              <h3>Backup</h3>
              <p>
                {userId
                  ? 'Tasks and notes sync to your account. Timers and reminder history stay on this device. Export a backup for a separate copy.'
                  : 'Your work is saved in this browser. Sign in above to sync, or export a separate backup.'}
              </p>
              <div className="alert-tools">
                <button className="wr-secondary" onClick={backup}>
                  <Icon name="download" size={15} /> Export backup
                </button>
                <button className="wr-secondary" onClick={() => importRef.current?.click()}>
                  {userId ? 'Import backup' : 'Restore backup'}
                </button>
              </div>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    if (file.size > 10 * 1024 * 1024) throw Error();
                    const restored = JSON.parse(await file.text());
                    if (!isWorkState(restored)) throw Error();
                    if (
                      !window.confirm(
                        userId
                          ? 'Add this backup to your account? Existing cloud work will be kept.'
                          : 'Replace this device workspace with the backup? A copy of the current data will be kept in this browser.',
                      )
                    )
                      return;
                    if (!restoreBackup(restored)) return;
                    setSelected(restored.tasks.find((t) => !t.done)?.id || null);
                    setNoteId(restored.notes[0]?.id || null);
                    setUndo(null);
                    setToast(userId ? 'Backup added. Waiting for sync.' : 'Workspace restored.');
                    setModal(null);
                  } catch {
                    setToast('Could not restore this file. Use a valid Workroom backup under 10 MB.');
                  }
                }}
              />
            </section>
            {(tasks.some((t) => t.sample) || data.notes.some((n) => n.sample)) && (
              <section className="settings-section">
                <h3>Make room for your work</h3>
                <p>Remove the example tasks and notes. Tasks and notes you created will stay.</p>
                <button
                  className="wr-secondary"
                  onClick={() => {
                    if (!window.confirm('Remove example tasks and notes? Your own items will stay.'))
                      return;
                    change((d) => ({
                      ...d,
                      tasks: d.tasks
                        .filter((t) => !t.sample)
                        .map((t) =>
                          d.notes.some((n) => n.sample && n.id === t.noteId) ? {...t, noteId: null} : t,
                        ),
                      notes: d.notes.filter((n) => !n.sample),
                      alerts: d.alerts.filter(
                        (a) => !d.tasks.some((t) => t.sample && t.id === a.taskId),
                      ),
                      timer: d.tasks.some((t) => t.sample && t.id === d.timer?.taskId) ? null : d.timer,
                    }));
                    setSelected(null);
                    setNoteId(null);
                    setToast('Example items removed.');
                  }}
                >
                  Remove examples
                </button>
              </section>
            )}
          </div>
        </Modal>
      )}
      {data.timer && (
        <div className="focus-bar" role="region" aria-label="Focus timer">
          <span className="focus-pulse" />
          <div>
            <small>{data.timer.endsAt ? 'FOCUS IN PROGRESS' : 'FOCUS PAUSED'}</small>
            <strong>{timerTask?.title || 'Focus session'}</strong>
          </div>
          <time>{formatTime(timerSeconds)}</time>
          <button
            className="wr-icon"
            aria-label={data.timer.endsAt ? 'Pause timer' : 'Resume timer'}
            onClick={() =>
              change((d) => ({
                ...d,
                timer: d.timer
                  ? {
                      ...d.timer,
                      remaining: d.timer.endsAt
                        ? Math.max(0, Math.ceil((d.timer.endsAt - Date.now()) / 1000))
                        : d.timer.remaining,
                      endsAt: d.timer.endsAt ? null : Date.now() + d.timer.remaining * 1000,
                    }
                  : null,
              }))
            }
          >
            <Icon name={data.timer.endsAt ? 'pause' : 'play'} />
          </button>
          <button
            className="wr-icon"
            aria-label="Stop timer"
            onClick={() => change((d) => ({...d, timer: null}))}
          >
            <Icon name="close" />
          </button>
        </div>
      )}
      {(toast || undo || calUndo || projectUndo) && (
        <div className="wr-toast" role="status">
          <span>
            {toast || (calUndo ? 'Move saved.' : projectUndo ? 'Project deleted.' : 'Task deleted.')}
          </span>
          {undo && (
            <button
              onClick={() => {
                change((d) => ({...d, tasks: [...undo, ...d.tasks]}));
                setSelected(undo[0]?.id || null);
                setUndo(null);
                setToast('Task restored.');
              }}
            >
              Undo delete
            </button>
          )}
          {calUndo && (
            <button
              onClick={() => {
                patchTask(calUndo.id, {
                  dueAt: calUndo.dueAt,
                  remindAt: calUndo.remindAt,
                  notifiedAt: calUndo.notifiedAt,
                });
                setCalUndo(null);
                setToast('Move undone.');
              }}
            >
              Undo
            </button>
          )}
          {projectUndo && (
            <button
              onClick={() => {
                change((d) =>
                  restoreProject(d, projectUndo.name, projectUndo.taskIds, projectUndo.noteIds),
                );
                go({kind: 'project', name: projectUndo.name});
                setProjectUndo(null);
                setToast('Project restored.');
              }}
            >
              Undo delete
            </button>
          )}
          <button
            aria-label="Dismiss message"
            onClick={() => {
              setToast('');
              setUndo(null);
              setCalUndo(null);
              setProjectUndo(null);
            }}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
