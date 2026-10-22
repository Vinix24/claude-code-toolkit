// URLs on screen are shown broken up, such as github(.)com/owner/repo, the way links
// are written in LinkedIn posts. The storyboard holds the plain URL.

/**
 * Removes the scheme and a trailing slash: "https://example.com/" becomes "example.com".
 * @param {string} url
 */
export const bareUrl = (url) => url.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");

/**
 * "github.com/Vinix24/repo" becomes "github(.)com/Vinix24/repo". Only the host is changed.
 * @param {string} url
 */
export const breakUrl = (url) => {
  const bare = bareUrl(url);
  const slash = bare.indexOf("/");
  const host = slash === -1 ? bare : bare.slice(0, slash);
  const rest = slash === -1 ? "" : bare.slice(slash);
  return host.split(".").join("(.)") + rest;
};

/**
 * Whether a string looks like a host with an optional path, with or without a scheme.
 * @param {string} url
 */
export const looksLikeUrl = (url) => /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i.test(bareUrl(url));
