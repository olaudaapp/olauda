<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pencil } from '@lucide/vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';

const props = withDefaults(
  defineProps<{
    name: string;
    picture?: string | null;
    editable?: boolean;
    nameLabel: string;
    namePlaceholder: string;
    nameMaxLength: number;
    pictureLabel: string;
    changePictureLabel: string;
    /** Whether the name was saved; a failure is the owner's to report. */
    saveName: (name: string) => Promise<boolean>;
    savePicture: (image: Blob) => Promise<void>;
    removePicture: () => Promise<void> | void;
  }>(),
  { picture: null, editable: true },
);

const { t } = useI18n();

const editing = ref(false);
const saving = ref(false);
const draft = ref('');
const inputRef = ref<HTMLInputElement | null>(null);

const isMobileViewport = useIsMobileViewport();
const pictureMadeWay = computed(() => editing.value && isMobileViewport.value);

watch(
  editing,
  (isEditing) => {
    if (isEditing) inputRef.value?.focus();
  },
  { flush: 'post' },
);

// The name's text doubles as the sizer for the inline input, so it mirrors the
// draft while editing and keeps showing the saved draft until the new name
// arrives, avoiding a flash of the old one.
const shownName = computed(() => {
  if (editing.value) return draft.value || props.namePlaceholder;
  return saving.value ? draft.value.trim() : props.name;
});

const canSave = computed(
  () => props.editable && !saving.value && !!draft.value.trim(),
);

function startEditing() {
  draft.value = props.name;
  editing.value = true;
}

function cancelEditing() {
  editing.value = false;
}

async function save() {
  if (!canSave.value) return;
  const name = draft.value.trim();
  if (name === props.name) return cancelEditing();

  saving.value = true;
  try {
    if (await props.saveName(name)) editing.value = false;
  } finally {
    saving.value = false;
  }
}
</script>

<!-- A picture with a name beside it, both changed right where they stand. What
     the name belongs to, such as an email address, goes below it. -->
<template>
  <div class="flex items-center">
    <!-- On phones the picture makes way for the name while it is edited: width
         and scale shrink along one curve, so the receding picture never
         overlaps the name sliding after it. -->
    <div
      class="relative flex-shrink-0 w-24 mr-6 origin-left transition-[width,margin,scale,opacity,filter] duration-(--duration-inline-edit) ease-(--ease-settle)"
      :class="{
        'max-md:w-0 max-md:mr-0 max-md:scale-0 max-md:opacity-0 max-md:blur-xl':
          editing,
      }"
      :inert="pictureMadeWay"
    >
      <BaseAvatarPicker
        v-if="editable"
        :name="name"
        :picture="picture"
        :label="changePictureLabel"
        :menu-title="pictureLabel"
        :save="savePicture"
        :remove="removePicture"
      />
      <BaseAvatar v-else :name="name" :picture="picture" :size="24" />
    </div>

    <!-- The input covers the title where it stands. The actions get a column of
         their own beside it, or on phones a row below it that opens smoothly,
         so they never push anything after they appear. -->
    <div
      class="relative flex-1 min-w-0 grid md:grid-cols-[minmax(0,1fr)_auto] items-start md:gap-x-2 max-md:transition-[grid-template-rows] max-md:duration-(--duration-inline-edit) max-md:ease-(--ease-settle)"
      :class="
        editing ? 'max-md:grid-rows-[auto_1fr]' : 'max-md:grid-rows-[auto_0fr]'
      "
    >
      <div class="min-w-0">
        <!-- Positioned, unlike the heading inside it, so the input and its
             underline span the whole field while inheriting the heading's type. -->
        <div class="relative flex h-10 min-w-0 items-center gap-2">
          <h2 class="group/name min-w-0 leading-10">
            <span
              class="block overflow-hidden text-ellipsis whitespace-pre"
              :class="{ invisible: editing }"
              :aria-hidden="editing"
              >{{ shownName }}</span
            >
            <!-- Takes the heading's typeface over the one style.css gives every
                 input, or the title's glyphs change as editing starts. -->
            <input
              v-if="editing"
              ref="inputRef"
              v-model="draft"
              class="absolute inset-0 size-full p-0 bg-transparent border-0 outline-none [font-family:inherit]! placeholder:text-on-ghost-subtle"
              autocomplete="off"
              :aria-label="nameLabel"
              :maxlength="nameMaxLength"
              :placeholder="namePlaceholder"
              :readonly="saving"
              @keydown.enter.prevent="save"
              @keydown.esc.stop="cancelEditing"
            />
            <Transition
              enter-active-class="transition-[scale] duration-(--duration-inline-edit) ease-(--ease-settle)"
              enter-from-class="scale-x-0"
              leave-active-class="transition-[opacity] duration-(--duration-focus) ease-(--ease-focus)"
              leave-to-class="opacity-0"
            >
              <span
                v-if="editing"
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
            v-if="editable"
            enter-active-class="transition-[opacity,scale,filter] duration-(--duration-inline-edit) ease-(--ease-spring)"
            enter-from-class="opacity-0 scale-75 blur-xs"
            leave-active-class="pointer-events-none transition-[opacity,scale,filter] duration-(--duration-focus) ease-(--ease-focus)"
            leave-to-class="opacity-0 scale-75 blur-xs"
          >
            <BaseTooltip v-if="!editing" :content="t('common.actions.edit')">
              <BaseButton
                variant="ghost"
                :icon="Pencil"
                :aria-label="t('common.actions.edit')"
                @click="startEditing"
              />
            </BaseTooltip>
          </Transition>
        </div>

        <slot></slot>
      </div>

      <!-- Leaving beside the field, the actions give their column back at once
           and fade out where they stood, so the title's room never changes
           twice. Below it, their row closes as they fade. -->
      <Transition
        v-if="editable"
        enter-active-class="transition-[opacity,scale,filter] duration-(--duration-inline-edit) ease-(--ease-spring)"
        enter-from-class="opacity-0 scale-90 blur-xs"
        leave-active-class="pointer-events-none md:absolute md:top-0 md:right-0 transition-[opacity,scale,filter] duration-(--duration-focus) ease-(--ease-focus)"
        leave-to-class="opacity-0 scale-90 blur-xs"
      >
        <!-- The spacing sits inside, so the closed row is truly empty. -->
        <div
          v-if="editing"
          class="min-h-0 origin-top-right md:origin-right md:col-start-2 md:row-start-1"
        >
          <div class="flex h-full items-center justify-end gap-2 max-md:pt-3">
            <BaseButton variant="ghost" @click="cancelEditing">{{
              t('common.actions.cancel')
            }}</BaseButton>
            <BaseButton variant="action" :disabled="!canSave" @click="save">
              {{
                saving ? t('common.states.saving') : t('common.actions.save')
              }}
            </BaseButton>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>
