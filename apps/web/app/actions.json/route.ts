import { actionJson, actionOptions } from "@/lib/server/actions";

/** Lets wallets and Blink clients find the cover action from the site's own URL. */
export const GET = () =>
  actionJson({
    rules: [
      { pathPattern: "/cover", apiPath: "/api/actions/cover" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  });
export const OPTIONS = actionOptions;
