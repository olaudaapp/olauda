<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  type MinimumAppVersions,
  useMinimumAppVersions,
} from '@/modules/admin/composables/useMinimumAppVersions';
import type { AccessControls, AppPlatform } from '@/modules/admin/types';
import {
  formatAppVersion,
  minimumVersionProblem,
  parseAppVersion,
} from '@/modules/admin/utils/appVersions';

const props = defineProps<{
  controls: AccessControls;
}>();

const { t } = useI18n();
const { saving, save } = useMinimumAppVersions();

const PLATFORMS: AppPlatform[] = ['ios', 'android'];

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
// Problems show once the admin tried to save, not while typing.
const attempted = ref(false);

// Another admin's change arrives through live updates; it replaces the
// fields only while nothing typed here is waiting to be saved.
watch(
  () => [stored('ios'), stored('android')] as const,
  ([ios, android], [oldIos, oldAndroid]) => {
    if (draft.ios === oldIos && draft.android === oldAndroid) {
      draft.ios = ios;
      draft.android = android;
    }
  },
);

const newest = computed(() => props.controls.newestAppVersion ?? null);

const problems = computed(() => ({
  ios: minimumVersionProblem(draft.ios, newest.value),
  android: minimumVersionProblem(draft.android, newest.value),
}));

function errorOf(platform: AppPlatform): string {
  const problem = problems.value[platform];
  if (!attempted.value || !problem) return '';
  return problem === 'malformed'
    ? t('admin.access.errors.min_version_malformed')
    : t('admin.access.errors.min_version_not_built', {
        version: newest.value,
      });
}

/** What a field holds as the API stores it; empty serves every version. */
function minimumIn(raw: string): string | null {
  const version = parseAppVersion(raw);
  return version ? formatAppVersion(version) : null;
}

async function onSubmit() {
  attempted.value = true;
  if (PLATFORMS.some((p) => problems.value[p]) || saving.value) return;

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
  <section class="flex flex-col gap-3">
    <div class="flex flex-col gap-1">
      <h2 class="m-0 text-base font-semibold">
        {{ t('admin.access.app_versions.title') }}
      </h2>
      <p class="m-0 text-sm text-on-ghost-muted">
        {{ t('admin.access.app_versions.description') }}
      </p>
    </div>
    <form class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <div class="grid gap-3 sm:grid-cols-2">
        <BaseFormGroup
          v-for="platform in PLATFORMS"
          :id="`app-version-${platform}`"
          :key="platform"
          :error="errorOf(platform)"
        >
          <BaseLabel :for="`app-version-${platform}`">{{
            t(`admin.charts.platforms_${platform}`)
          }}</BaseLabel>
          <BaseInput
            :id="`app-version-${platform}`"
            v-model="draft[platform]"
            class="font-mono"
            inputmode="decimal"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            :placeholder="t('admin.access.app_versions.placeholder')"
            :aria-invalid="errorOf(platform) ? true : undefined"
            :aria-describedby="
              errorOf(platform) ? `app-version-${platform}-error` : undefined
            "
          />
        </BaseFormGroup>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p v-if="newest" class="m-0 text-sm text-on-ghost-muted">
          {{ t('admin.access.app_versions.hint', { version: newest }) }}
        </p>
        <BaseButton type="submit" class="ml-auto" :loading="saving">
          {{ t('common.actions.save') }}
        </BaseButton>
      </div>
    </form>
  </section>
</template>
