<script lang="ts">
  import DataTable from "./DataTable.svelte";
  import type { Column } from "./dataTableTypes";
  import ExportButtons from "./ExportButtons.svelte";
  import TrustSummary from "./TrustSummary.svelte";
  import { formatDate, formatDateTime } from "#client/dateFormatting";
  import { compare } from "verkit";
  import type { TrustReport, TrustRow } from "#shared/types";
  import { LEVEL_LABEL, LEVEL_ORDER, yn } from "./reportFormatting";

  interface Props {
    report: TrustReport;
    onToast: (message: string) => void;
  }

  let { report, onToast }: Props = $props();

  let rows = $derived(report.rows);
  let summary = $derived(report.summary);

  const columns: Column<TrustRow>[] = [
    { key: "pkg", header: "Package" },
    {
      key: "version",
      header: "Version",
      compare: (a, b) => compare(a.version, b.version),
    },
    {
      key: "level",
      header: "Trust level",
      value: (row) => LEVEL_ORDER[row.level],
      cell: (row) => ({
        text: LEVEL_LABEL[row.level],
        badgeClass: `badge--${row.level}`,
      }),
    },
    { key: "publisher", header: "Publisher" },
    {
      key: "downloads",
      header: "Downloads/wk",
      numeric: true,
      value: (row) => row.downloads,
      cell: (row) => row.downloads ?? { text: "?", muted: true },
    },
    {
      key: "latestPublish",
      header: "Latest publish",
      value: (row) => row.latestPublish,
      cell: (row) => ({
        text: formatDate(row.latestPublish),
        dateTime: row.latestPublish,
        title: formatDateTime(row.latestPublish),
      }),
    },
    {
      key: "deprecated",
      header: "Deprecated",
      value: (row) => (row.deprecated ? 1 : 0),
      cell: (row) =>
        row.deprecated ? { text: "DEPRECATED", flag: true } : { text: "—", muted: true },
    },
  ];

  const csvColumns = [
    { key: "pkg", header: "package" },
    { key: "latestPublish", header: "latest_publish_iso" },
    { key: "version", header: "latest_version" },
    { key: "level", header: "trust_level" },
    { key: "provenance", header: "provenance" },
    { key: "trustedPublisher", header: "trustedPublisher" },
    { key: "stagedPublish", header: "stagedPublish" },
    { key: "publisher", header: "publisher" },
    { key: "deprecated", header: "deprecated" },
    { key: "downloads", header: "downloads_last_week" },
  ];

  let csvRows = $derived(
    rows.map((row) => ({
      pkg: row.pkg,
      latestPublish: row.latestPublish,
      version: row.version,
      level: row.level,
      publisher: row.publisher,
      provenance: yn(row.provenance),
      trustedPublisher: yn(row.trustedPublisher),
      stagedPublish: yn(row.stagedPublish),
      deprecated: yn(row.deprecated),
      downloads: row.downloads ?? "?",
    })),
  );
</script>

<div>
  <TrustSummary
    class="trust-view__summary"
    total={summary.total}
    byLevel={summary.byLevel}
    deprecated={summary.deprecated}
    scopeLabel={summary.scopeLabel}
  />
  <div class="table-tools">
    <span class="table-meta" role="status" aria-live="polite" aria-atomic="true">
      {rows.length} packages · click a column to sort
    </span>
    <ExportButtons
      json={report}
      {csvRows}
      {csvColumns}
      filenameBase="package-trust-level"
      label="Package trust level report exports"
      {onToast}
    />
  </div>
  <DataTable {columns} {rows} caption="Package trust level report" />
</div>
