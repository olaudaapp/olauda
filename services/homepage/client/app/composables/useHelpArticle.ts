/** The help article on screen; none on any other page. */
export const useHelpArticle = () => {
  const route = useRoute();
  const routeBaseName = useRouteBaseName();

  return computed(() => helpArticleOfRoute(routeBaseName(route)?.toString()));
};
