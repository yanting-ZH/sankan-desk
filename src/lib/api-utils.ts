import { NextResponse } from "next/server";
import {readFileSync} from 'node:fs'
import {parseEnv} from 'node:util'

export interface ApiErrorBody {
  ok: false;
  msg: string;
  code: string;
}

export function jsonOk<T extends Record<string, unknown>>(
  data: T,
  status = 200,
): NextResponse {
  return NextResponse.json(
    { ok: true, ...data },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}

export function jsonError(
  msg: string,
  code: string,
  status = 400,
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { ok: false, msg, code },
    {
      status,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}

export function missingEnvResponse(names: string[]): NextResponse<ApiErrorBody> {
  return jsonError(
    `服务端缺少必要环境变量：${names.join("、")}。请检查 .env.local 或部署平台的 Secrets 配置。`,
    "ENV_MISSING",
    500,
  );
}

// Only server routes use this fallback. Never expose the contents of the local env file.
let original: Record<string, string | undefined> | undefined
export function envValue(name: string): string {
  if (process.env[name] !== undefined) return process.env[name]!.trim()
  if (!original && process.env.SANKAN_ENV_FILE) {
    try {
      original = parseEnv(readFileSync(process.env.SANKAN_ENV_FILE, 'utf8'))
    } catch { original = {} }
  }
  return original?.[name]?.trim() ?? ''
}

export function normalizeBaseUrl(
  value: string,
  fallback: string,
): { ok: true; base: string } | { ok: false } {
  const candidate = (value || fallback).trim().replace(/\/+$/, "");
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return { ok: false };
    }
    return { ok: true, base: candidate };
  } catch {
    return { ok: false };
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readJsonResponse(
  response: Response,
): Promise<unknown | null> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export function numberFrom(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function stringFrom(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function pickFirstString(
  record: Record<string, unknown>,
  keys: string[],
): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}
