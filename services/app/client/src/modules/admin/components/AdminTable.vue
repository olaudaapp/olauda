<!-- Every table of the superadmin pages: dense, with its words in line with the
     text around it. A row that opens a page carries `data-opens` and lights up
     under the pointer. -->
<template>
  <BaseTableWrapper class="admin-table">
    <slot></slot>
  </BaseTableWrapper>
</template>

<style scoped>
/* The outer cells reach out of the page's text by their padding. */
.admin-table {
  width: auto;
  margin-inline: calc(var(--spacing) * -3);
}

/* The app's tables are as wide as their longest texts, which a column that
   takes the rest of the width would stretch without end. Texts stay on one
   line here instead, so a table too wide for the page scrolls sideways. */
.admin-table :deep(table) {
  min-width: 0;
}

.admin-table :deep(:is(th, td)) {
  min-width: 0;
  max-width: none;
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 3);
  white-space: nowrap;
}

.admin-table :deep(th) {
  border-bottom: 1px solid var(--color-ghost-border);
  color: var(--color-on-ghost-muted);
  font-size: var(--text-xs);
  font-weight: var(--font-weight-medium);
}

.admin-table :deep(td) {
  height: calc(var(--spacing) * 10);
  font-size: var(--text-sm);
}

/* The app's tables rule off every cell. */
.admin-table :deep(td)::after {
  content: none;
}

.admin-table :deep([data-numeric]) {
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.admin-table :deep(tr[data-opens]) {
  cursor: pointer;
}

@media (hover: hover) {
  .admin-table :deep(tr[data-opens]:hover td) {
    background-color: var(--color-ghost-hover);
  }
}

.admin-table :deep(tr[data-opens] td:first-child) {
  border-radius: var(--radius-lg) 0 0 var(--radius-lg);
}

.admin-table :deep(tr[data-opens] td:last-child) {
  border-radius: 0 var(--radius-lg) var(--radius-lg) 0;
}
</style>
