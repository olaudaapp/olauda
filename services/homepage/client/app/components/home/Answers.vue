<script setup lang="ts">
const { t } = useI18n();
const questions = ['school', 'cost', 'email'] as const;
</script>

<template>
  <section class="answers page pb-section">
    <h2 class="sr-only">{{ t('home.answers.title') }}</h2>
    <dl>
      <div v-for="id in questions" :key="id">
        <dt>{{ t(`home.answers.${id}.question`) }}</dt>
        <dd>{{ t(`home.answers.${id}.answer`) }}</dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
.answers {
  container-type: inline-size;
  --answer: min(24cqi, 7.5rem);
}
/* Leave room for “Niemand.” and “Personne.” without shrinking the shorter translations. */
.answers:is(:lang(de), :lang(fr)) {
  --answer: min(20.5cqi, 6.5rem);
}
dl > div {
  display: grid;
  align-items: center;
  row-gap: 0.75rem;
  padding-block: clamp(2rem, 3.375cqi, 3rem);
}
dl > div + div {
  border-top: 1px solid var(--color-ghost-border);
}
dt {
  font-size: clamp(1.375rem, 6.25cqi, 1.875rem);
  font-weight: 475;
  line-height: 1.2;
  letter-spacing: -0.035em;
  text-wrap: balance;
  color: color-mix(in srgb, var(--color-on-ghost) 45%, var(--color-on-ghost-muted));
}
dd {
  margin-left: -0.065em;
  font-size: var(--answer);
  font-weight: 560;
  line-height: 1.03;
  letter-spacing: -0.062em;
}
@media (min-width: 48rem) {
  .answers {
    --answer: 12.8cqi;
  }
  .answers:is(:lang(de), :lang(fr)) {
    --answer: 10.7cqi;
  }
  dl > div {
    grid-template-columns: minmax(0, 1fr) 46.5cqi;
    column-gap: 6cqi;
  }
  dt {
    font-size: clamp(1.5rem, 3.7cqi, 3.25rem);
    line-height: 1.14;
    letter-spacing: -0.042em;
  }
}
</style>
