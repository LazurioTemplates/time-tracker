import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  Select,
  Table,
  TextField,
} from "design-system/react";
import { type FormEvent, useState } from "react";
import type { Client } from "../../domain/client.ts";
import type { Project } from "../../domain/project.ts";
import { api, type Stored } from "../api.ts";
import { Notice } from "../components/common.tsx";
import { PageHeader } from "../components/Layout.tsx";
import { errorText, useApp } from "../context.ts";

type ProjectForm = { name: string; client: string; billable: boolean };

/**
 * Projects and clients: everyone reads them, the application admin keeps
 * them. A new or changed project or client opens in the design system's
 * Dialog; archiving stays one press in its row.
 */
export function ProjectsPage() {
  const { session, canWrite, catalog, changed, t } = useApp();
  const admin = session.viewer.role === "admin";
  // Changes are offered only to an Application Admin of a copy that may write.
  const editable = admin && canWrite;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [projectDialog, setProjectDialog] = useState<Stored<Project> | "new" | null>(null);
  const [clientDialog, setClientDialog] = useState<Stored<Client> | "new" | null>(null);
  const clientNames = new Map(catalog.clients.map((row) => [row.id, row.value.name]));
  const activeProjects = catalog.projects.filter((row) => !row.value.archived).length;
  const activeClients = catalog.clients.filter((row) => !row.value.archived).length;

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
  const name = (value: { name: string; archived: boolean }) => (
    <>
      <strong>{value.name}</strong>
      {value.archived ? (
        <>
          {" "}
          <Badge plain icon={false}>
            {t.projects.archived}
          </Badge>
        </>
      ) : null}
    </>
  );
  const actions = (
    row: { value: { name: string; archived: boolean } },
    onEdit: () => void,
    onToggle: () => void,
  ) => (
    <td className="ds-table__num ds-table__nowrap">
      <span className="tt-row-actions">
        <Button
          variant="quiet"
          size="sm"
          icon="edit-pencil"
          disabled={busy}
          aria-label={t.projects.editLabel(row.value.name)}
          onClick={onEdit}
        >
          {t.projects.edit}
        </Button>
        <Button
          variant="quiet"
          size="sm"
          disabled={busy}
          title={row.value.archived ? undefined : t.projects.archiveNote}
          onClick={onToggle}
        >
          {row.value.archived ? t.projects.restore : t.projects.archive}
        </Button>
      </span>
    </td>
  );

  return (
    <section className="tt-page">
      <PageHeader
        title={t.projects.title}
        meta={editable ? t.projects.counts(activeProjects, activeClients) : t.projects.readOnly}
        actions={
          editable ? (
            <>
              <Button icon="plus" onClick={() => setClientDialog("new")}>
                {t.projects.newClient}
              </Button>
              <Button variant="primary" icon="plus" onClick={() => setProjectDialog("new")}>
                {t.projects.newProject}
              </Button>
            </>
          ) : null
        }
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {catalog.projects.length === 0 ? (
        <EmptyState
          title={admin ? t.projects.emptyAdmin : t.projects.emptyUser}
          icon="folder"
          headingLevel={2}
        />
      ) : (
        <Table id="projects" caption={t.projects.projects}>
          <thead>
            <tr>
              <th scope="col">{t.projects.project}</th>
              <th scope="col">{t.projects.client}</th>
              <th scope="col">{t.projects.billable}</th>
              {editable ? (
                <th scope="col" className="ds-table__num">
                  {t.projects.actions}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {catalog.projects.map((row: Stored<Project>) => (
              <tr key={row.id} className={row.value.archived ? "tt-archived" : undefined}>
                <td>{name(row.value)}</td>
                <td>
                  {row.value.client === null
                    ? t.ownWork
                    : (clientNames.get(row.value.client) ?? row.value.client)}
                </td>
                <td>{row.value.billable ? t.yes : t.no}</td>
                {editable
                  ? actions(
                      row,
                      () => setProjectDialog(row),
                      () =>
                        void run(() =>
                          api.saveProject(
                            row.id,
                            { ...row.value, archived: !row.value.archived },
                            row.revision,
                          ),
                        ),
                    )
                  : null}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Table id="clients" caption={t.projects.clients}>
        <thead>
          <tr>
            <th scope="col">{t.projects.client}</th>
            <th scope="col" className="ds-table__num">
              {t.projects.count}
            </th>
            {editable ? (
              <th scope="col" className="ds-table__num">
                {t.projects.actions}
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {catalog.clients.map((row: Stored<Client>) => (
            <tr key={row.id} className={row.value.archived ? "tt-archived" : undefined}>
              <td>{name(row.value)}</td>
              <td className="ds-table__num">
                {catalog.projects.filter((item) => item.value.client === row.id).length}
              </td>
              {editable
                ? actions(
                    row,
                    () => setClientDialog(row),
                    () =>
                      void run(() =>
                        api.saveClient(
                          row.id,
                          { ...row.value, archived: !row.value.archived },
                          row.revision,
                        ),
                      ),
                  )
                : null}
            </tr>
          ))}
        </tbody>
      </Table>
      {projectDialog ? (
        <ProjectDialog row={projectDialog} onClose={() => setProjectDialog(null)} />
      ) : null}
      {clientDialog ? (
        <ClientDialog row={clientDialog} onClose={() => setClientDialog(null)} />
      ) : null}
    </section>
  );
}

/** A new project, or a project's name, client and invoicing. */
function ProjectDialog({ row, onClose }: { row: Stored<Project> | "new"; onClose: () => void }) {
  const { catalog, changed, t, language } = useApp();
  const existing = row === "new" ? null : row;
  const [form, setForm] = useState<ProjectForm>({
    name: existing?.value.name ?? "",
    client: existing?.value.client ?? "",
    billable: existing?.value.billable ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const value = { name: form.name, client: form.client || null, billable: form.billable };
      if (existing)
        await api.saveProject(existing.id, { ...existing.value, ...value }, existing.revision);
      else await api.addProject(value);
      await changed();
      onClose();
    } catch (caught) {
      setError(errorText(t, caught));
      setBusy(false);
    }
  };
  return (
    <Dialog
      id="project-dialog"
      open
      title={existing ? t.projects.editProject : t.projects.newProject}
      onClose={onClose}
      locale={language}
      footer={
        <>
          <Button onClick={onClose}>{t.dialog.cancel}</Button>
          <Button type="submit" form="project-form" variant="primary" busy={busy} locale={language}>
            {existing ? t.projects.save : t.projects.createProject}
          </Button>
        </>
      }
    >
      <form id="project-form" className="tt-form" onSubmit={(event) => void save(event)}>
        <TextField
          id="project-name"
          label={t.projects.name}
          locale={language}
          required
          maxLength={120}
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
        <Select
          id="project-client"
          label={t.projects.client}
          locale={language}
          value={form.client}
          onChange={(e) => setForm({ ...form, client: e.target.value })}
          options={[
            { value: "", label: t.ownWork },
            ...catalog.clients
              .filter((client) => !client.value.archived || client.id === existing?.value.client)
              .map((client) => ({ value: client.id, label: client.value.name })),
          ]}
        />
        <Checkbox
          id="project-billable"
          label={t.projects.billableCheck}
          checked={form.billable}
          onChange={(e) => setForm({ ...form, billable: e.target.checked })}
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}

/** A new client, or a client's name. */
function ClientDialog({ row, onClose }: { row: Stored<Client> | "new"; onClose: () => void }) {
  const { changed, t, language } = useApp();
  const existing = row === "new" ? null : row;
  const [name, setName] = useState(existing?.value.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (existing)
        await api.saveClient(existing.id, { ...existing.value, name }, existing.revision);
      else await api.addClient(name);
      await changed();
      onClose();
    } catch (caught) {
      setError(errorText(t, caught));
      setBusy(false);
    }
  };
  return (
    <Dialog
      id="client-dialog"
      open
      size="sm"
      title={existing ? t.projects.editClient : t.projects.newClient}
      onClose={onClose}
      locale={language}
      footer={
        <>
          <Button onClick={onClose}>{t.dialog.cancel}</Button>
          <Button type="submit" form="client-form" variant="primary" busy={busy} locale={language}>
            {existing ? t.projects.save : t.projects.addClient}
          </Button>
        </>
      }
    >
      <form id="client-form" className="tt-form" onSubmit={(event) => void save(event)}>
        <TextField
          id="client-name"
          label={t.projects.name}
          locale={language}
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}
