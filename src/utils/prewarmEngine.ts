let prewarmed = false;

/**
 * Quietly pre-warms the WorkspaceShell JS bundle and the sql.js WASM binary
 * when the user hovers or focuses the Landing Page CTA, keeping initial Landing
 * Page FCP instant while eliminating wait time on click.
 */
export function prewarmWorkstationAssets(): void {
  if (prewarmed || typeof window === 'undefined') return;
  prewarmed = true;

  // Preload the lazy WorkspaceShell chunk
  void import('../components/layout/WorkspaceShell').catch(() => {
    // Non-fatal prefetch
  });

  // Hint the browser to prefetch the sql.js WASM asset without instantiating a Worker yet
  void import('sql.js/dist/sql-wasm-browser.wasm?url')
    .then(({ default: wasmUrl }) => {
      if (typeof document === 'undefined' || !wasmUrl) return;
      const existing = document.querySelector(
        `link[rel="prefetch"][href="${wasmUrl}"]`
      );
      if (existing) return;
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'fetch';
      link.crossOrigin = 'anonymous';
      link.href = wasmUrl;
      document.head.appendChild(link);
    })
    .catch(() => {
      // Non-fatal prefetch
    });
}
