# Workroom

Workroom is a personal task list and notebook. Capture a few things at a time, choose what to do today, and use projects to find related tasks and notes.

## Quick capture

- Press **Q** outside an editor to focus quick capture. Type a task and press **Enter**. The field stays ready for another entry.
- Paste several lines to add one task per nonempty line. **Shift+Enter** starts a new line. Choose **Note** to keep the whole entry together, with the first line as the title.
- Select **Do today** or use **Ctrl+Enter** (**Cmd+Enter** on Mac) for the current task or batch. In **Today**, new tasks default to today. In other views, the toggle resets after each save.
- Click a task's star to change today's plan. With **Recommended** sorting, today's picks come first. Unfinished tasks stay in **My tasks** when the local day changes. Stars do not create deadlines or reminders.
- Use the project button in quick capture to choose or create a project. The selection stays in place as you enter more items. **General** is the default.
- **My tasks** spans all projects. Click a project name on a task or choose **Projects** to switch between a project's **Tasks** and **Notes**. Use **Display** for filters, grouping, sorting, and completed items.
- Press **Ctrl+K** or **Cmd+K** to search across projects, tasks, completed work, checklists, and notes. Press **Escape** in the search box to return to your list. Drafts survive searches within the page.

## More options

Open a task for its schedule, reminders, checklist, and focus timer. Use **Calendar** for dated work. **More → Add several** supports indented checklists. **More → Capture meeting** saves a note with linked action items. You can also turn selected note text into linked tasks from the note editor.

## Run locally

```sh
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000) and sign in. Use the same hostname each time because browser storage is origin-specific. The app uses the configured InstantDB project by default. Set `NEXT_PUBLIC_INSTANTDB_APP_ID` in `.env.local` to use a different configured project. The previous interface is available at `/legacy`.

## Saving and syncing

- Signed-in changes queue in this browser and sync to the account. Check the footer for sync status. If a quick capture cannot be saved locally, its draft stays in the field for retry. Reloading the page clears unsaved drafts.
- Settings can export a JSON backup or merge a validated backup into your account. Pending changes, timer state, and alert history are device-specific. Keep Workroom open for reminders.
- Existing notes without an explicit project use the linked meeting or task's project, falling back to **General**. Deleting a project keeps the tasks and notes in **General**.
- Project names and note assignments share one account preference. Concurrent edits to that preference use the last write. Refresh older tabs before editing the project list to avoid losing newer assignments.

## Checks

```sh
npm test
npx tsc --noEmit
npm run build
```

The test runner compiles the domain modules in a temporary directory. Capture, search, Today, project views, backup validation, and sync round trips run with sample data and require no live account.
