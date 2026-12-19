<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { computed } from 'vue';
import type { Task } from '@/modules/tasks/types';

/** What the dialog tells about a task, or about a note, which has the same. */
type CreatedContent = Pick<
  Task,
  'createdAt' | 'updatedAt' | 'createdBy' | 'createdByName' | 'createdByEmail'
> & {
  editors?: Task['editors'];
};
import { useRouter } from 'vue-router';
import { formatDate as formatRelativeDate } from '@/common/utils/formatDate';
import { useNativePresentation } from '@/common/composables/useNativePresentation';
import {
  showNativeDetails,
  type NativeDetailsValue,
} from '@/common/utils/nativeSheet';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupMemberRoute } from '@/modules/groups/utils/routes';

const props = defineProps<{
  open: boolean;
  item: CreatedContent | null;
  isSuperAdmin?: boolean;
  title?: string;
}>();

const emit = defineEmits<{ cancel: [] }>();

const { t } = useI18n();
const groupId = useGroupPageId();

function formatDate(iso: string | undefined): string {
  if (!iso) return t('tasks.info.not_edited');
  return formatRelativeDate(iso);
}

const showUpdated = computed(() => {
  if (props.item?.editors?.length) return true;
  if (!props.item?.createdAt || !props.item?.updatedAt) return false;
  const diff = Math.abs(
    new Date(props.item.updatedAt).getTime() -
      new Date(props.item.createdAt).getTime(),
  );
  return diff > 30_000;
});

const router = useRouter();

/** A member as a row that opens their page, where they are still known. */
function memberValue(member: {
  id?: string | null;
  name?: string | null;
  email?: string | null;
}): NativeDetailsValue {
  return {
    text: member.name || t('common.unknown'),
    note: (props.isSuperAdmin && member.email) || undefined,
    action: member.id && member.name ? member.id : undefined,
  };
}

// The iOS app shows the facts as the system's sheet of grouped rows.
const { webOpen } = useNativePresentation(
  () => props.open,
  async () => {
    const item = props.item;
    const memberId = await showNativeDetails({
      title: props.title ?? t('tasks.info.title'),
      fields: [
        {
          label: t('tasks.info.created'),
          values: [{ text: formatDate(item?.createdAt) }],
        },
        {
          label: t('tasks.info.edited'),
          values: [
            showUpdated.value
              ? { text: formatDate(item?.updatedAt) }
              : { text: t('tasks.info.not_edited'), muted: true },
          ],
        },
        {
          label: t('tasks.info.created_by'),
          values: [
            memberValue({
              id: item?.createdBy,
              name: item?.createdByName,
              email: item?.createdByEmail,
            }),
          ],
        },
        ...(item?.editors?.length
          ? [
              {
                label: t('tasks.info.edited_by'),
                values: item.editors.map(memberValue),
              },
            ]
          : []),
      ],
    });
    if (memberId) void router.push(groupMemberRoute(groupId, memberId));
    emit('cancel');
  },
);
</script>

<template>
  <BaseModal :open="webOpen" sheet @cancel="emit('cancel')">
    <template #title>
      {{ title ?? t('tasks.info.title') }}
    </template>

    <template #content>
      <dl class="flex flex-col gap-4">
        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.info.created') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            {{ formatDate(item?.createdAt) }}
          </dd>
        </div>

        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.info.edited') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            <span v-if="showUpdated">{{ formatDate(item?.updatedAt) }}</span>
            <span v-else class="text-on-ghost-muted">{{
              t('tasks.info.not_edited')
            }}</span>
          </dd>
        </div>

        <div>
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.info.created_by') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            <BaseLink
              v-if="item?.createdBy && item.createdByName"
              :to="groupMemberRoute(groupId, item.createdBy)"
              @click="emit('cancel')"
              >{{ item.createdByName }}</BaseLink
            >
            <template v-else>{{
              item?.createdByName || t('common.unknown')
            }}</template>
            <span
              v-if="isSuperAdmin && item?.createdByEmail"
              class="text-on-ghost-muted text-sm ml-0.5"
            >
              ({{ item?.createdByEmail }})
            </span>
          </dd>
        </div>

        <div v-if="item?.editors?.length">
          <dt class="text-sm text-on-ghost-muted font-normal">
            {{ t('tasks.info.edited_by') }}
          </dt>
          <dd class="text-base text-on-ghost font-medium">
            <ul class="flex flex-col gap-1">
              <li
                v-for="(editor, index) in item.editors"
                :key="editor.id ?? index"
              >
                <BaseLink
                  v-if="editor.id && editor.name"
                  :to="groupMemberRoute(groupId, editor.id)"
                  @click="emit('cancel')"
                  >{{ editor.name }}</BaseLink
                >
                <template v-else>{{
                  editor.name || t('common.unknown')
                }}</template>
                <span
                  v-if="isSuperAdmin && editor.email"
                  class="text-on-ghost-muted text-sm ml-0.5"
                >
                  ({{ editor.email }})
                </span>
              </li>
            </ul>
          </dd>
        </div>
      </dl>
    </template>
  </BaseModal>
</template>
