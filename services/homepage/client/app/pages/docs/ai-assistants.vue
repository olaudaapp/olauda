<script setup lang="ts">
import { Check, Copy } from '@lucide/vue';
import { CONTACT_EMAIL, DISCORD_URL, MCP_URL } from '~/utils/site';

const { t } = useI18n();
const localePath = useLocalePath();
const { copy, copied } = useClipboard({ source: MCP_URL });

useSeoMetaWithI18n({
  title: () => t('pages.docs_ai_assistants.title'),
  description: () => t('pages.docs_ai_assistants.description'),
});

const SECTIONS = [
  'connect',
  'tools',
  'limits',
  'privacy',
  'disconnect',
  'troubleshooting',
  'help',
] as const;

const STEPS = ['add', 'sign_in', 'consent', 'ask'] as const;
const EXAMPLES = ['due', 'cancelled', 'notes', 'add_task'] as const;

// The API's tool names (services/app/server/src/agents/tools.rs), which assistants show.
const READING_TOOLS = [
  'list_groups',
  'list_members',
  'list_subjects',
  'list_my_courses',
  'list_tasks',
  'get_task',
  'list_notes',
  'get_note',
  'get_schedule',
  'get_day',
  'list_holidays',
  'list_announcements',
] as const;
const CHANGING_TOOLS = [
  'create_task',
  'update_task',
  'set_task_completed',
  'set_task_pinned',
  'set_task_archived',
  'create_note',
  'update_note',
  'mark_announcements_read',
  'set_my_courses',
] as const;

const LIMITS = ['deletes', 'reach', 'member', 'courses', 'emails', 'pace'] as const;
const PROBLEMS = ['read_only', 'too_many', 'expired', 'tools'] as const;

const toolGroups = [
  { key: 'read', tools: READING_TOOLS },
  { key: 'change', tools: CHANGING_TOOLS },
] as const;
</script>

<template>
  <PageIntro :title="t('docs.assistants.title')" :lede="t('docs.assistants.lede')" />

  <div class="page page-grid pt-12 pb-section md:pt-16">
    <nav
      :aria-label="t('docs.assistants.toc_label')"
      class="hidden self-start lg:sticky lg:top-(--spacing-header) lg:col-span-3 lg:block lg:pt-6"
    >
      <p class="text-label font-semibold text-on-ghost">{{ t('docs.assistants.toc_label') }}</p>
      <ul class="mt-3 flex flex-col gap-2 text-sm">
        <li v-for="section in SECTIONS" :key="section">
          <a
            :href="`#${section}`"
            class="text-on-ghost-muted transition-colors duration-(--duration-hover) hover:text-on-ghost"
          >
            {{ t(`docs.assistants.${section}.title`) }}
          </a>
        </li>
      </ul>
    </nav>

    <div class="col-span-12 lg:col-span-9">
      <DocsSection id="connect" :title="t('docs.assistants.connect.title')">
        <p class="m-0">{{ t('docs.assistants.connect.body') }}</p>

        <div
          class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ghost-border bg-surface-subtle p-4 sm:p-5"
        >
          <div class="min-w-0">
            <p class="text-label text-on-ghost-subtle">
              {{ t('docs.assistants.connect.server_url') }}
            </p>
            <p class="mt-1 font-mono text-sm break-all text-on-ghost">{{ MCP_URL }}</p>
          </div>
          <BaseButton variant="secondary" size="sm" :icon="copied ? Check : Copy" @click="copy()">
            {{ copied ? t('docs.assistants.connect.copied') : t('docs.assistants.connect.copy') }}
          </BaseButton>
        </div>

        <ol class="mt-8 flex flex-col gap-5">
          <li v-for="(step, index) in STEPS" :key="step" class="flex gap-4">
            <span
              class="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-ghost-border bg-surface-subtle text-label font-semibold text-on-ghost tabular"
              aria-hidden="true"
            >
              {{ index + 1 }}
            </span>
            <div class="min-w-0 pt-0.5">
              <p class="m-0">{{ t(`docs.assistants.connect.steps.${step}`) }}</p>
              <ul v-if="step === 'ask'" class="mt-3 flex flex-wrap gap-2">
                <li
                  v-for="example in EXAMPLES"
                  :key="example"
                  class="rounded-full border border-ghost-border bg-surface px-3 py-1 text-sm text-on-ghost"
                >
                  {{ t(`docs.assistants.connect.examples.${example}`) }}
                </li>
              </ul>
            </div>
          </li>
        </ol>

        <p class="mt-6 text-sm">{{ t('docs.assistants.connect.settings_hint') }}</p>
      </DocsSection>

      <DocsSection id="tools" :title="t('docs.assistants.tools.title')">
        <p class="m-0">{{ t('docs.assistants.tools.body') }}</p>

        <div v-for="group in toolGroups" :key="group.key" class="mt-8">
          <h3 class="font-sans text-sm font-semibold text-on-ghost">
            {{ t(`docs.assistants.tools.${group.key}`) }}
          </h3>
          <ul
            class="mt-3 divide-y divide-ghost-border rounded-2xl border border-ghost-border bg-surface-subtle"
          >
            <li
              v-for="tool in group.tools"
              :key="tool"
              class="grid gap-1 px-4 py-3 sm:grid-cols-5 sm:gap-4"
            >
              <code class="font-mono text-label break-all text-on-ghost sm:col-span-2">{{
                tool
              }}</code>
              <span class="text-sm sm:col-span-3">
                {{ t(`docs.assistants.tools.items.${tool}`) }}
              </span>
            </li>
          </ul>
        </div>
      </DocsSection>

      <DocsSection id="limits" :title="t('docs.assistants.limits.title')">
        <ul class="m-0 flex list-disc flex-col gap-2 pl-5">
          <li v-for="limit in LIMITS" :key="limit">
            {{ t(`docs.assistants.limits.items.${limit}`) }}
          </li>
        </ul>
      </DocsSection>

      <DocsSection id="privacy" :title="t('docs.assistants.privacy.title')">
        <p class="m-0">{{ t('docs.assistants.privacy.provider') }}</p>
        <i18n-t keypath="docs.assistants.privacy.records" tag="p" class="mt-4">
          <template #link>
            <NuxtLink :to="localePath('legal-privacy-policy')" class="link text-on-ghost">
              {{ t('docs.assistants.privacy.link') }}
            </NuxtLink>
          </template>
        </i18n-t>
      </DocsSection>

      <DocsSection id="disconnect" :title="t('docs.assistants.disconnect.title')">
        <p class="m-0">{{ t('docs.assistants.disconnect.body') }}</p>
        <p class="mt-4">{{ t('docs.assistants.disconnect.hint') }}</p>
      </DocsSection>

      <DocsSection id="troubleshooting" :title="t('docs.assistants.troubleshooting.title')">
        <dl class="m-0 flex flex-col gap-5">
          <div v-for="problem in PROBLEMS" :key="problem">
            <dt class="font-semibold text-on-ghost">
              {{ t(`docs.assistants.troubleshooting.items.${problem}.problem`) }}
            </dt>
            <dd class="mt-1">
              {{ t(`docs.assistants.troubleshooting.items.${problem}.solution`) }}
            </dd>
          </div>
        </dl>
      </DocsSection>

      <DocsSection id="help" :title="t('docs.assistants.help.title')">
        <i18n-t keypath="docs.assistants.help.body" tag="p" class="m-0">
          <template #email>
            <a :href="`mailto:${CONTACT_EMAIL}`" class="link text-on-ghost">{{ CONTACT_EMAIL }}</a>
          </template>
          <template #discord>
            <a
              :href="DISCORD_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="link text-on-ghost"
            >
              {{ t('docs.assistants.help.discord') }}
            </a>
          </template>
        </i18n-t>
      </DocsSection>
    </div>
  </div>
</template>
