import { useMemo } from "react";
import { emblem } from "./emblem.js";

// Siu's face: a small machine whose gears turn faster while it thinks
export function Avatar({ thinking = false, size = 44 }) {
  const svg = useMemo(() => emblem({ teeth: 12, rings: 3, hue: "copper", stand: false }), []);
  return <span className={`avatar${thinking ? " thinking" : ""}`} style={{ width: size, height: size }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
