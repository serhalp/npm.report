<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    k: string;
    v: string | number;
    sub?: string;
    variant?: "accent" | "strong" | "any" | "risk";
    children?: Snippet;
  }

  let { k, v, sub, variant, children }: Props = $props();
</script>

<div class={`stat${variant ? ` stat--${variant}` : ""}`}>
  <div class="k">{k}</div>
  <div class="v">
    {typeof v === "number" ? v.toLocaleString() : v}
    {#if sub}
      <small> {sub}</small>
    {/if}
  </div>
  {#if children}
    <div class="stat__detail">
      {@render children()}
    </div>
  {/if}
</div>
