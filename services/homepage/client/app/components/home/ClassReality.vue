<script setup lang="ts">
import { ArrowRight, Laptop, Link2, ListTodo, Search, Smartphone } from '@lucide/vue';

const { t } = useI18n();

const pseudonyms = ['quiet-falcon', 'amber-otter', 'cedar-lynx', 'moss-heron', 'slate-robin'];
const roles = computed(() => [
  t('home.reality.sync.role_owner'),
  t('home.reality.sync.role_admin'),
  t('home.reality.sync.role_mod'),
  t('home.reality.sync.role_member'),
]);
const sessions = computed(() => [
  {
    icon: Smartphone,
    device: 'iPhone',
    status: t('home.reality.security.session_current'),
    current: true,
  },
  {
    icon: Laptop,
    device: 'Windows · Chrome',
    status: t('home.reality.security.session_other'),
    current: false,
  },
]);
</script>

<template>
  <section class="border-t border-ghost-border py-(--spacing-section)">
    <div class="page">
      <div class="max-w-3xl">
        <p class="text-xs font-semibold tracking-[0.08em] text-accent uppercase">
          {{ t('home.reality.eyebrow') }}
        </p>
        <h2 class="mt-4 text-title text-on-ghost">
          {{ t('home.reality.title') }}
        </h2>
        <p class="mt-4 text-lede text-on-ghost-muted">
          {{ t('home.reality.lede') }}
        </p>
      </div>

      <!-- Asymmetric 7+5 / 5+7 editorial grid -->
      <div class="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <!-- 1. One update, whole class synced + Granular roles (7 cols) -->
        <article
          class="flex flex-col justify-between rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-8 lg:col-span-7"
        >
          <div>
            <h3 class="font-display text-xl font-bold text-on-ghost">
              {{ t('home.reality.sync.title') }}
            </h3>
            <p class="mt-2.5 max-w-xl text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.reality.sync.body') }}
            </p>
          </div>

          <div class="mt-6 flex flex-col gap-3">
            <div class="grid gap-2.5 sm:grid-cols-3">
              <div
                v-for="name in ['quiet-falcon', 'amber-otter', 'cedar-lynx']"
                :key="name"
                class="rounded-2xl border border-ghost-border bg-surface p-3.5"
              >
                <p class="text-[0.6875rem] text-on-ghost-subtle">{{ name }}</p>
                <p class="mt-1 text-xs font-semibold text-on-ghost">
                  {{ t('home.reality.sync.lesson') }}
                </p>
                <div class="mt-1.5 flex items-center gap-1.5 text-xs tabular">
                  <span class="text-danger line-through">A104</span>
                  <ArrowRight :size="11" class="text-on-ghost-subtle" aria-hidden="true" />
                  <span class="font-bold text-accent">B204</span>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-1">
              <span class="text-xs font-medium text-on-ghost-subtle">
                {{ t('home.reality.sync.roles_label') }}
              </span>
              <span
                v-for="role in roles"
                :key="role"
                class="rounded-full border border-ghost-border bg-surface px-2.5 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
              >
                {{ role }}
              </span>
            </div>
          </div>
        </article>

        <!-- 2. Pseudonyms & Single-use invites (5 cols) -->
        <article
          class="flex flex-col justify-between rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-8 lg:col-span-5"
        >
          <div>
            <h3 class="font-display text-xl font-bold text-on-ghost">
              {{ t('home.reality.privacy.title') }}
            </h3>
            <p class="mt-2.5 text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.reality.privacy.body') }}
            </p>
          </div>

          <div class="mt-6 flex flex-col gap-3">
            <div class="flex flex-wrap gap-2">
              <span
                v-for="alias in pseudonyms"
                :key="alias"
                class="inline-flex items-center gap-1.5 rounded-full border border-ghost-border bg-surface px-3 py-1 text-xs font-medium text-on-ghost"
              >
                <span class="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                {{ alias }}
              </span>
            </div>

            <div
              class="flex items-center justify-between gap-3 rounded-2xl border border-ghost-border bg-surface px-3.5 py-2.5 text-xs"
            >
              <span class="inline-flex items-center gap-2 font-medium text-on-ghost truncate">
                <Link2 :size="14" class="shrink-0 text-accent" aria-hidden="true" />
                <span class="truncate">app.olauda.com/invite/7k9m…</span>
              </span>
              <span class="shrink-0 text-[0.6875rem] text-on-ghost-subtle">
                {{ t('home.reality.privacy.invite_meta') }}
              </span>
            </div>
          </div>
        </article>

        <!-- 3. Instant Cmd+K Search & Announcements (5 cols) -->
        <article
          class="flex flex-col justify-between rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-8 lg:col-span-5"
        >
          <div>
            <h3 class="font-display text-xl font-bold text-on-ghost">
              {{ t('home.reality.search.title') }}
            </h3>
            <p class="mt-2.5 text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.reality.search.body') }}
            </p>
          </div>

          <div class="mt-6 rounded-2xl border border-ghost-border bg-surface p-3.5">
            <div
              class="flex items-center justify-between gap-2 border-b border-ghost-border pb-2.5"
            >
              <span class="inline-flex items-center gap-2 text-xs font-medium text-on-ghost">
                <Search :size="14" class="text-on-ghost-subtle" aria-hidden="true" />
                {{ t('home.reality.search.result.query') }}
              </span>
              <kbd
                class="rounded-md border border-ghost-border bg-surface-subtle px-1.5 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
              >
                ⌘K
              </kbd>
            </div>

            <div class="mt-3 rounded-xl bg-surface-subtle p-3">
              <div class="flex items-center gap-2 text-[0.6875rem] font-semibold text-accent">
                <ListTodo :size="12" aria-hidden="true" />
                <span>{{ t('home.reality.search.result.category') }}</span>
              </div>
              <p class="mt-1 text-xs font-bold text-on-ghost">
                {{ t('home.reality.search.result.title') }}
              </p>
              <p class="mt-0.5 text-xs text-on-ghost-muted">
                {{ t('home.reality.search.result.meta') }}
              </p>
            </div>
          </div>
        </article>

        <!-- 4. Passkeys, 2FA & session control (7 cols) -->
        <article
          class="flex flex-col justify-between rounded-3xl border border-ghost-border bg-surface-subtle p-6 sm:p-8 lg:col-span-7"
        >
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="font-display text-xl font-bold text-on-ghost">
                {{ t('home.reality.security.title') }}
              </h3>
              <div class="flex flex-wrap gap-1.5">
                <span
                  v-for="tag in ['Passkeys', '2FA', 'Google']"
                  :key="tag"
                  class="rounded-full border border-ghost-border bg-surface px-2.5 py-0.5 text-[0.6875rem] font-medium text-on-ghost-muted"
                >
                  {{ tag }}
                </span>
              </div>
            </div>
            <p class="mt-2.5 max-w-xl text-sm leading-relaxed text-on-ghost-muted">
              {{ t('home.reality.security.body') }}
            </p>
          </div>

          <div class="mt-6 rounded-2xl border border-ghost-border bg-surface p-3.5">
            <p class="text-[0.6875rem] font-semibold text-on-ghost-subtle">
              {{ t('home.reality.security.sessions_label') }}
            </p>
            <ul class="mt-2.5 flex flex-col gap-2">
              <li
                v-for="session in sessions"
                :key="session.device"
                class="flex items-center gap-3 rounded-xl bg-surface-subtle px-3 py-2.5 text-xs"
              >
                <component
                  :is="session.icon"
                  :size="14"
                  class="shrink-0 text-accent"
                  aria-hidden="true"
                />
                <span class="font-medium text-on-ghost">{{ session.device }}</span>
                <span class="truncate text-on-ghost-subtle">{{ session.status }}</span>
                <span v-if="!session.current" class="ml-auto shrink-0 font-medium text-danger">
                  {{ t('home.reality.security.sign_out') }}
                </span>
              </li>
            </ul>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
