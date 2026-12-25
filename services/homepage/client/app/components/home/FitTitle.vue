<script setup lang="ts">
defineProps<{
  /** The title, with a line break where it splits when one line would be too small. */
  text: string;
}>();
</script>

<!--
  Sizes the title so it fills its width, in CSS alone so the server-rendered page never jumps.

  Two hidden copies at a fixed small size are measured: the title on one line, and its longest
  line when split at its line break. Each sits beside a growing flex item that is a size
  container, so that item's width is the available width minus the copy's. Registered
  properties capture those widths, and tan(atan2(a, b)) divides one length by another.

  The title stays on one line while that costs it little: at least 80% of the size it gets when
  split at its line break, where the longer line fills the width. Otherwise it splits.
-->
<template>
  <span class="fit">
    <span class="fit-row">
      <span class="fit-room fit-room-line">
        <span class="fit-row fit-row-lines">
          <span class="fit-room">
            <span class="fit-text">{{ text }}</span>
          </span>
          <span class="fit-measure fit-measure-lines" aria-hidden="true">{{ text }}</span>
        </span>
      </span>
      <span class="fit-measure fit-measure-line" aria-hidden="true">{{ text }}</span>
    </span>
  </span>
</template>

<style scoped>
@property --fit-available {
  syntax: '<length>';
  inherits: true;
  initial-value: 0px;
}
@property --fit-rest-line {
  syntax: '<length>';
  inherits: true;
  initial-value: 0px;
}
@property --fit-rest-lines {
  syntax: '<length>';
  inherits: true;
  initial-value: 0px;
}

.fit {
  --fit-measure-size: 10px;
  --fit-one-line-share: 0.8;
  --fit-max-size: min(13svh, 6.65rem);
  display: block;
  container-type: inline-size;
}
.fit-row {
  display: flex;
  align-items: flex-start;
}
.fit-room {
  flex: 1;
  container-type: inline-size;
}
/* Each container query unit resolves against the nearest container above the element. */
.fit-room-line {
  --fit-available: 100cqi;
}
.fit-row-lines {
  --fit-rest-line: 100cqi;
  width: var(--fit-available);
}
.fit-text {
  --fit-rest-lines: 100cqi;
  /* The 0.99 keeps rounding from pushing the last word onto a new line. */
  --fit-size-line: calc(
    var(--fit-measure-size) * 0.99 *
      tan(atan2(var(--fit-available), var(--fit-available) - var(--fit-rest-line)))
  );
  --fit-size-lines: calc(
    var(--fit-measure-size) * 0.99 *
      tan(atan2(var(--fit-available), var(--fit-available) - var(--fit-rest-lines)))
  );
  /* 1 while one line keeps enough of the size two lines would get, otherwise 0. */
  --fit-one-line: clamp(
    0,
    tan(
      atan2(
        var(--fit-size-line) - var(--fit-one-line-share) *
          min(var(--fit-max-size), var(--fit-size-lines)),
        0.01px
      )
    ),
    1
  );
  display: block;
  width: var(--fit-available);
  font-size: min(
    var(--fit-max-size),
    var(--fit-size-lines) + var(--fit-one-line) * (var(--fit-size-line) - var(--fit-size-lines))
  );
  letter-spacing: var(--text-hero--letter-spacing);
  white-space: var(--fit-white-space, normal);
  text-wrap: balance;
}
.fit-measure {
  flex: none;
  visibility: hidden;
  font-size: var(--fit-measure-size);
  letter-spacing: var(--text-hero--letter-spacing);
}
.fit-measure-line {
  white-space: nowrap;
}
.fit-measure-lines {
  white-space: pre-line;
}
</style>
