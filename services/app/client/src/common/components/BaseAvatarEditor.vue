<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAvatarChange } from '@/common/composables/useAvatarChange';
import { portraitOf } from '@/common/utils/portraits';
import type BaseAvatarInput from './BaseAvatarInput.vue';

const props = defineProps<{
  name: string;
  picture?: string | null;
  /** Whose it is, for people (see BaseAvatar). */
  personId?: string;
  /** What pressing it does, for screen readers. */
  label: string;
  /** Uploads and saves the cropped picture; rejects if it could not. */
  save: (image: Blob) => Promise<void>;
  /** Takes the picture away, once the owner has asked if need be. */
  remove: () => Promise<void> | void;
}>();

const { t } = useI18n();

const input = useTemplateRef<InstanceType<typeof BaseAvatarInput>>('input');

const { busy, saving, shownPicture, pictureKey, savePicture, removePicture } =
  useAvatarChange({
    picture: () => props.picture,
    save: (image) => props.save(image),
    remove: () => props.remove(),
    standIn: () => (props.personId ? portraitOf(props.personId) : undefined),
  });
</script>

<!-- A picture the user may change. Opened large, it can be changed there. -->
<template>
  <BaseAvatarViewer
    :name="name"
    :picture="shownPicture"
    :picture-key="pictureKey ?? personId ?? name"
    :person-id="personId"
    :size="24"
    :label="label"
  >
    <template #actions>
      <div data-viewer-control>
        <BaseButton
          :variant="picture ? 'ghost' : 'action'"
          surface
          full
          :loading="saving"
          :disabled="busy"
          @click="input?.upload()"
        >
          {{
            picture
              ? t('common.actions.change_photo')
              : t('common.actions.add_photo')
          }}
        </BaseButton>
      </div>
      <Transition
        enter-active-class="transition-[opacity,scale,filter] duration-inline-edit ease-spring"
        enter-from-class="opacity-0 scale-90 blur-xs"
        leave-active-class="pointer-events-none transition-[opacity,scale,filter] duration-focus ease-focus"
        leave-to-class="opacity-0 scale-90 blur-xs"
      >
        <div v-if="picture" data-viewer-control>
          <BaseButton
            variant="danger"
            full
            :disabled="busy"
            @click="removePicture"
          >
            {{ t('common.actions.delete_photo') }}
          </BaseButton>
        </div>
      </Transition>
    </template>
  </BaseAvatarViewer>

  <BaseAvatarInput ref="input" elevated @choose="savePicture" />
</template>
