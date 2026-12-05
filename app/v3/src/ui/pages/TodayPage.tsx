import { Band, BandStat, Button, GettingStarted } from "design-system/react";
import { type FormEvent, useEffect, useState } from "react";
import { weekStart } from "../../domain/calendar.ts";
import { durationMs, effective, entryDay, needsEndCheck } from "../../domain/time.ts";
import { api, newId, type StoredEntry } from "../api.ts";
import { Notice, ProjectSelect, useNames } from "../components/common.tsx";
import { EntryList } from "../components/EntryList.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { ManualEntry } from "../components/ManualEntry.tsx";
import { errorText, useApp } from "../context.ts";
import { stopwatch } from "../format.ts";
import { startSteps } from "../getting-started.ts";

/**
 * Today: one bar to start the timer, the running timer in the deep band with
 * today's and this week's hours, time written by hand in a dialog, and this
 * week's entries. An application admin sees Getting started until it is done.
 */
export function TodayPage() {
  const app = useApp();
  const { session, canWrite, catalog, now, today, version, changed, edit, fmt, t, language } = app;
  const policy = session.policy;
  const self = session.viewer.person;
  const admin = session.viewer.role === "admin";
  const names = useNames();
  const [entries, setEntries] = useState<StoredEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [project, setProject] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(false);
  const from = weekStart(today);

  useEffect(() => {
    if (version < 0) return;
    api.entries({ from, to: today, person: self?.subject ?? null }).then(
      (data) => {
        setEntries(data.entries);
        setError(null);
      },
      (caught: unknown) => setError(errorText(t, caught)),
    );
  }, [from, today, self?.subject, version, t]);

  const own = (entries ?? []).filter((row) => !self || row.value.person === self.subject);
  const running = own.find((row) => effective(row.value, now, policy).endedAt === null) ?? null;
  const open = catalog.projects.filter((row) => !row.value.archived);
  const lastProject = own[0]?.value.project ?? "";
  const defaultProject = open.find((row) => row.id === lastProject)?.id ?? open[0]?.id ?? "";
  const chosen = project || defaultProject;
  const todayRows = own.filter((row) => entryDay(row.value, policy) === today);
  const todayMs = todayRows.reduce((sum, row) => sum + durationMs(row.value, now, policy), 0);
  const weekMs = own.reduce((sum, row) => sum + durationMs(row.value, now, policy), 0);
  const autoStopped = own.filter((row) => needsEndCheck(row.value, now, policy));
  const day = fmt.dayLong(today);
  const dayText = day.charAt(0).toLocaleUpperCase(t.locale) + day.slice(1);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await changed();
    } catch (caught) {
      setError(errorText(t, caught));
    } finally {
      setBusy(false);
    }
  };

  const start = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api.start({ id: newId(), project: chosen, note });
      setNote("");
    });
  };

  return (
    <section className="tt-page">
      <PageHeader
        title={t.today.title}
        meta={
          running || entries === null
            ? dayText
            : `${dayText} · ${t.today.totals(fmt.hours(todayMs), fmt.hours(weekMs))}`
        }
        actions={
          canWrite ? (
            <Button icon="plus" onClick={() => setManual(true)}>
              {t.today.manualOpen}
            </Button>
          ) : null
        }
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {autoStopped.length > 0 ? (
        <Notice tone="warning" title={t.today.forgottenTitle}>
          {t.today.forgottenText(autoStopped.length, policy.timerLimitHours)}
        </Notice>
      ) : null}
      {admin && canWrite ? (
        <GettingStarted
          id="time-tracker-start"
          title={t.start.title}
          steps={startSteps(app, language)}
          locale={language}
          headingLevel={2}
        />
      ) : null}
      {running ? (
        <Band label={t.today.timer} className="tt-timer">
          <div className="ds-band__item tt-timer__lead">
            <p className="ds-band__label">
              {t.today.measuring} · {names.project(running.value.project)} ·{" "}
              {names.client(running.value.project)}
            </p>
            <p className="ds-band__figure" role="timer" aria-label={t.today.elapsed}>
              {stopwatch(durationMs(running.value, now, policy))}
            </p>
            {running.value.note ? <p className="tt-timer__note">{running.value.note}</p> : null}
            <p className="ds-band__sub">
              {t.today.since(fmt.time(running.value.startedAt), policy.timerLimitHours)}
            </p>
            {canWrite ? (
              <div className="tt-timer__stop">
                <Button
                  icon="check"
                  busy={busy}
                  locale={language}
                  onClick={() => void run(() => api.stop(running.id, running.revision))}
                >
                  {t.today.stop}
                </Button>
              </div>
            ) : null}
          </div>
          <BandStat
            tile
            label={t.today.todayMetric}
            value={fmt.hours(todayMs)}
            sub={t.entriesCount(todayRows.length)}
          />
          <BandStat
            tile
            label={t.today.weekMetric}
            value={fmt.hours(weekMs)}
            sub={t.entriesCount(own.length)}
          />
        </Band>
      ) : !self ? (
        <div className="ds-card">
          <p className="tt-timer-note">{t.today.timerNoPerson}</p>
        </div>
      ) : !canWrite ? (
        <div className="ds-card">
          <p className="tt-timer-note">{t.readOnly.idle}</p>
        </div>
      ) : (
        <form className="ds-card" onSubmit={start}>
          <div className="tt-timer-bar">
            <div className="ds-field">
              <label className="ds-visually-hidden" htmlFor="timer-note">
                {t.today.doing}
              </label>
              <input
                className="ds-input"
                id="timer-note"
                maxLength={500}
                placeholder={t.today.question}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <ProjectSelect
              id="timer-project"
              hideLabel
              value={chosen}
              onChange={setProject}
              {...(chosen ? {} : { placeholder: t.today.noProjects })}
            />
            <Button
              type="submit"
              variant="primary"
              icon="clock"
              busy={busy}
              locale={language}
              disabled={!chosen}
            >
              {t.today.start}
            </Button>
          </div>
        </form>
      )}
      <section className="tt-week" aria-labelledby="today-week">
        <div className="ds-section-head">
          <h2 className="ds-section-head__title" id="today-week">
            {self ? t.today.yourWeek : t.today.teamWeek}
          </h2>
        </div>
        {entries === null ? (
          <p className="ds-type-meta">{t.loading}</p>
        ) : (
          <EntryList
            entries={self ? own : entries}
            showPerson={!self}
            onEdit={edit}
            empty={t.today.emptyWeek}
            emptyText={t.today.emptyWeekText}
          />
        )}
      </section>
      {manual ? (
        <ManualEntry defaultProject={defaultProject} onClose={() => setManual(false)} />
      ) : null}
    </section>
  );
}
