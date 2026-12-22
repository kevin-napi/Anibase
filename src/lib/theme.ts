/** Where a browser remembers its choice. Without one it follows the device. */
export const THEME_KEY = "theme";

/** Runs before the page first paints, so the wrong theme never flashes. */
export const THEME_SCRIPT = `try{const t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`;
