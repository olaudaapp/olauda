<script setup lang="ts">
import AdminAccessAppVersions from '@/modules/admin/components/AdminAccessAppVersions.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import { useAccessControls } from '@/modules/admin/composables/useAccessControls';

const { query, saving, setSwitch } = useAccessControls();
</script>

<template>
  <div class="max-w-page">
    <AdminLoad
      v-slot="{ data }"
      :query="query"
      error="Couldn’t load the access settings."
    >
      <div class="flex flex-col gap-10">
        <!-- Shutdown closes sign-ups as well, but the switch keeps showing
             what holds once it ends, so that can be decided before. -->
        <div class="list-bleed">
          <BaseList
            label="Pause Sign-Ups"
            :desc="
              data.shutdown
                ? 'Closed anyway during the shutdown. This decides whether they open again afterwards.'
                : 'Nobody can create a new account, including with Google or Apple. Confirmation links already sent work again only after the pause ends.'
            "
            toggle
            :checked="data.registrationPaused"
            :disabled="saving"
            @update:checked="(on) => setSwitch('registrationPaused', on)"
          />
          <BaseList
            label="Shutdown"
            desc="Only superadmins can use Olauda. Everyone else is sent to the sign-in page but stays signed in and can continue right after."
            toggle
            :checked="data.shutdown"
            :disabled="saving"
            :separator="false"
            @update:checked="(on) => setSwitch('shutdown', on)"
          />
        </div>
        <AdminAccessAppVersions :controls="data" />
      </div>
    </AdminLoad>
  </div>
</template>
