import type { Config } from "@netlify/functions";
import { getDb } from "#db/index";
import {
  parseRows,
  ReportTrustHistoryRowSchema,
  SharedReportRowSchema,
  TrackedOrgKeyRowSchema,
  TrackedOrgSetRowSchema,
} from "#db/schema";
import { scheduleDailyTrustReport } from "#node/report-schedules";
import { historyPointFromRow, recentReportLinkFromRow } from "#server/report-persistence";
import { MAX_ORGS } from "#shared/auditDefaults";
import {
  normalizeOrgs,
  orgKeyFor,
  TRUST_HISTORY_LIMIT,
  type RecentTrustReportLink,
} from "#shared/reportHistory";

const RECENT_REPORT_LIMIT = 5;

async function getHistory(url: URL): Promise<Response> {
  const orgs = normalizeOrgs(url.searchParams.getAll("org"));
  if (orgs.length === 0) {
    return new Response("Missing org", { status: 400 });
  }

  const db = getDb();
  const rows = parseRows(
    ReportTrustHistoryRowSchema,
    await db.sql<unknown>`
      SELECT *
      FROM (
        SELECT
          report_id AS "reportId",
          org_key AS "orgKey",
          orgs_json AS orgs,
          captured_at AS "capturedAt",
          total,
          staged_publish AS "stagedPublish",
          trusted_publisher AS "trustedPublisher",
          provenance,
          none,
          deprecated,
          failure_count AS "failureCount"
        FROM report_trust_history
        WHERE org_key = ${orgKeyFor(orgs)}
        ORDER BY captured_at DESC, report_id DESC
        LIMIT ${TRUST_HISTORY_LIMIT}
      ) AS recent_history
      ORDER BY "capturedAt" ASC, "reportId" ASC
    `,
  );

  return Response.json({
    orgs,
    points: rows.map(historyPointFromRow),
  });
}

async function getRecentReports(): Promise<Response> {
  const db = getDb();
  const rows = parseRows(
    ReportTrustHistoryRowSchema,
    await db.sql<unknown>`
      SELECT *
      FROM (
        SELECT DISTINCT ON (org_key)
          report_id AS "reportId",
          org_key AS "orgKey",
          orgs_json AS orgs,
          captured_at AS "capturedAt",
          total,
          staged_publish AS "stagedPublish",
          trusted_publisher AS "trustedPublisher",
          provenance,
          none,
          deprecated,
          failure_count AS "failureCount"
        FROM report_trust_history
        ORDER BY org_key, captured_at DESC, report_id DESC
      ) AS latest_by_org
      ORDER BY "capturedAt" DESC, "reportId" DESC
      LIMIT ${RECENT_REPORT_LIMIT}
    `,
  );

  const seen = new Set(rows.map((row) => row.orgKey));
  const recentReports: RecentTrustReportLink[] = rows.map(recentReportLinkFromRow);

  const trackedOrgKeys = parseRows(
    TrackedOrgKeyRowSchema,
    await db.sql<unknown>`
      SELECT report_rerun_schedules.org_key AS "orgKey"
      FROM report_rerun_schedules
      INNER JOIN report_trust_history
        ON report_trust_history.report_id = report_rerun_schedules.last_report_id
      WHERE report_rerun_schedules.enabled = ${true}
    `,
  );
  const additionalTrackedCount = trackedOrgKeys.filter((row) => !seen.has(row.orgKey)).length;

  return Response.json({ reports: recentReports, additionalTrackedCount });
}

async function getLatestReport(url: URL): Promise<Response> {
  const orgs = normalizeOrgs(url.searchParams.getAll("org"));
  if (orgs.length === 0 || orgs.length > MAX_ORGS) {
    return new Response("Invalid org set", { status: 400 });
  }

  const db = getDb();
  const [row] = parseRows(
    SharedReportRowSchema,
    await db.sql<unknown>`
      SELECT
        reports.id,
        reports.orgs,
        reports.scope_label AS "scopeLabel",
        reports.payload,
        reports.created_at AS "createdAt",
        COALESCE(report_rerun_schedules.enabled, ${false}) AS "dailyTrackingEnabled",
        report_rerun_schedules.next_run_at AS "dailyTrackingNextRunAt"
      FROM report_trust_history
      INNER JOIN reports
        ON reports.id = report_trust_history.report_id
      LEFT JOIN report_rerun_schedules
        ON
          report_rerun_schedules.org_key = report_trust_history.org_key
          AND report_rerun_schedules.enabled = ${true}
      WHERE report_trust_history.org_key = ${orgKeyFor(orgs)}
      ORDER BY report_trust_history.captured_at DESC, report_trust_history.report_id DESC
      LIMIT 1
    `,
  );
  if (!row) return new Response("Not found", { status: 404 });
  return Response.json(row);
}

async function getTrackedOrgSets(): Promise<Response> {
  const db = getDb();
  const rows = parseRows(
    TrackedOrgSetRowSchema,
    await db.sql<unknown>`
      SELECT
        report_trust_history.report_id AS "reportId",
        report_trust_history.org_key AS "orgKey",
        report_trust_history.orgs_json AS orgs,
        report_trust_history.captured_at AS "capturedAt",
        report_trust_history.total,
        report_trust_history.staged_publish AS "stagedPublish",
        report_trust_history.trusted_publisher AS "trustedPublisher",
        report_trust_history.provenance,
        report_trust_history.none,
        report_trust_history.deprecated,
        report_trust_history.failure_count AS "failureCount",
        report_rerun_schedules.next_run_at AS "nextRunAt"
      FROM report_rerun_schedules
      INNER JOIN report_trust_history
        ON report_trust_history.report_id = report_rerun_schedules.last_report_id
      WHERE report_rerun_schedules.enabled = ${true}
      ORDER BY report_rerun_schedules.org_key ASC
    `,
  );

  return Response.json({
    orgSets: rows.map((row) => ({
      orgs: row.orgs,
      nextRunAt: row.nextRunAt.toISOString(),
      latest: historyPointFromRow(row),
    })),
  });
}

export default async (req: Request) => {
  const url = new URL(req.url);
  // /api/reports/:id  ->  ["api", "reports", ":id"]
  const parts = url.pathname.split("/").filter(Boolean);
  const id = parts[2];
  const action = parts[3];

  if (req.method === "GET") {
    if (id === "history") return getHistory(url);
    if (id === "recent") return getRecentReports();
    if (id === "latest") return getLatestReport(url);
    if (id === "tracked") return getTrackedOrgSets();
    if (!id) return new Response("Not found", { status: 404 });
    const db = getDb();
    const [row] = parseRows(
      SharedReportRowSchema,
      await db.sql<unknown>`
        SELECT
          reports.id,
          reports.orgs,
          reports.scope_label AS "scopeLabel",
          reports.payload,
          reports.created_at AS "createdAt",
          COALESCE(report_rerun_schedules.enabled, ${false}) AS "dailyTrackingEnabled",
          report_rerun_schedules.next_run_at AS "dailyTrackingNextRunAt"
        FROM reports
        LEFT JOIN report_trust_history
          ON report_trust_history.report_id = reports.id
        LEFT JOIN report_rerun_schedules
          ON
            report_rerun_schedules.org_key = report_trust_history.org_key
            AND report_rerun_schedules.enabled = ${true}
        WHERE reports.id = ${id}
      `,
    );
    if (!row) return new Response("Not found", { status: 404 });
    return Response.json(row);
  }

  if (req.method === "POST") {
    if (id && action === "schedule-daily") {
      const status = await scheduleDailyTrustReport(id);
      if (!status) {
        return new Response("Only saved all-package trust reports can be tracked daily.", {
          status: 400,
        });
      }
      return Response.json(status, { status: 201 });
    }
    // Reports are written server-side by the audit-stream edge function, never
    // posted by the browser — so there's no public report-write endpoint.
    return new Response("Not found", { status: 404 });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config: Config = {
  path: [
    "/api/reports/history",
    "/api/reports/recent",
    "/api/reports/latest",
    "/api/reports/tracked",
    "/api/reports/:id",
    "/api/reports/:id/schedule-daily",
  ],
  // Generous ceiling: these are small reads plus the occasional schedule write.
  rateLimit: { windowLimit: 120, windowSize: 60, aggregateBy: ["ip"] },
};
