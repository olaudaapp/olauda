<script setup lang="ts">
import { ChevronRight, CircleAlert } from '@lucide/vue';
import { useAdminAttention } from '@/modules/admin/composables/useAdminAttention';
import { ADMIN_PAGES } from '@/modules/admin/utils/adminPages';
import AdminAllClear from './AdminAllClear.vue';

const { items, checked } = useAdminAttention();
</script>

<!-- What needs a look right now, each leading to where it can be dealt with. -->
<template>
  <BaseSection v-if="items.length" title="Needs Attention">
    <ul class="row-bleed">
      <li v-for="item in items" :key="item.key">
        <RouterLink
          :to="item.to"
          class="flex min-h-11 items-center gap-3 py-2 row-link"
        >
          <component
            :is="item.urgent ? CircleAlert : ADMIN_PAGES[item.page].icon"
            :size="20"
            class="shrink-0"
            :class="item.urgent ? 'text-danger' : 'text-on-ghost-muted'"
            :aria-label="item.urgent ? 'Problem' : undefined"
          />
          <span
            class="flex min-w-0 flex-1 flex-col gap-x-4 sm:flex-row sm:items-baseline"
          >
            <span class="font-medium">{{ item.title }}</span>
            <span v-if="item.detail" class="type-secondary">{{
              item.detail
            }}</span>
          </span>
          <ChevronRight
            :size="18"
            class="shrink-0 text-on-ghost-muted"
            aria-hidden="true"
          />
        </RouterLink>
      </li>
    </ul>
  </BaseSection>
  <AdminAllClear v-else-if="checked">Nothing needs attention</AdminAllClear>
  <!-- Keeps the place of what is about to show. -->
  <div v-else class="min-h-7"></div>
</template>
