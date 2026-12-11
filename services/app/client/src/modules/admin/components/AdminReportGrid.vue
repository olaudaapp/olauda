<!-- The grid every list of reports shares, so they all lay out alike. -->
<template>
  <div
    class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-x-8 gap-y-16"
  >
    <slot />
  </div>
</template>
