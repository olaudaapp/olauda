<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pencil, Plus, Trash2 } from '@lucide/vue';
import { PLUS_ICON_CLASSES } from '@/shell/composables/usePageActions';
import AdminSystemAnnouncementFormModal from '@/modules/admin/components/AdminSystemAnnouncementFormModal.vue';
import { useAdminAnnouncements } from '@/modules/admin/composables/useAdminAnnouncements';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import type { AdminSystemAnnouncement } from '@/modules/admin/types';

const { active, scheduled, loading, remove } = useAdminAnnouncements();
const { fmtDateTime } = useAdminFormat();
const { t } = useI18n();

const sections = computed(() =>
  [
    { status: 'active', announcements: active.value },
    { status: 'scheduled', announcements: scheduled.value },
  ].filter((section) => section.announcements.length > 0),
);
const isEmpty = computed(() => sections.value.length === 0);

/** What a row tells about an announcement besides its text. */
function detailsOf(a: AdminSystemAnnouncement): string[] {
  const start = fmtDateTime(a.startsAt);
  const timeframe = a.endsAt
    ? t(`admin.announcements.timeframe.${a.status}_until`, {
        start,
        end: fmtDateTime(a.endsAt),
      })
    : t(`admin.announcements.timeframe.${a.status}`, { start });

  return [
    timeframe,
    ...(a.endsAt ? [] : [t('admin.announcements.timeframe.no_end')]),
    ...(a.status === 'active'
      ? [t('admin.announcements.read_count', a.readCount)]
      : []),
    ...(a.authorEmail ? [a.authorEmail] : []),
  ];
}

const formOpen = ref(false);
/** Remounts the form, so each opening starts from a fresh draft. */
const formKey = ref(0);
const editing = ref<AdminSystemAnnouncement | null>(null);

function openForm(announcement: AdminSystemAnnouncement | null) {
  editing.value = announcement;
  formKey.value += 1;
  formOpen.value = true;
}

function onSaved() {
  formOpen.value = false;
}
</script>

<template>
  <BasePageHeader>
    {{ t('admin.announcements.title') }}
    <template #action>
      <BaseIconButton
        :label="t('admin.announcements.actions.create')"
        variant="action"
        :icon="Plus"
        :icon-classes="PLUS_ICON_CLASSES.md"
        @click="openForm(null)"
      />
    </template>
  </BasePageHeader>

  <BaseLoading v-if="loading && isEmpty" />
  <div v-else-if="isEmpty" class="text-on-ghost-muted py-2">
    {{ t('admin.announcements.empty') }}
  </div>
  <div v-else class="flex flex-col gap-6">
    <BaseSection
      v-for="section in sections"
      :key="section.status"
      :title="t(`admin.announcements.sections.${section.status}`)"
    >
      <ul class="flex flex-col divide-y divide-ghost-border">
        <li
          v-for="a in section.announcements"
          :key="a.id"
          class="flex items-center gap-3 py-3"
        >
          <div class="flex flex-col flex-1 min-w-0 gap-1">
            <div class="text-base text-on-ghost break-words">
              {{ a.content }}
            </div>
            <div class="flex flex-wrap gap-x-3 type-secondary">
              <span v-if="a.important" class="font-bold text-danger">{{
                t('announcements.important')
              }}</span>
              <span
                v-for="(detail, i) in detailsOf(a)"
                :key="i"
                class="min-w-0 break-words"
                >{{ detail }}</span
              >
            </div>
          </div>
          <BaseRow class="shrink-0">
            <BaseIconButton
              v-if="a.status === 'scheduled'"
              :label="t('common.actions.edit')"
              size="sm"
              :icon="Pencil"
              @click="openForm(a)"
            />
            <BaseIconButton
              :label="t('common.actions.delete')"
              size="sm"
              :icon="Trash2"
              @click="remove(a)"
            />
          </BaseRow>
        </li>
      </ul>
    </BaseSection>
  </div>

  <AdminSystemAnnouncementFormModal
    v-if="formKey"
    :key="formKey"
    :open="formOpen"
    :announcement="editing"
    @cancel="formOpen = false"
    @saved="onSaved"
  />
</template>
