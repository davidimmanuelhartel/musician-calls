'use client';
import Image from 'next/image';
import { Mail, Phone, Pencil, Music, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { instrumentArt } from '@/lib/instrument-art';
import { QuickRequest, type RequestVenue } from './quick-request';
import { directoryGroups, searchDirectory } from '@/lib/directory';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dictionary, type Locale } from '@/lib/i18n';
import type { Substitute } from '@/lib/substitutes';
import { SubstituteEditor } from './substitute-editor';
export function SubstituteDirectory({
  locale,
  ensemble,
  preferred,
  myInstrument,
  myPart,
  substitutes,
}: {
  locale: Locale;
  ensemble: RequestVenue;
  preferred?: string | null;
  myInstrument?: string | null;
  myPart?: number | null;
  substitutes: Substitute[];
}) {
  const ensembleId = ensemble.id;
  const [query, setQuery] = useState('');
  const [instrument, setInstrument] = useState('');
  const directory = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState('');
  const [player, setPlayer] = useState<Substitute | null>(null);
  const t = dictionary(locale);
  const [editing, setEditing] = useState<{ original?: Substitute; mobile: boolean } | null>(null);
  const restore = useRef<{ y: number; id?: string } | null>(null);
  function edit(original?: Substitute) {
    restore.current = { y: window.scrollY, id: original?.id };
    setEditing({ original, mobile: window.matchMedia('(max-width: 760px)').matches });
  }
  useLayoutEffect(() => {
    if (editing || !restore.current) return;
    const { id, y } = restore.current;
    restore.current = null;
    const button = directory.current?.querySelector<HTMLButtonElement>(
      id ? `[data-edit-id="${id}"]` : '[data-add]',
    );
    (button || search.current)?.focus({ preventScroll: true });
    // Restore after Next has applied the refreshed route's scroll position.
    const frame = requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'instant' }));
    return () => cancelAnimationFrame(frame);
  }, [editing]);
  const editor = editing && (
    <SubstituteEditor
      key={editing.original?.id || 'new'}
      ensembleId={ensembleId}
      locale={locale}
      original={editing.original}
      mobile={editing.mobile}
      close={() => setEditing(null)}
    />
  );
  const groups = useMemo(
    () => directoryGroups(substitutes, locale, preferred),
    [substitutes, locale, preferred],
  );
  const active = groups.find((group) => group.key === instrument);
  const matches = searchDirectory(groups, query, active?.key || '');
  const count = matches.reduce((total, group) => total + group.rows.length, 0);
  // The toolbar stays pinned while scrolling. Start each filter at the first match.
  function showFirst() {
    const list = directory.current;
    if (list && list.getBoundingClientRect().top < 0)
      list.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  function changeQuery(value: string) {
    showFirst();
    setQuery(value);
  }
  function changeInstrument(value: string) {
    showFirst();
    setInstrument(value);
  }
  function reset() {
    showFirst();
    setQuery('');
    setInstrument('');
    search.current?.focus();
  }
  return (
    <section className="directory" ref={directory}>
      {player && (
        <QuickRequest
          player={player}
          initialInstrument={myInstrument || player.instrument}
          initialPart={myPart}
          ensemble={ensemble}
          locale={locale}
          onSent={(date) => {
            setSent(player.name + ' · ' + date);
            setPlayer(null);
          }}
          close={() => setPlayer(null)}
        />
      )}
      {editing?.mobile && editor}
      <div className="directory-header">
        <div inert={!!editing} className={!substitutes.length ? 'section-head' : 'directory-bar'}>
          <h2 className={substitutes.length ? 'sr-only' : undefined}>{t.substitutes}</h2>
          {substitutes.length > 0 && (
            <>
              <div className="directory-search">
                <Search size={18} aria-hidden="true" />
                <input
                  ref={search}
                  type="search"
                  autoComplete="off"
                  placeholder={t.directorySearch}
                  aria-label={t.directorySearch}
                  value={query}
                  onChange={(e) => changeQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') reset();
                  }}
                />
                <span role="status" aria-atomic="true">
                  {count}
                  {count !== substitutes.length && ' / ' + substitutes.length}
                  <span className="sr-only"> {t.substitutes}</span>
                </span>
                {query && (
                  <button
                    type="button"
                    aria-label={t.clearSearch}
                    onClick={() => {
                      changeQuery('');
                      search.current?.focus();
                    }}
                  >
                    <X size={17} />
                  </button>
                )}
              </div>
              {groups.length > 1 && (
                <div className="directory-filter" data-active={!!active}>
                  <SlidersHorizontal size={18} aria-hidden="true" />
                  <select
                    aria-label={t.instrument}
                    value={active?.key || ''}
                    onChange={(e) => changeInstrument(e.target.value)}
                  >
                    <option value="">{t.allInstruments}</option>
                    {groups.map((group) => (
                      <option key={group.key} value={group.key}>
                        {group.label} ({group.rows.length})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}
          <button
            data-add=""
            type="button"
            className={substitutes.length ? 'button secondary small directory-add' : 'button small'}
            aria-label={t.addSubstitute}
            title={t.addSubstitute}
            onClick={() => edit()}
          >
            <Plus aria-hidden="true" />
            <span>{t.addSubstitute}</span>
          </button>
          {active && groups.length > 1 && (
            <button
              type="button"
              className="active-instrument"
              onClick={() => changeInstrument('')}
            >
              {active.label} <X size={14} />
            </button>
          )}
        </div>
        {editing && !editing.mobile && !editing.original && editor}
      </div>
      {!editing && substitutes.length > 0 && !count && (
        <div className="no-players">
          <p>{t.noMatches}</p>
          <button className="text-link" type="button" onClick={reset}>
            {t.resetFilters}
          </button>
        </div>
      )}
      {sent && (
        <div role="status" className="alert success">
          <strong>✓ {t.requestSent}</strong>
          <br />
          {sent}
        </div>
      )}
      {!editing && !substitutes.length && <p className="hint">{t.noSubstitutes}</p>}
      {matches.map(({ key, label, rows }) => {
        const art = instrumentArt(key);
        return rows.map(({ player: s }) =>
          !editing?.mobile && editing?.original?.id === s.id ? (
            editor
          ) : (
            <article inert={!!editing} className="substitute-row" key={s.id}>
              <span className="player">
                <span className="player-instrument" aria-hidden="true">
                  {art ? <Image src={art} width={36} height={36} alt="" /> : <Music size={19} />}
                </span>
                <span>
                  <strong>{s.name}</strong>
                  <span className="player-part">{label}</span>
                </span>
              </span>
              <div className="player-tools">
                {s.phone && (
                  <a
                    aria-label={t.phone + ' · ' + s.name + ' · ' + s.phone}
                    title={s.phone}
                    href={`tel:${s.phone.replace(/[^+\d]/g, '')}`}
                  >
                    <Phone />
                    <span>{s.phone}</span>
                  </a>
                )}
                {s.email && (
                  <a
                    aria-label={t.email + ' · ' + s.name + ' · ' + s.email}
                    title={s.email}
                    href={`mailto:${s.email}`}
                  >
                    <Mail />
                    <span>{s.email}</span>
                  </a>
                )}
                <button
                  type="button"
                  data-edit-id={s.id}
                  title={t.editSubstitute}
                  aria-label={t.editSubstitute + ' · ' + s.name}
                  onClick={() => edit(s)}
                >
                  <Pencil />
                </button>
              </div>
              <button
                className="ask-row button small"
                type="button"
                aria-label={t.askPlayer + ' · ' + s.name + ' · ' + label}
                onClick={() => {
                  setSent('');
                  setPlayer(s);
                }}
              >
                {t.askShort}
              </button>
            </article>
          ),
        );
      })}
    </section>
  );
}
