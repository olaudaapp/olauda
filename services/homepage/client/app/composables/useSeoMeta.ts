export const useSeoMetaWithI18n = (options: {
  title: () => string;
  description: () => string;
  ogType?: 'website' | 'article';
  /** Read anew whenever its texts change, like the title. */
  structuredData?: () => Record<string, unknown>;
}) => {
  // Canonical, og:url and hreflang links come from useLocaleHead in the layout, so every locale keeps its own canonical URL.
  useSeoMeta({
    title: options.title,
    description: options.description,
    ogTitle: options.title,
    ogDescription: options.description,
    ogType: options.ogType ?? 'website',
    twitterCard: 'summary_large_image',
    twitterTitle: options.title,
    twitterDescription: options.description,
  });

  const { structuredData } = options;
  if (structuredData) {
    useHead({
      script: [{ type: 'application/ld+json', innerHTML: () => JSON.stringify(structuredData()) }],
    });
  }
};
