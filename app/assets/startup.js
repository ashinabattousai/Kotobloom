'use strict';

// Keep the first WebView frame in the same color scheme as the Android window.
const startupDark = window.Android?.startupDark?.() ?? matchMedia('(prefers-color-scheme: dark)').matches;
document.documentElement.dataset.startupTheme=startupDark?'dark':'light';
