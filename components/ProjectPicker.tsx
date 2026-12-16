'use client';

import {useEffect, useId, useRef, useState} from 'react';
import {Icon} from './WorkUI';

type Props = {
  value: string;
  projects: string[];
  onSelect: (name: string) => void;
  onCreate: (name: string) => string | null;
  label?: string;
  counts?: Record<string, number>;
};

export default function ProjectPicker({
  value,
  projects,
  onSelect,
  onCreate,
  label = 'Project',
  counts,
}: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const query = filter.trim().toLowerCase();
  const matches = projects.filter((project) => project.toLowerCase().includes(query));
  // Typing a full name and pressing Enter should win over a longer partial match.
  const exact = matches.findIndex((name) => name.toLowerCase() === query);
  if (exact > 0) matches.unshift(...matches.splice(exact, 1));
  const canCreate = exact < 0;

  function reset() {
    setFilter('');
    setError('');
    setCreating(false);
    setActive(0);
  }

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  function select(name: string) {
    setOpen(false);
    trigger.current?.focus();
    onSelect(name);
  }

  function create() {
    if (!filter.trim()) {
      setCreating(true);
      root.current?.querySelector('input')?.focus();
      return;
    }
    const result = onCreate(filter.trim());
    if (result) {
      setError(result);
      return;
    }
    setOpen(false);
  }

  return (
    <div
      className={'project-picker' + (open ? ' is-open' : '')}
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
          setOpen(false);
      }}
    >
      <button
        type="button"
        className="project-trigger"
        ref={trigger}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        title={value || label}
        onClick={() => {
          reset();
          setOpen(!open);
        }}
      >
        <Icon name="folder" size={15} />
        <span>{value || label}</span>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <div className="project-menu" id={id}>
          <input
            key={creating ? 'new' : 'filter'}
            autoFocus
            type="text"
            maxLength={80}
            aria-label={creating ? 'New project name' : 'Find or create a project'}
            placeholder={creating ? 'Project name' : 'Find or create…'}
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setActive(0);
              setError('');
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                if (creating || !matches[active]) create();
                else select(matches[active]);
              } else if (!creating && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
                event.preventDefault();
                const length = matches.length + Number(canCreate);
                const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + length) % length;
                setActive(next);
                root.current
                  ?.querySelectorAll('.project-option')
                  [next]?.scrollIntoView({block: 'nearest'});
              }
            }}
          />
          {!creating &&
            matches.map((name, index) => (
              <button
                type="button"
                key={name}
                className={'project-option' + (index === active ? ' is-active' : '')}
                aria-pressed={name === value}
                onClick={() => select(name)}
              >
                <span>{name}</span>
                {counts && <small>{counts[name] || 0}</small>}
                {value === name && <Icon name="check" size={14} />}
              </button>
            ))}
          {(creating || canCreate) && (
            <button
              type="button"
              className={'project-option is-create' + (active === matches.length ? ' is-active' : '')}
              onClick={create}
            >
              <Icon name="plus" size={14} />
              {filter.trim() ? 'Create “' + filter.trim() + '”' : 'New project'}
            </button>
          )}
          {error && (
            <p className="project-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
