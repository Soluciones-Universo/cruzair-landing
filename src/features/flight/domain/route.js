// Use page coordinates to follow the tangent as the page moves.
export function routeAt(scroll, width, height) {
  const t = scroll / height;
  const phase = t * 2.65;
  const x = width * (0.5 - 0.333 * Math.sin(phase));
  const y = scroll + height * (0.25 + 0.44 * Math.sin(t * 0.97) ** 2);
  const dx = ((-0.333 * 2.65 * width) / height) * Math.cos(phase);
  const dy = 1 + 0.44 * 0.97 * Math.sin(t * 1.94);
  return { x, y, heading: Math.atan2(dy, -dx) };
}
