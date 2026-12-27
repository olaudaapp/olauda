<template>
  <kbd>
    <slot></slot>
  </kbd>
</template>

<style scoped>
kbd {
  display: inline-flex;
  align-items: center;
  font-family: var(--font-sans), sans-serif;
  font-size: 0.75rem;
  line-height: 1rem;
  padding: 0 6px;
  border-radius: var(--radius-sm);
  background-color: var(--color-ghost-hover);
  color: var(--color-on-ghost-muted);
  user-select: none;
  -webkit-user-select: none;
  cursor: default;
}
</style>
