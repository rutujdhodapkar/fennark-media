# Fennark Media

A remote MCP server for managing image assets in the Fennark GitHub Storage repository.

## Runtime
- Next.js App Router on Vercel
- Official Model Context Protocol TypeScript SDK v2
- MCP Streamable HTTP endpoint at `/api/mcp`
- GitHub Contents API for image commits and listing

## Vercel environment variables

| Variable | Required | Purpose |
|---|---:|---|
| `GITHUB_TOKEN` | Yes | Fine-grained PAT with Contents: Read and write on only `rutujdhodapkar/Storage` |
| `GITHUB_OWNER` | No | Defaults to `rutujdhodapkar` |
| `GITHUB_REPO` | No | Defaults to `Storage` |
| `GITHUB_BRANCH` | No | Defaults to `main` |
| `MCP_BEARER_TOKEN` | Yes | Random bearer credential used by the MCP client |

Keep all credentials in encrypted Vercel environment variables. Never commit them or send them in tool arguments. Redeploy after changing environment variables.

## MCP connection

Endpoint: `https://fennark-media.vercel.app/api/mcp`

Transport: MCP Streamable HTTP (official SDK v2).

Authentication: HTTP Bearer token. The token is checked at the route boundary; the GitHub token remains server-side.

### Tools
- `upload_image_to_github`: upload JPEG, PNG, WEBP, or GIF (max 7 MB); returns a verified public RAW URL.
- `list_media`: list images in a brand/channel folder.
- `get_media_config`: return non-secret repository settings and upload limits.

The upload tool accepts base64-encoded bytes, not a local file path. Public RAW URL verification requires the Storage repository to be public.

## Repository layout
```
Storage/
  sourceyard/{linkedin,instagram,x,general}/
  works/{linkedin,instagram,x,general}/
  fennark/{linkedin,instagram,x,general}/
```

## Local development
```bash
npm install
cp .env.example .env.local
npm run dev
```
