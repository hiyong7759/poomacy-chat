# Project Guidance

- Do not make external API usage or API key availability a hard requirement for core project features.
- Prefer Codex CLI/app-server capabilities, local tools, and graceful degradation before adding API-dependent paths.
- If an external API is optional, label it as optional and keep the default workflow usable without it.
