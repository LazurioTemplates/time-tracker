import { Alert, Button, PageHeader as DsPageHeader, Nav } from "design-system/react";
import { type ReactNode, useEffect, useState } from "react";
import { api } from "../api.ts";
import { useApp } from "../context.ts";
import { href, type Route } from "../routes.ts";

/**
 * The App's frame in the design system's App look (`ds-app`): the module's
 * stone with the App's and the Organization's name, the navigation, who is
 * signed in at the foot, and the page beside it. An application admin sees a
 * line about unpublished changes above every page but the draft. On a narrow
 * screen the column becomes a bar above the page.
 */
export function Layout({ route, children }: { route: Route; children: ReactNode }) {
  const { session, canWrite, version, t, language } = useApp();
  const admin = session.viewer.role === "admin";
  const [pending, setPending] = useState<number | null>(null);

  useEffect(() => {
    if (!admin || version < 0) return;
    api.draft().then(
      (card) => setPending(card.records?.length ?? card.status?.dirtyPaths.length ?? 0),
      () => setPending(null),
    );
  }, [admin, version]);

  const items: {
    label: string;
    route: Route;
    icon: "clock" | "list" | "calendar" | "folder" | "upload";
    admin?: boolean;
  }[] = [
    { label: t.nav.today, route: { page: "today" }, icon: "clock" },
    { label: t.nav.entries, route: { page: "entries" }, icon: "list" },
    { label: t.nav.report, route: { page: "report", period: "week", day: null }, icon: "calendar" },
    { label: t.nav.projects, route: { page: "projects" }, icon: "folder" },
    { label: t.nav.draft, route: { page: "draft" }, icon: "upload", admin: true },
  ];
  const person = session.viewer.person;
  return (
    <>
      <a className="ds-skip-link" href="#main-content">
        {t.nav.skip}
      </a>
      <div className="ds-app">
        <aside className="ds-app__side">
          <a className="ds-app__mark" href="#/">
            <span className="ds-app__mark-image tt-stone" aria-hidden="true" />
            <span className="tt-names">
              <span className="ds-app__name">{t.appName}</span>
              <span className="ds-app__org">{session.organization}</span>
            </span>
          </a>
          <Nav
            label={t.nav.label}
            items={items
              .filter((item) => !item.admin || admin)
              .map((item) => ({
                href: href(item.route),
                label: item.label,
                icon: item.icon,
                current: item.route.page === route.page,
                ...(item.route.page === "draft" && pending ? { badge: String(pending) } : {}),
              }))}
          />
          <div className="ds-app__foot">
            <div className="tt-account">
              <span className="tt-account__name">
                {person ? (person.username ?? t.account.noUsername) : t.account.inside}
              </span>
              <span className="ds-app__org">
                {session.viewer.role ? t.role[session.viewer.role] : ""}
              </span>
            </div>
          </div>
        </aside>
        <main className="ds-app__main tt-main" id="main-content" tabIndex={-1}>
          {admin && pending && route.page !== "draft" ? (
            <Alert
              inline
              locale={language}
              actions={
                <Button size="sm" href={href({ page: "draft" })}>
                  {t.nav.review}
                </Button>
              }
            >
              <p>{t.nav.draftWaiting(pending)}</p>
            </Alert>
          ) : null}
          {canWrite || session.viewer.role === null ? null : (
            <Alert tone="warning" live="polite" locale={language}>
              <p>{t.readOnly.notice}</p>
            </Alert>
          )}
          {children}
        </main>
      </div>
    </>
  );
}

/** A page's head: the title, one line of state under it and its actions. */
export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  const { language } = useApp();
  return (
    <DsPageHeader
      title={title}
      locale={language}
      {...(meta != null ? { meta } : {})}
      {...(actions != null ? { actions } : {})}
    />
  );
}
