const RGB_CHANNELS_PATTERN = /\d+(\.\d+)?/g;

// Turns any CSS colour (hex, rgb(), named) into an uppercase #RRGGBB string by letting the browser
// resolve it. Alpha is ignored. Returns the input unchanged when the browser can't resolve it.
export const cssColorToHex = (value: string) => {
  if (!value) return "";

  const probe = document.createElement("span");
  probe.style.color = value;
  document.body.appendChild(probe);
  const resolved = getComputedStyle(probe).color;
  probe.remove();

  const channels = resolved.match(RGB_CHANNELS_PATTERN);
  if (!channels || channels.length < 3) return value;

  const hex = channels
    .slice(0, 3)
    .map((channel) => Math.round(Number(channel)).toString(16).padStart(2, "0"))
    .join("");

  return `#${hex.toUpperCase()}`;
};
