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
/* The answers are sized so the longest one fits, whatever the width: --answer is their share of it. */
.answers {
  container-type: inline-size;
  --answer: 27cqi;
}
/* “Niemand.” and “Personne.” are wider than the longest answer of the other languages. */
.answers:is(:lang(de), :lang(fr)) {
  --answer: 23cqi;
}
dt {
  font-size: clamp(1.25rem, 1.95cqi, 1.75rem);
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: -0.03em;
  text-wrap: balance;
}
dd {
  margin-left: -0.065em;
  font-size: var(--answer);
  font-weight: 550;
  line-height: 0.98;
  letter-spacing: -0.07em;
}
dl > div + div {
  margin-top: 2.5rem;
}
@media (min-width: 48rem) {
  .answers {
    --answer: 19.3cqi;
  }
  .answers:is(:lang(de), :lang(fr)) {
    --answer: 17cqi;
  }
  dl > div {
    display: grid;
    grid-template-columns: 1fr 23.5cqi;
    align-items: baseline;
  }
  dl > div + div {
    margin-top: 0;
  }
  dt {
    order: 1;
  }
  dd {
    line-height: 0.96;
  }
}
</style>
