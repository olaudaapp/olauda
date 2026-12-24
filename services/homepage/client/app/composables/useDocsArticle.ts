/** The help article on screen; none on any other page. */
export const useDocsArticle = () => {
  const route = useRoute();
  const routeBaseName = useRouteBaseName();

  return computed(() => docsArticleOfRoute(routeBaseName(route)?.toString()));
};
