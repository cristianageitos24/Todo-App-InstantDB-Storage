const {test} = require('node:test');
const assert = require('node:assert/strict');
const {join} = require('node:path');
const load = (name) => require(join(process.env.WORKROOM_TEST_BUILD, name + '.js'));
const {quickItems, prependItems} = load('workroom-capture');
const {searchWorkspace} = load('workroom-search');
const {emptyTask, isWorkState, noteProject, deleteProject, restoreProject, captureMeeting} =
  load('workroom');
const {itemsForPlace, placeId, parsePlace, sortItems, isNotesPlace, projectOpenCounts} =
  load('workroom-views');
const {
  blankWorkspace,
  cloudChanges,
  decodeCloud,
  mergeDevice,
  mergeMutations,
  overlayCloud,
  unconfirmedChanges,
} = load('workroom-sync');

const today = '2026-12-16';
const projects = ['General', 'Hunter', 'ERP Ideas'];
const base = () => ({...blankWorkspace(), projects});
let seq = 0;
const id = () => '00000000-0000-4000-a000-' + String(++seq).padStart(12, '0');
const add = (text, opts = {}) =>
  quickItems({text, project: 'Hunter', today: '', kind: 'task', ...opts}, id);
const device = {alerts: [], timer: null};

test('a four-line paste adds four undated tasks with one project, in order', () => {
  const items = add('Quote\r\n- Call Sam\r\n\r\n  • Draft\n4. [ ] Send');
  assert.deepEqual(
    items.tasks.map((t) => t.title),
    ['Quote', 'Call Sam', 'Draft', 'Send'],
  );
  assert.equal(items.notes.length, 0);
  assert.ok(items.tasks.every((t) => t.project === 'Hunter' && !t.today && !t.dueAt && !t.remindAt));
  assert.equal(new Set(items.tasks.map((t) => t.id)).size, 4);
  assert.ok(isWorkState(prependItems(base(), items)));
  assert.deepEqual(add('\n   \t'), {tasks: [], notes: []});
});

test('a pasted list keeps its order when sync returns records in a different order', () => {
  const state = prependItems(base(), add('Call\nConfirm\nSend'));
  const rows = overlayCloud({}, cloudChanges(base(), state, 'user', 'profile'));
  rows.todos.reverse();
  assert.deepEqual(
    decodeCloud(rows, device).tasks.map((task) => task.title),
    ['Call', 'Confirm', 'Send'],
  );
});

test('Today pins only the chosen tasks and the main list includes every project', () => {
  const planned = add('First', {today}).tasks[0];
  const other = add('Second', {project: 'ERP Ideas'}).tasks[0];
  other.createdAt = '2029-09-01T00:00:00Z';
  const tasks = [other, planned];
  const place = {kind: 'smart', id: 'tasks'};
  assert.deepEqual(itemsForPlace(tasks, place, '', today), tasks);
  assert.deepEqual(itemsForPlace(tasks, {kind: 'smart', id: 'today'}, '', today), [planned]);
  assert.equal(planned.dueAt, '');
  assert.deepEqual(sortItems(tasks, tasks, place, 'recommended', today), [planned, other]);
  assert.deepEqual(sortItems(tasks, tasks, place, 'newest', today), [other, planned]);
  assert.deepEqual(sortItems(tasks, tasks, place, 'recommended', '2026-12-17'), tasks);
});

test('note mode keeps paragraphs together and long lines survive capture', () => {
  const items = add('Forecast\nFirst item\n\nSecond item', {kind: 'note'});
  assert.equal(items.tasks.length, 0);
  assert.equal(items.notes.length, 1);
  assert.equal(items.notes[0].title, 'Forecast');
  assert.equal(items.notes[0].body, 'First item\n\nSecond item');
  const long = 'a'.repeat(380);
  assert.equal(add(long).tasks[0].body, long);
  assert.equal(add(long, {kind: 'note'}).notes[0].body, long);
});

test('a project note syncs without a task and text edits only change the note', () => {
  const state = prependItems(base(), add('Forecast\nNew figures', {kind: 'note'}));
  const changes = cloudChanges(base(), state, 'user', 'profile');
  assert.deepEqual(
    changes.map((c) => c.entity),
    ['workroomNotes', 'workroomPreferences'],
  );
  const cloud = overlayCloud({}, changes);
  const decoded = decodeCloud(cloud, device);
  assert.deepEqual(decoded.notes, state.notes);
  assert.deepEqual(decoded.projects, projects);
  const edit = {...decoded, notes: decoded.notes.map((n) => ({...n, body: 'Updated'}))};
  assert.deepEqual(
    cloudChanges(decoded, edit, 'user', 'profile').map((m) => m.entity),
    ['workroomNotes'],
  );
  const moved = {...edit, notes: edit.notes.map((n) => ({...n, project: 'ERP Ideas'}))};
  const updates = cloudChanges(edit, moved, 'user', 'profile');
  assert.equal(decodeCloud(overlayCloud(cloud, updates), device).notes[0].project, 'ERP Ideas');
  const removed = cloudChanges(decoded, base(), 'user', 'profile');
  assert.deepEqual(decodeCloud(overlayCloud(cloud, removed), device).notes, []);
  assert.deepEqual(removed.find((m) => m.entity === 'workroomPreferences').values.projects, projects);
});

test('legacy meeting notes infer their project, while arbitrary notes default to General', () => {
  const note = {id: id(), title: 'Call', body: '', createdAt: new Date().toISOString()};
  const legacy = decodeCloud(
    {workroomPreferences: [{id: 'user', projects}], workroomNotes: [note]},
    device,
  );
  assert.equal(noteProject(legacy.notes[0], legacy.tasks), 'General');
  const tasks = captureMeeting(
    'Review\nSign',
    {title: note.title, noteId: note.id, project: 'Hunter', priority: 'Medium', remindAt: '', dueAt: ''},
    id,
  );
  tasks[1].project = 'ERP Ideas';
  assert.equal(noteProject(note, tasks), 'Hunter');
  assert.deepEqual(projectOpenCounts(tasks, projects), {General: 0, Hunter: 1, 'ERP Ideas': 1});
  assert.deepEqual(itemsForPlace(tasks, {kind: 'project', name: 'ERP Ideas'}, '', today), [tasks[1]]);
  assert.deepEqual(itemsForPlace(tasks, {kind: 'project', name: 'Hunter'}, '', today), [tasks[0]]);
});

test('note projects survive backup, import, deletion and undo', () => {
  const state = prependItems(base(), add('Ideas', {kind: 'note'}));
  const backup = JSON.parse(JSON.stringify(state));
  assert.ok(isWorkState(backup));
  assert.equal(isWorkState({...state, notes: [{...state.notes[0], project: 'Missing'}]}), false);
  const imported = mergeDevice(blankWorkspace(), backup, {}, id);
  assert.equal(imported.notes[0].project, 'Hunter');
  const removed = deleteProject(imported, 'Hunter');
  assert.equal(removed.state.notes[0].project, 'General');
  const restored = restoreProject(removed.state, 'Hunter', removed.moved, removed.movedNotes);
  assert.equal(restored.notes[0].project, 'Hunter');
  const place = {kind: 'project', name: 'Hunter', notes: true};
  assert.deepEqual(parsePlace(placeId(place), projects), place);
  assert.ok(isNotesPlace(place));
  assert.deepEqual(parsePlace(placeId(place), ['General']), {kind: 'smart', id: 'tasks'});
});

test('workspace search matches completed items, checklist text, projects and late note text', () => {
  const task = {
    ...emptyTask('File quote', id()),
    project: 'ERP Ideas',
    done: true,
    steps: [{id: id(), parentId: null, title: 'Get forecast', done: false}],
  };
  const {notes} = add('Review\n' + 'x'.repeat(250) + ' Forecast received', {kind: 'note'});
  const hit = searchWorkspace([task], notes, '  FoReCasT ');
  assert.equal(hit.tasks[0].done, true);
  assert.match(hit.tasks[0].detail, /Checklist.*forecast/);
  assert.match(hit.notes[0].detail, /Forecast/);
  assert.ok(hit.notes[0].detail.length < 160);
  assert.equal(searchWorkspace([task], notes, 'hunter').notes.length, 1);
  assert.equal(searchWorkspace([task], notes, 'erp').tasks.length, 1);
  assert.deepEqual(searchWorkspace([task], notes, '   '), {tasks: [], notes: []});
});

test('entering another line keeps the in-flight save identifiable, newer edits stay queued', () => {
  const first = cloudChanges(base(), prependItems(base(), add('First')), 'user', 'profile')[0];
  const second = cloudChanges(base(), prependItems(base(), add('Second')), 'user', 'profile')[0];
  const next = mergeMutations([first], [second]);
  assert.equal(next[0], first);
  const edited = mergeMutations(next, [{entity: 'todos', id: first.id, values: {text: 'Edited'}}]);
  assert.notEqual(edited[0], first);
  assert.equal(edited[0].values.text, 'Edited');
  assert.equal(edited[1], second);
});

test('once acknowledged, a local edit no longer hides an edit from a second device', () => {
  const initial = {todos: [{id: '1', text: 'Old', today: ''}]};
  const pending = [{id: '1', entity: 'todos', values: {text: 'New', today}}];
  const partial = unconfirmedChanges({todos: [{id: '1', text: 'New', today: ''}]}, pending);
  assert.deepEqual(partial[0].values, {today});
  const seen = unconfirmedChanges(overlayCloud(initial, pending), pending);
  assert.deepEqual(seen, []);
  assert.equal(overlayCloud({todos: [{id: '1', text: 'From phone'}]}, seen).todos[0].text, 'From phone');
  const deletion = [{entity: 'todos', id: '1', remove: true}];
  assert.deepEqual(unconfirmedChanges(initial, deletion), deletion);
  assert.deepEqual(unconfirmedChanges({todos: []}, deletion), []);
});

test('sync accepts reordered note assignment keys while preserving project list order', () => {
  const update = {
    entity: 'workroomPreferences',
    id: 'user',
    values: {
      projects: [...projects, {noteProjects: {first: 'Hunter', second: 'ERP Ideas'}}],
    },
  };
  const map = {noteProjects: {second: 'ERP Ideas', first: 'Hunter'}};
  const rows = {workroomPreferences: [{id: 'user', projects: [...projects, map]}]};
  assert.deepEqual(unconfirmedChanges(rows, [update]), []);
  rows.workroomPreferences[0].projects = ['General', 'ERP Ideas', 'Hunter', map];
  assert.deepEqual(unconfirmedChanges(rows, [update]), [update]);
});
