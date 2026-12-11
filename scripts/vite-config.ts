import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import {
  loadEnv,
  type ConfigEnv,
  type PluginOption,
  type UserConfig,
} from "vite";

import { nitroPrerenderPreviewShim } from "./vite-prerender-shim";

type StartOptions = NonNullable<Parameters<typeof tanstackStart>[0]>;

function isPrerenderEnabled(options: StartOptions): boolean {
  const spa = options.spa;

  if (spa && (spa.enabled ?? true)) {
    return true;
  }

  const prerender = options.prerender;

  if (prerender?.enabled === false) {
    return false;
  }

  const pages = Array.isArray(options.pages) ? options.pages : [];

  return Boolean(
    prerender?.enabled ??
      pages.some((page) => Boolean(page?.prerender?.enabled)),
  );
}

export function createAppViteConfig(
  env: ConfigEnv,
  startOverrides: StartOptions = {},
): UserConfig {
  const startOptions = {
    importProtection: {
      behavior: "error" as const,
      client: {
        files: ["**/server/**"],
        specifiers: ["server-only"],
      },
    },
    server: {
      entry: "server",
    },
    ...startOverrides,
  } satisfies StartOptions;

  const plugins: PluginOption[] = [
    tailwindcss(),
    tanstackStart(startOptions),
  ];

  const prerenderEnabled = isPrerenderEnabled(startOptions);

  if (env.command === "build") {
    plugins.push(
      nitro({
        defaultPreset: "cloudflare-module",
      }),
    );

    if (prerenderEnabled) {
      plugins.push(...nitroPrerenderPreviewShim());
    }
  }

  plugins.push(react());

  const loadedEnv = loadEnv(env.mode, process.cwd(), "VITE_");

  const envDefine = Object.fromEntries(
    Object.entries(loadedEnv).map(([key, value]) => [
      `import.meta.env.${key}`,
      JSON.stringify(value),
    ]),
  );

  const isDevelopmentBuild =
    env.command === "build" && env.mode === "development";

  const isPrerenderPreview =
    (env as ConfigEnv & { isPreview?: boolean }).isPreview === true &&
    prerenderEnabled &&
    process.env["TSS_PRERENDERING"] === "true";

  return {
    define: envDefine,

    ...(isDevelopmentBuild
      ? {
          environments: {
            client: {
              define: {
                "process.env.NODE_ENV": JSON.stringify("development"),
              },
            },
          },
          esbuild: {
            keepNames: true,
          },
        }
      : {}),

    css: {
      transformer: "lightningcss",
    },

    resolve: {
      tsconfigPaths: true,
      alias: {
        "@": `${process.cwd()}/src`,
      },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },

    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
      ignoreOutdatedRequests: true,
    },

    server: {
      host: "::",
      port: 8080,
    },

    ...(isPrerenderPreview
      ? {
          preview: {
            host: "127.0.0.1",
            port: 0,
          },
        }
      : {}),

    plugins,
  };
}

