// gpu.ts: keeps the 3D on a page alive and sharp when something outside the page changes. Fits in: main.ts and
// widget/page.ts each call it once.

/**
 * If macOS resets the GPU, the 3D canvas loses its context and goes blank while its labels keep floating. The
 * events don't bubble, so they are caught on their way down. Saying we will handle a lost context lets the
 * browser restore it; then `redraw` builds the scene again.
 */
export function watchGpu(redraw: () => void): void {
  document.addEventListener("webglcontextlost", (event) => event.preventDefault(), true);
  document.addEventListener("webglcontextrestored", redraw, true);
  watchPixelDensity();
}

// Dragged to a display with another pixel density, a still figure would stay blurry until something
// moved, because the renderer reads the density only when it draws a frame. A resize makes it draw.
function watchPixelDensity(): void {
  if (typeof matchMedia !== "function") return;
  const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  query.addEventListener?.(
    "change",
    () => {
      window.dispatchEvent(new Event("resize"));
      watchPixelDensity(); // the new density needs a query of its own
    },
    { once: true },
  );
}
