<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { Pencil } from '@lucide/vue';
import type { GroupAvatarUpload } from '@/api/files';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import GroupAvatarMenu from './GroupAvatarMenu.vue';
import { GROUP_NAME_MAX_LENGTH } from '@/modules/groups/types';

const confirmModal = useConfirmModal();
const { t } = useI18n();
const { activeGroupAvatarUrl, checkPermission } = useGroups();
const canEditSettings = computed(() => checkPermission('edit_group_profile'));

const {
  groupName,
  editingGroupName,
  newGroupName,
  savingGroupName,
  startEditGroupName,
  cancelEditGroupName,
  saveGroupName: submitGroupName,
  saveGroupAvatar,
} = useGroupGeneralSettings();

const groupNameInputRef = ref<HTMLInputElement | null>(null);

watch(
  editingGroupName,
  (editing) => {
    if (editing) groupNameInputRef.value?.focus();
  },
  { flush: 'post' },
);

// The name text doubles as the sizer for the inline input, so it mirrors the
// draft while editing and keeps showing the saved draft until the refreshed
// group name arrives, avoiding a flash of the old name.
const groupNameText = computed(() => {
  if (editingGroupName.value)
    return newGroupName.value || t('groups.fields.name.placeholder');
  if (savingGroupName.value) return newGroupName.value.trim();
  return groupName.value;
});

const canSaveGroupName = computed(
  () =>
    canEditSettings.value &&
    !savingGroupName.value &&
    !!newGroupName.value.trim(),
);

function saveGroupName() {
  if (canSaveGroupName.value) void submitGroupName();
}

const savingAvatar = ref(false);
const isMenuOpen = ref(false);

const { handlers: menuTrigger } = useMenuTrigger(isMenuOpen, () => {
  isMenuOpen.value = !isMenuOpen.value;
});

const saveAvatar = (upload: GroupAvatarUpload) =>
  void saveGroupAvatar(upload.id);

async function deleteAvatar() {
  const isConfirmed = await confirmModal.ask({
    title: t('groups.picture.confirm_delete.title'),
    content: t('groups.picture.confirm_delete.description'),
    submitText: t('common.actions.delete'),
    danger: true,
  });

  if (!isConfirmed) return;

  savingAvatar.value = true;
  await saveGroupAvatar(null);
  savingAvatar.value = false;
}
</script>

<template>
  <div>
    <div class="flex items-center gap-6">
      <div class="relative flex-shrink-0">
        <button
          v-if="canEditSettings"
          type="button"
          class="group relative block rounded-full cursor-pointer outline-none transition-focus focus-visible:shadow-focus-ring disabled:cursor-not-allowed"
          :aria-label="t('groups.actions.change_picture')"
          aria-haspopup="menu"
          :aria-expanded="isMenuOpen"
          :disabled="savingAvatar"
          @pointerdown="menuTrigger.pointerdown"
          @click.stop="menuTrigger.click"
        >
          <BaseAvatar
            :name="groupName"
            :picture="activeGroupAvatarUrl"
            :size="24"
          />
          <span
            class="absolute bottom-0 right-0 flex p-2 rounded-full bg-action text-on-action ring-4 ring-canvas transition-hover group-hover:bg-action-hover group-active:bg-action-hover group-disabled:opacity-50"
            aria-hidden="true"
          >
            <Pencil :size="18" />
          </span>
        </button>

        <BaseAvatar
          v-else
          :name="groupName"
          :picture="activeGroupAvatarUrl"
          :size="24"
        />

        <div
          v-if="savingAvatar"
          class="absolute inset-0 bg-zinc-950/70 rounded-full flex items-center justify-center z-20"
        >
          <BaseSpinner />
        </div>

        <GroupAvatarMenu
          v-if="canEditSettings"
          v-model:busy="savingAvatar"
          :open="isMenuOpen"
          :has-picture="!!activeGroupAvatarUrl"
          :save="saveAvatar"
          class="left-0 mt-2 z-30 min-w-45"
          @close="isMenuOpen = false"
          @remove="deleteAvatar"
        />
      </div>

      <div class="flex-1 min-w-0 flex flex-col">
        <div
          class="flex items-center gap-2 min-h-10 max-md:grid max-md:grid-cols-[repeat(2,minmax(0,auto))]"
          :class="{ 'max-md:justify-start': !editingGroupName }"
        >
          <h2
            class="relative max-w-full justify-self-start"
            :class="
              editingGroupName
                ? 'min-w-48 max-md:col-span-2 max-md:w-full'
                : 'min-w-0'
            "
          >
            <span
              class="block overflow-hidden text-ellipsis whitespace-pre"
              :class="{ invisible: editingGroupName }"
              :aria-hidden="editingGroupName"
              >{{ groupNameText }}</span
            >
            <input
              v-if="editingGroupName"
              id="group-name"
              ref="groupNameInputRef"
              v-model="newGroupName"
              class="peer absolute inset-0 w-full p-0 bg-transparent border-0 outline-none placeholder:text-on-ghost-subtle"
              autocomplete="off"
              :maxlength="GROUP_NAME_MAX_LENGTH"
              :placeholder="t('groups.fields.name.placeholder')"
              :readonly="savingGroupName"
              @keydown.enter.prevent="saveGroupName"
              @keydown.esc.stop="cancelEditGroupName"
            />
            <Transition enter-from-class="scale-x-0" leave-to-class="scale-x-0">
              <span
                v-if="editingGroupName"
                class="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full origin-left bg-ghost-border peer-focus:bg-focus transition-[scale,background-color] duration-(--duration-focus) ease-(--ease-settle)"
                aria-hidden="true"
              />
            </Transition>
          </h2>

          <Transition
            v-if="canEditSettings"
            mode="out-in"
            enter-active-class="transition-[opacity,scale] duration-(--duration-focus) ease-(--ease-settle)"
            enter-from-class="opacity-0 scale-90"
            leave-active-class="transition-[opacity,scale] duration-(--duration-hover) ease-(--ease-focus)"
            leave-to-class="opacity-0 scale-90"
          >
            <BaseTooltip
              v-if="!editingGroupName"
              :content="t('common.actions.edit')"
            >
              <BaseButton
                variant="ghost"
                :icon="Pencil"
                :aria-label="t('common.actions.edit')"
                @click="startEditGroupName"
              />
            </BaseTooltip>

            <BaseRow
              v-else
              justify="end"
              class="shrink-0 flex-nowrap max-md:col-span-2"
            >
              <BaseButton variant="ghost" @click="cancelEditGroupName">{{
                t('common.actions.cancel')
              }}</BaseButton>
              <BaseButton
                :disabled="!canSaveGroupName"
                variant="action"
                @click="saveGroupName"
              >
                {{
                  savingGroupName
                    ? t('common.states.saving')
                    : t('common.actions.save')
                }}
              </BaseButton>
            </BaseRow>
          </Transition>
        </div>
      </div>
    </div>
  </div>
</template>
