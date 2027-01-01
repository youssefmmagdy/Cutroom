// Two fingers on a touchpad come as a wheel with Ctrl, although nobody holds that key, and in many small steps.
let held = false;
if (typeof window !== 'undefined') {
  for (const type of ['keydown', 'keyup']) window.addEventListener(type, (event) => { held = event.ctrlKey; }, true);
  window.addEventListener('blur', () => { held = false; });
}
export const isPinch = ({ ctrlKey, deltaY }) => ctrlKey && !held && Math.abs(deltaY) < 50;
