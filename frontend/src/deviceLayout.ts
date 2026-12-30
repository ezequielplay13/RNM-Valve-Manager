// Device-level layout is independent of window width or rotation.
// A Windows computer retains the desktop UI, even with a touchscreen.
const ua=navigator.userAgent;
const isMobileOS=/Android|iPhone|iPad|iPod|Windows Phone/i.test(ua)
  || (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
export const mobileLayout=isMobileOS||
  (!/Windows NT|Macintosh/i.test(ua)&&window.matchMedia("(hover: none) and (pointer: coarse)").matches);
document.documentElement.dataset.deviceLayout=mobileLayout?"mobile":"desktop";
