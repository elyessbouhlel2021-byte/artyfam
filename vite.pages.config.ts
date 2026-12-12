import { defineConfig } from "vite";
import { createAppViteConfig } from "./scripts/vite-config";

const BASE_PATH = "/artyfam";

function routePathOf(path: string): string {
  const [pathname = ""] = path.split(/[?#]/);
  const clean = pathname.replace(/\/+$/, "");

  const withoutBase =
    clean === BASE_PATH
      ? ""
      : clean.startsWith(`${BASE_PATH}/`)
        ? clean.slice(BASE_PATH.length)
        : clean;

  return withoutBase || "/";
}

export default defineConfig((env) => ({
  ...createAppViteConfig(env, {
    router: {
      entry: "router.pages",
      generatedRouteTree: "routeTree.pages.gen.ts",
      routeFileIgnorePattern: "^admin(?:\\.|$)",
      basepath: BASE_PATH,
    },

    prerender: {
      enabled: true,
      crawlLinks: true,
      autoSubfolderIndex: true,
      failOnError: true,
      retryCount: 2,

      filter: (page: { path: string }) => {
        const [, search] = page.path.split(/[?#]/);

        if (search && !search.includes("__shell=1")) {
          return false;
        }

        return !routePathOf(page.path).startsWith("/admin");
      },
    },

    pages: [
      { path: "/" },
      { path: "/shop" },
      { path: "/search" },
      { path: "/cart" },
      { path: "/checkout" },
      { path: "/contact" },
      { path: "/faq" },
      { path: "/shipping" },
      { path: "/returns" },
      { path: "/privacy" },
      { path: "/terms" },
    ],

    spa: {
      enabled: true,
      maskPath: "/?__shell=1",
      prerender: {
        outputPath: "/pages-shell",
      },
    },
  }),

  base: `${BASE_PATH}/`,
}));
