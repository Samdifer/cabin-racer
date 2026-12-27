declare const HOSTED: boolean;

const tag = typeof HOSTED !== "undefined" && HOSTED ? document.querySelector<HTMLMetaElement>("meta[name=arcade-tag]")?.content ?? "" : "";
export const browserTag = /^[0-9a-f]{32}$/.test(tag) ? tag : "";
export const saveKey = (key: string, profile = browserTag) => profile ? `${key}:${profile}` : key;
