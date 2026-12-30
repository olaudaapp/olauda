<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import {
  type MinimumAppVersions,
  useMinimumAppVersions,
} from '@/modules/admin/composables/useMinimumAppVersions';
import type { AccessControls, AppPlatform } from '@/modules/admin/types';
import { PLATFORM_LABELS } from '@/modules/admin/utils/clientStats';
import {
  APP_PLATFORMS,
  formatAppVersion,
  minimumVersionProblem,
  parseAppVersion,
} from '@/modules/admin/utils/appVersions';

const props = defineProps<{
  controls: AccessControls;
}>();

const { saving, save } = useMinimumAppVersions();

function stored(platform: AppPlatform): string {
  const minimum =
    platform === 'ios'
      ? props.controls.minIosVersion
      : props.controls.minAndroidVersion;
  return minimum ?? '';
}

const draft = reactive<Record<AppPlatform, string>>({
  ios: stored('ios'),
  android: stored('android'),
});
const isChanged = computed(() =>
  APP_PLATFORMS.some((platform) => draft[platform].trim() !== stored(platform)),
);
// Problems show once the admin tried to save, not while typing.
const attempted = ref(false);

// Another superadmin's change arrives through live updates; it replaces a
// field only while nothing typed there is waiting to be saved. Each on its own:
// a field left behind would be saved as if it had been changed here.
for (const platform of APP_PLATFORMS) {
  watch(
    () => stored(platform),
    (minimum, before) => {
      if (draft[platform] === before) draft[platform] = minimum;
    },
  );
}

const newest = computed(() => props.controls.newestAppVersion ?? null);

const problems = computed(() => ({
  ios: minimumVersionProblem(draft.ios, newest.value),
  android: minimumVersionProblem(draft.android, newest.value),
}));

function errorOf(platform: AppPlatform): string {
  const problem = problems.value[platform];
  if (!attempted.value || !problem) return '';
  return problem === 'malformed'
    ? 'Enter a version like 2026.1201.0: the day it was built and the build of that day.'
    : `No app has this version yet. The newest is ${newest.value}.`;
}

/** What a field holds as the API stores it; empty serves every version. */
function minimumIn(raw: string): string | null {
  const version = parseAppVersion(raw);
  return version ? formatAppVersion(version) : null;
}

async function onSubmit() {
  attempted.value = true;
  if (APP_PLATFORMS.some((p) => problems.value[p]) || saving.value) return;

  const next: MinimumAppVersions = {
    ios: minimumIn(draft.ios),
    android: minimumIn(draft.android),
  };
  if (await save(props.controls, next)) {
    draft.ios = next.ios ?? '';
    draft.android = next.android ?? '';
    attempted.value = false;
  }
}
</script>

<template>
  <BaseSection
    title="Minimum App Versions"
    description="Older iOS and Android apps stop working and ask to be updated. Set a minimum only once a newer version is available in the App Store or on Google Play. Leave a field empty to allow every version."
  >
    <form class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseFormGroup
          v-for="platform in APP_PLATFORMS"
          :id="`app-version-${platform}`"
          :key="platform"
          :label="PLATFORM_LABELS[platform]"
          :error="errorOf(platform)"
        >
          <BaseInput
            :id="`app-version-${platform}`"
            v-model="draft[platform]"
            class="font-mono"
            inputmode="decimal"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            placeholder="2026.1201.0"
          />
        </BaseFormGroup>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p v-if="newest" class="type-secondary">
          Newest version built: {{ newest }}
        </p>
        <BaseButton
          type="submit"
          variant="action"
          class="ml-auto"
          :disabled="!isChanged"
          :loading="saving"
        >
          Save
        </BaseButton>
      </div>
    </form>
  </BaseSection>
</template>
