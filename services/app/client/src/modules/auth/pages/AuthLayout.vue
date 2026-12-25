<script setup lang="ts">
import AppLogo from '@/shell/components/AppLogo.vue';
import AppLegalLinks from '@/shell/components/AppLegalLinks.vue';
import AuthPreferenceSwitches from '@/modules/auth/components/AuthPreferenceSwitches.vue';
</script>

<template>
  <div class="flex min-h-screen w-full flex-col bg-canvas">
    <header
      class="w-full px-6 pt-[calc(--spacing(2)+env(safe-area-inset-top,0px))] pb-2"
    >
      <div class="flex items-center justify-center gap-3 text-2xl font-bold">
        <AppLogo aria-hidden="true" />
        Olauda
      </div>
    </header>
    <main
      class="flex flex-1 items-center justify-center py-4 px-6 outline-none"
    >
      <router-view />
    </main>
    <footer class="flex flex-col items-center gap-2 px-6 pt-2 pb-6">
      <AuthPreferenceSwitches />
      <AppLegalLinks />
    </footer>
  </div>
</template>
