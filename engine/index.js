// Siu, ready to use: the engine plus the packed knowledge. Works in Node and in the browser.
import { chunks, profile, projects } from "./data.js";
import { createTwin } from "./twin.js";

export { createTwin, profile, projects, chunks };
export const makeSiu = (qa = []) => createTwin({ profile, projects, chunks, qa });
export { renderMarkdown } from "./render.js";
