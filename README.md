# Fennark Media

A private upload dashboard and MCP endpoint for publishing verified image assets to GitHub RAW URLs.

## Stack
- Next.js App Router on Vercel
- GitHub Contents API for binary commits
- Stateless MCP-compatible HTTP endpoint at `/api/mcp`
- Browser dashboard with session-only access key

## Environment variables

Configure these in Vercel → Project → Settings → Environment Variables:

| Variable | Required | Description |
|---|---:|---|
| `GITHUB_TOKEN` | Yes | Fine-grained PAT with Contents: Read and write access to the target repository |
| `GITHUB_OWNER` | Yes | GitHub owner (default: `rutujdhodapkar`) |
| `GITHUB_REPO` | Yes | Media repository (default: `Storage`) |
| `GITHUB_BRANCH` | Yes | Target branch (default: `main`) |
| `MEDIA_MCP_SECRET` | Yes | Long random secret used by dashboard and MCP clients |

**Never commit secrets or paste them into source files.** Set them as encrypted Vercel environment variables. After changing variables, redeploy.

## Target repository layout
```
Storage/
  sourceyard/{linkedin,instagram,x,general}/
  works/{linkedin,instagram,x,general}/
  fennark/{linkedin,instagram,x,general}/
```

## Upload rules
- JPEG, PNG, WEBP, GIF; max 7 MB
- Validates file signatures, not only filename extensions
- Unique timestamped names prevent accidental overwrites
- Uploads actual binary bytes through GitHub's Contents API
- Verifies the resulting RAW URL returns HTTP 200 and an image content-type
- Target repository must be public for unauthenticated RAW URLs

## MCP
Endpoint: `https://YOUR-VERCEL-DOMAIN/api/mcp`

Authentication: `Authorization: Bearer YOUR_MEDIA_MCP_SECRET`

Tools:
- `upload_image_to_github`: accepts filename, mimeType, base64, brand, platform; returns a verified RAW URL
- `get_media_config`: returns non-secret storage settings

The MCP upload tool expects base64 image bytes, not a local file path or data URL.

## Local development
```bash
npm install
cp .env.example .env.local
npm run dev
```
