import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET() {
  return NextResponse.json({
    service: "Fennark Media",
    status: "online",
    githubConfigured: Boolean(process.env.GITHUB_TOKEN),
    accessKeyConfigured: Boolean(process.env.MEDIA_MCP_SECRET),
    target: `${process.env.GITHUB_OWNER || "rutujdhodapkar"}/${process.env.GITHUB_REPO || "Storage"}`,
    branch: process.env.GITHUB_BRANCH || "main",
    maxUploadBytes: 7 * 1024 * 1024
  });
}