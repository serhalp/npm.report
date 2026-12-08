<script lang="ts">
  import Stat from "./Stat.svelte";
  import { anyTrustCount, strongTrustCount, trustPercent } from "#shared/reportHistory";
  import type { TrustLevel } from "#shared/types";

  interface Props {
    total: number;
    byLevel: Record<TrustLevel, number>;
    deprecated: number;
    scopeLabel?: string;
    class?: string;
  }

  let { total, byLevel, deprecated, scopeLabel, class: className = "" }: Props = $props();

  function formatPercent(value: number): string {
    return `${value.toFixed(value % 1 === 0 ? 0 : 1)}%`;
  }

  function pctCount(count: number): string {
    return `${formatPercent(trustPercent(count, total))} (${count.toLocaleString()})`;
  }

  let strong = $derived(strongTrustCount({ byLevel }));
  let any = $derived(anyTrustCount({ total, byLevel }));
  let none = $derived(byLevel.none);
  let scopeDisplay = $derived(scopeLabel === "ALL org packages" ? "all org packages" : scopeLabel);
</script>

<div class={`trust-summary${className ? ` ${className}` : ""}`}>
  <div class="statgrid trust-summary__grid">
    <Stat k="Strong trust" v={pctCount(strong)} variant="strong">
      <span class="trust-summary__item">
        <span class="trust-summary__swatch history-segment--staged" aria-hidden="true"></span>
        <span><strong>{byLevel.stagedPublish.toLocaleString()}</strong> staged publish</span>
      </span>
      <span class="trust-summary__sep" aria-hidden="true">·</span>
      <span class="trust-summary__item">
        <span class="trust-summary__swatch history-segment--trusted" aria-hidden="true"></span>
        <span><strong>{byLevel.trustedPublisher.toLocaleString()}</strong> trusted publisher</span>
      </span>
    </Stat>

    <Stat k="Any trust" v={pctCount(any)} variant="any">
      <span class="trust-summary__item">
        <span class="trust-summary__swatch trust-summary__swatch--strong" aria-hidden="true"></span>
        <span><strong>{strong.toLocaleString()}</strong> strong</span>
      </span>
      <span class="trust-summary__sep" aria-hidden="true">+</span>
      <span class="trust-summary__item">
        <span class="trust-summary__swatch history-segment--provenance" aria-hidden="true"></span>
        <span><strong>{byLevel.provenance.toLocaleString()}</strong> provenance only</span>
      </span>
    </Stat>

    <Stat k="No trust signal" v={pctCount(none)} variant="risk">
      <span class="trust-summary__item">
        <span class="trust-summary__swatch history-segment--none" aria-hidden="true"></span>
        <span>no trust metadata detected</span>
      </span>
    </Stat>
  </div>

  <div class="trust-summary__meta">
    <span>
      <strong>{total.toLocaleString()}</strong>
      {total === 1 ? "package" : "packages"} in scope{#if scopeDisplay}
        <span class="trust-summary__sep" aria-hidden="true">·</span>
        <span>{scopeDisplay}</span>{/if}
    </span>
    <span class:flag={deprecated > 0}>
      <strong>{deprecated.toLocaleString()}</strong> deprecated latest
    </span>
  </div>
</div>
