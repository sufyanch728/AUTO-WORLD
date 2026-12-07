import type { Instrumentation } from "next";
import { log } from "@/lib/logger";

/**
 * Logs every unexpected server error (rendering, Route Handlers, Server Actions, Proxy)
 * as a structured entry (SRS 13.1, 13.2). The digest matches the one shown with the
 * public error page, so a visitor's report can be traced to its log line. Only the path
 * is logged: query strings and headers can carry personal data.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : undefined;
  const header = request.headers["x-request-id"];
  const requestId = typeof header === "string" && /^[\w-]{8,64}$/.test(header) ? header : undefined;
  log.error("request.unhandled_error", {
    requestId,
    digest,
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
    error,
  });
};
