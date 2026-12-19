<script setup lang="ts">
import { I18nT } from 'vue-i18n';

/**
 * Where the public and school holidays come from. Google Play asks apps that
 * show government information to link its source and to say that they don't
 * speak for a government.
 */
const OPEN_HOLIDAYS_URL = 'https://www.openholidaysapi.org';
</script>

<template>
  <i18n-t
    scope="global"
    keypath="groups.holiday_source"
    tag="span"
    class="text-xs/relaxed text-on-ghost-muted m-0"
  >
    <template #source>
      <BaseLink :to="OPEN_HOLIDAYS_URL" inline>OpenHolidays</BaseLink>
    </template>
  </i18n-t>
</template>
