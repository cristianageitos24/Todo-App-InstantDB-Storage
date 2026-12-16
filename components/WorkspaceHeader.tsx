'use client';
import type {RefObject} from 'react';
import {Icon} from './WorkUI';

type Props = {
  active: 'tasks' | 'notes' | 'calendar';
  onTasks: () => void;
  onNotes: () => void;
  onCalendar: () => void;
  search: string;
  setSearch: (value: string) => void;
  searchRef: RefObject<HTMLInputElement>;
  unread: number;
  onAlerts: () => void;
  onSettings: () => void;
};
export default function WorkspaceHeader({
  active,
  onTasks,
  onNotes,
  onCalendar,
  search,
  setSearch,
  searchRef,
  unread,
  onAlerts,
  onSettings,
}: Props) {
  return (
    <header className="wr-topbar">
      <a className="wr-brand" href="/">
        workroom<span className="brand-period">.</span>
      </a>
      <nav className="simple-nav" aria-label="Workspace">
        <button className={active === 'tasks' ? 'active' : ''} onClick={onTasks}>
          Tasks
        </button>
        <button className={active === 'notes' ? 'active' : ''} onClick={onNotes}>
          Notes
        </button>
        <button className={active === 'calendar' ? 'active' : ''} onClick={onCalendar}>
          Calendar
        </button>
      </nav>
      <div className="topbar-tools">
        <div className="global-search">
          <Icon name="search" size={16} />
          <input
            ref={searchRef}
            aria-label="Search workspace"
            placeholder="Search all…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setSearch('');
                event.currentTarget.blur();
              }
            }}
          />
          {search && (
            <button
              className="wr-icon"
              aria-label="Clear search"
              onClick={() => {
                setSearch('');
                searchRef.current?.focus();
              }}
            >
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
        <button
          className="wr-icon notifications-button"
          aria-label={`Notifications, ${unread} unread`}
          onClick={onAlerts}
        >
          <Icon name="bell" size={18} />
          {unread > 0 && <i />}
        </button>
        <button className="wr-icon" aria-label="Workspace settings" onClick={onSettings}>
          <Icon name="settings" size={18} />
        </button>
      </div>
    </header>
  );
}
