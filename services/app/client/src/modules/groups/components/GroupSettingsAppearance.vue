<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupGeneralSettings } from '@/modules/groups/composables/useGroupGeneralSettings';
import { Pencil } from '@lucide/vue';
import type { GroupAvatarUpload } from '@/api/files';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import GroupAvatarMenu from './GroupAvatarMenu.vue';
import { GROUP_NAME_MAX_LENGTH } from '@/modules/groups/types';

const confirmModal = useConfirmModal();
const { t } = useI18n();
const groupId = useGroupPageId();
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

const isMobileViewport = useIsMobileViewport();
const avatarMadeWay = computed(
  () => editingGroupName.value && isMobileViewport.value,
);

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
    <div class="flex items-center">
      <!-- On phones the picture makes way for the name while it is edited:
           width and scale shrink along one curve, so the receding picture
           never overlaps the name sliding after it. -->
      <div
        class="relative flex-shrink-0 w-24 mr-6 origin-left transition-[width,margin,scale,opacity,filter] duration-(--duration-inline-edit) ease-(--ease-settle)"
        :class="{
          'max-md:w-0 max-md:mr-0 max-md:scale-0 max-md:opacity-0 max-md:blur-xl':
            editingGroupName,
        }"
        :inert="avatarMadeWay"
      >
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
          :group-id="groupId"
          :has-picture="!!activeGroupAvatarUrl"
          :save="saveAvatar"
          class="left-0 mt-2 z-30 min-w-45"
          @close="isMenuOpen = false"
          @remove="deleteAvatar"
        />
      </div>

      <!-- The input covers the title where it stands. The actions get a
           column of their own beside it, or on phones a row below it that
           opens smoothly, so they never push anything after they appear. -->
      <div
        class="relative flex-1 min-w-0 grid md:grid-cols-[minmax(0,1fr)_auto] items-center md:gap-x-2 max-md:transition-[grid-template-rows] max-md:duration-(--duration-inline-edit) max-md:ease-(--ease-settle)"
        :class="
          editingGroupName
            ? 'max-md:grid-rows-[--spacing(10)_1fr]'
            : 'max-md:grid-rows-[--spacing(10)_0fr]'
        "
      >
        <!-- Positioned, unlike the heading inside it, so the input and its
             underline span the whole field while inheriting the heading's type. -->
        <div class="relative flex h-10 min-w-0 items-center gap-2">
          <h2 class="group/name min-w-0 leading-10">
            <span
              class="block overflow-hidden text-ellipsis whitespace-pre"
              :class="{ invisible: editingGroupName }"
              :aria-hidden="editingGroupName"
              >{{ groupNameText }}</span
            >
            <!-- Takes the heading's typeface over the one style.css gives
                 every input, or the title's glyphs change as editing starts. -->
            <input
              v-if="editingGroupName"
              id="group-name"
              ref="groupNameInputRef"
              v-model="newGroupName"
              class="absolute inset-0 size-full p-0 bg-transparent border-0 outline-none [font-family:inherit]! placeholder:text-on-ghost-subtle"
              autocomplete="off"
              :maxlength="GROUP_NAME_MAX_LENGTH"
              :placeholder="t('groups.fields.name.placeholder')"
              :readonly="savingGroupName"
              @keydown.enter.prevent="saveGroupName"
              @keydown.esc.stop="cancelEditGroupName"
            />
            <Transition
              enter-active-class="transition-[scale] duration-(--duration-inline-edit) ease-(--ease-settle)"
              enter-from-class="scale-x-0"
              leave-active-class="transition-[opacity] duration-(--duration-focus) ease-(--ease-focus)"
              leave-to-class="opacity-0"
            >
              <span
                v-if="editingGroupName"
                class="absolute inset-x-0 bottom-0 h-0.5 origin-left"
                aria-hidden="true"
              >
                <span
                  class="block size-full rounded-full bg-ghost-border transition-colors duration-(--duration-focus) ease-(--ease-focus) group-focus-within/name:bg-focus"
                />
              </span>
            </Transition>
          </h2>

          <Transition
            v-if="canEditSettings"
            enter-active-class="transition-[opacity,scale,filter] duration-(--duration-inline-edit) ease-(--ease-spring)"
            enter-from-class="opacity-0 scale-75 blur-xs"
            leave-active-class="pointer-events-none transition-[opacity,scale,filter] duration-(--duration-focus) ease-(--ease-focus)"
            leave-to-class="opacity-0 scale-75 blur-xs"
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
          </Transition>
        </div>

        <!-- Leaving beside the field, the actions give their column back at
             once and fade out where they stood, so the title's room never
             changes twice. Below it, their row closes as they fade. -->
        <Transition
          v-if="canEditSettings"
          enter-active-class="transition-[opacity,scale,filter] duration-(--duration-inline-edit) ease-(--ease-spring)"
          enter-from-class="opacity-0 scale-90 blur-xs"
          leave-active-class="pointer-events-none md:absolute md:inset-y-0 md:right-0 transition-[opacity,scale,filter] duration-(--duration-focus) ease-(--ease-focus)"
          leave-to-class="opacity-0 scale-90 blur-xs"
        >
          <!-- The spacing sits inside, so the closed row is truly empty. -->
          <div
            v-if="editingGroupName"
            class="min-h-0 origin-top-right md:origin-right md:col-start-2 md:row-start-1"
          >
            <div class="flex h-full items-center justify-end gap-2 max-md:pt-3">
              <BaseButton variant="ghost" @click="cancelEditGroupName">{{
                t('common.actions.cancel')
              }}</BaseButton>
              <BaseButton
                variant="action"
                :disabled="!canSaveGroupName"
                @click="saveGroupName"
              >
                {{
                  savingGroupName
                    ? t('common.states.saving')
                    : t('common.actions.save')
                }}
              </BaseButton>
            </div>
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>
