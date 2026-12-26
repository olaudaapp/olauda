// index.html paints this screen before the bundle loads, and it stays until
// the first page can take its place.
const startupScreen = document.getElementById('initial-loading-screen');

export function showStartupProgress(progress: number): void {
  startupScreen?.style.setProperty(
    '--initial-loading-progress',
    String(progress),
  );
}

export function removeStartupScreen(): void {
  startupScreen?.remove();
}
