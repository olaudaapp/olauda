<script setup lang="ts">
import { Check, Copy } from '@lucide/vue';
import { CONTACT_EMAIL, MCP_URL } from '~/utils/site';

const { t } = useI18n();
const localePath = useLocalePath();
const { copy, copied } = useClipboard({ source: MCP_URL });

useSeoMetaWithI18n({
  title: () => t('pages.docs_ai_assistants.title'),
  description: () => t('pages.docs_ai_assistants.description'),
});

const SECTIONS = [
  'connect',
  'ask',
  'tools',
  'limits',
  'privacy',
  'disconnect',
  'troubleshooting',
  'help',
] as const;
const currentSection = useCurrentSection(SECTIONS);

const STEPS = ['add', 'sign_in', 'consent'] as const;

// Reading and changing stand side by side throughout, as on the page where
// the user connects an assistant and allows it one or both.
const EXAMPLES = {
  read: ['due', 'cancelled', 'notes', 'search'],
  change: ['add_task', 'check_off', 'change_lesson'],
} as const;

// The API's tool names (services/app/server/src/agents/tools.rs), which assistants show.
const TOPICS = [
  { key: 'all_groups', read: ['get_agenda', 'search'], change: [] },
  {
    key: 'tasks',
    read: ['list_tasks', 'get_task'],
    change: [
      'create_task',
      'update_task',
      'set_task_completed',
      'set_task_pinned',
      'set_task_archived',
    ],
  },
  { key: 'notes', read: ['list_notes', 'get_note'], change: ['create_note', 'update_note'] },
  {
    key: 'schedule',
    read: ['get_day', 'get_schedule', 'list_holidays'],
    change: ['change_lesson'],
  },
  {
    key: 'groups',
    read: ['list_groups', 'list_members', 'list_subjects', 'list_my_courses', 'list_announcements'],
    change: ['set_my_courses', 'mark_announcements_read'],
  },
] as const;
const ACCESS = ['read', 'change'] as const;

const LIMITS = ['deletes', 'reach', 'member', 'courses', 'emails', 'pace'] as const;
const PROBLEMS = ['read_only', 'too_many', 'expired', 'tools'] as const;
</script>

<template>
  <section class="pt-12 md:pt-20">
    <div class="page">
      <h1 class="text-display">{{ t('docs.assistants.title') }}</h1>
      <p class="mt-5 max-w-2xl text-lede text-on-ghost-muted">{{ t('docs.assistants.lede') }}</p>

      <p id="server-url" class="mt-10 text-sm text-on-ghost-muted">
        {{ t('docs.assistants.connect.server_url') }}
      </p>
      <div class="mt-2 flex flex-wrap items-center gap-x-5 gap-y-3">
        <code
          aria-labelledby="server-url"
          class="font-sans text-xl font-medium tracking-tight break-all md:text-2xl"
          >{{ MCP_URL }}</code
        >
        <BaseButton size="sm" :icon="copied ? Check : Copy" @click="copy()">
          <span aria-live="polite">{{
            copied ? t('docs.assistants.connect.copied') : t('docs.assistants.connect.copy')
          }}</span>
        </BaseButton>
      </div>
    </div>
  </section>

  <div class="page page-grid pb-20 md:pb-28">
    <nav
      :aria-label="t('docs.assistants.toc_label')"
      class="col-span-4 hidden self-start pt-24 lg:sticky lg:top-0 lg:block"
    >
      <ul class="flex flex-col gap-3">
        <li v-for="section in SECTIONS" :key="section">
          <a
            :href="`#${section}`"
            :aria-current="currentSection === section ? 'location' : undefined"
            class="text-on-ghost-muted transition-colors duration-(--duration-hover) hover:text-on-ghost aria-[current=location]:font-medium aria-[current=location]:text-on-ghost"
          >
            {{ t(`docs.assistants.${section}.title`) }}
          </a>
        </li>
      </ul>
    </nav>

    <div class="col-span-12 lg:col-span-8">
      <DocsSection id="connect" :title="t('docs.assistants.connect.title')">
        <p class="max-w-prose">{{ t('docs.assistants.connect.body') }}</p>
        <ol class="mt-8 flex flex-col gap-5">
          <li
            v-for="(step, index) in STEPS"
            :key="step"
            class="flex gap-4 text-on-ghost lg:text-lg"
          >
            <span class="w-5 shrink-0 text-on-ghost-subtle tabular" aria-hidden="true">
              {{ index + 1 }}
            </span>
            <p class="max-w-prose">{{ t(`docs.assistants.connect.steps.${step}`) }}</p>
          </li>
        </ol>
        <p class="mt-8 max-w-prose text-sm">{{ t('docs.assistants.connect.settings_hint') }}</p>
      </DocsSection>

      <DocsSection id="ask" :title="t('docs.assistants.ask.title')">
        <div class="grid gap-x-10 gap-y-12 md:grid-cols-2">
          <div v-for="access in ACCESS" :key="access">
            <h3 class="text-sm font-medium tracking-normal">
              {{ t(`docs.assistants.tools.${access}`) }}
            </h3>
            <ul class="mt-5 flex flex-col gap-6">
              <li
                v-for="example in EXAMPLES[access]"
                :key="example"
                class="text-xl leading-snug tracking-tight text-pretty text-on-ghost lg:text-2xl lg:leading-snug"
              >
                {{ t(`docs.assistants.ask.examples.${example}`) }}
              </li>
            </ul>
          </div>
        </div>
      </DocsSection>

      <DocsSection id="tools" :title="t('docs.assistants.tools.title')">
        <p class="max-w-prose">{{ t('docs.assistants.tools.body') }}</p>

        <div
          class="sticky top-0 z-1 mt-8 hidden grid-cols-2 gap-x-10 bg-canvas py-4 text-sm font-medium md:grid"
          aria-hidden="true"
        >
          <span v-for="access in ACCESS" :key="access">
            {{ t(`docs.assistants.tools.${access}`) }}
          </span>
        </div>

        <section v-for="topic in TOPICS" :key="topic.key" class="pt-6 pb-8 last:pb-0">
          <h3 class="text-lg text-on-ghost">
            {{ t(`docs.assistants.tools.topics.${topic.key}`) }}
          </h3>
          <div class="mt-5 grid gap-x-10 gap-y-8 md:grid-cols-2">
            <template v-for="access in ACCESS" :key="access">
              <div v-if="topic[access].length">
                <h4 class="mb-3 text-sm tracking-normal md:sr-only">
                  {{ t(`docs.assistants.tools.${access}`) }}
                </h4>
                <ul class="flex flex-col gap-5">
                  <li v-for="tool in topic[access]" :key="tool">
                    <p class="leading-normal text-on-ghost">
                      {{ t(`docs.assistants.tools.items.${tool}`) }}
                    </p>
                    <code class="mt-1 block font-mono text-label text-on-ghost-subtle">{{
                      tool
                    }}</code>
                  </li>
                </ul>
              </div>
            </template>
          </div>
        </section>
      </DocsSection>

      <DocsSection id="limits" :title="t('docs.assistants.limits.title')">
        <ul class="flex list-disc flex-col gap-3 pl-5 marker:text-on-ghost-subtle">
          <li v-for="limit in LIMITS" :key="limit">
            <p class="max-w-prose">{{ t(`docs.assistants.limits.items.${limit}`) }}</p>
          </li>
        </ul>
      </DocsSection>

      <DocsSection id="privacy" :title="t('docs.assistants.privacy.title')">
        <p class="max-w-prose">{{ t('docs.assistants.privacy.provider') }}</p>
        <i18n-t keypath="docs.assistants.privacy.records" tag="p" class="mt-4 max-w-prose">
          <template #link>
            <NuxtLink :to="localePath('legal-privacy-policy')" class="link text-on-ghost">
              {{ t('docs.assistants.privacy.link') }}
            </NuxtLink>
          </template>
        </i18n-t>
      </DocsSection>

      <DocsSection id="disconnect" :title="t('docs.assistants.disconnect.title')">
        <p class="max-w-prose">{{ t('docs.assistants.disconnect.body') }}</p>
        <p class="mt-4 max-w-prose">{{ t('docs.assistants.disconnect.hint') }}</p>
      </DocsSection>

      <DocsSection id="troubleshooting" :title="t('docs.assistants.troubleshooting.title')">
        <dl class="flex flex-col gap-8">
          <div v-for="problem in PROBLEMS" :key="problem" class="max-w-prose">
            <dt class="text-on-ghost lg:text-lg">
              {{ t(`docs.assistants.troubleshooting.items.${problem}.problem`) }}
            </dt>
            <dd class="mt-1">
              {{ t(`docs.assistants.troubleshooting.items.${problem}.solution`) }}
            </dd>
          </div>
        </dl>
      </DocsSection>

      <DocsSection id="help" :title="t('docs.assistants.help.title')">
        <i18n-t keypath="docs.assistants.help.body" tag="p" class="max-w-prose">
          <template #email>
            <a :href="`mailto:${CONTACT_EMAIL}`" class="link text-on-ghost">{{ CONTACT_EMAIL }}</a>
          </template>
        </i18n-t>
      </DocsSection>
    </div>
  </div>
</template>
