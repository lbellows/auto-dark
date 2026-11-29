// Shared by `web-ext build`, `lint` and `sign`: keep repo-only files out of the package.
export default {
  ignoreFiles: [".github", "amo-metadata.json", "web-ext-config.mjs", "README.md", "LICENSE", ".gitignore"],
};
