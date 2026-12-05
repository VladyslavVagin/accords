const python =
  process.platform === "win32"
    ? "scripts/.venv/Scripts/python"
    : "scripts/.venv/bin/python";

export default {
  "*.{js,mjs,ts,tsx}": ["eslint --fix", "prettier --write"],
  "*.{json,jsonc,css,yml,yaml}": "prettier --write",
  "*.md": ["markdownlint-cli2", "prettier --write"],
  "*.py": [`${python} -m ruff check --fix`, `${python} -m ruff format`],
};
