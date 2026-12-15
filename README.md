# Fennark Media

A remote MCP server for managing image assets in the Fennark GitHub Storage repository and importing each uploaded image into Buffer.

## Runtime
- Next.js App Router on Vercel
- Official Model Context Protocol TypeScript SDK v2
- MCP Streamable HTTP endpoint at `/api/mcp`
- GitHub Contents API for permanent image storage and listing
- Buffer Upload API to import hosted images and return Buffer asset IDs

## Vercel environment variables

| Variable | Required | Purpose |
|---|---:|---|
| `GITHUB_TOKEN` | Yes | Fine-grained PAT with Contents: Read and write on only `rutujdhodapkar/Storage` |
| `GITHUB_OWNER` | No | Defaults to `rutujdhodapkar` |
| `GITHUB_REPO` | No | Defaults to `Storage` |
| `GITHUB_BRANCH` | No | Defaults to `main` |
| `BUFFER_API_KEY` | Yes | Buffer API key with the `assets:write` scope |
| `BUFFER_ORGANIZATION_ID` | No | Defaults to the Fennark Buffer organization ID |

Keep both API tokens in encrypted Vercel environment variables. Never commit them or send them in tool arguments. Redeploy after adding or changing environment variables.

## MCP connection

Endpoint: `https://media.fennark.xyz/api/mcp`

Transport: MCP Streamable HTTP (official SDK v2).

Authentication: None. This is a public MCP endpoint. GitHub and Buffer credentials remain server-side. Because the endpoint is public, anyone who discovers it can invoke uploads; add access control or rate limiting before production use.

## Tools

- `upload_image_to_github`: validates and stores JPEG, PNG, WEBP, or GIF (max 7 MB) in GitHub Storage, verifies the public RAW URL, then asks Buffer to import that URL. Returns both `rawUrl` and `bufferAssetId`, plus the Buffer asset status. Attach the ID to a Buffer post with `assets: [{ image: { id } }]`.
- `list_media`: list images in a brand/channel folder.
- `get_media_config`: return non-secret repository settings, upload limits, and whether Buffer is configured.

The upload tool accepts base64-encoded bytes, not a local file path. Buffer uploads require a token with `assets:write`. The asset belongs to the configured Buffer organization. If Buffer returns `processing`, wait until its status is `ready` before attaching it to a post.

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
