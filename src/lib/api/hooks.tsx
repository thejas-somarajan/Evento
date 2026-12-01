"use client";
import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useContext, useEffect, useRef, useState } from "react";
import {
  ApiError,
  assertPage,
  createSubmission,
  getData,
  queryString,
  request,
} from "./client";
import type { Page, Session } from "./types";
import { AccessContext } from "@/components/AccessContext";
import {
  accessNow,
  canRequest,
  setAccessUser,
  type AccessUser,
} from "@/lib/permissions";
import { FeedbackProvider } from "@/components/Feedback";
export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: (count, error) =>
              count < 1 &&
              error instanceof ApiError &&
              (error.status === 0 || error.status >= 500),
          },
          mutations: { retry: false },
        },
      }),
  );
  useEffect(() => {
    try {
      localStorage.removeItem("evento-demo-v2");
    } catch {
      /* No persisted server state. */
    }
    const expire = () => {
      setAccessUser(undefined);
      client.setQueryData(["session"], null);
      void clearPrivateCache(client);
    };
    window.addEventListener("evento:session-expired", expire);
    return () => window.removeEventListener("evento:session-expired", expire);
  }, [client]);
  return (
    <QueryClientProvider client={client}>
      <FeedbackProvider>
        <AccessSession>{children}</AccessSession>
      </FeedbackProvider>
    </QueryClientProvider>
  );
}
function accessIdentity(session: Session | null | undefined) {
  return JSON.stringify([
    session?.user.id,
    session?.user.status,
    session?.user.role,
    session?.user.mustChangePassword,
    session?.features?.employeeAccessV2,
    session?.features?.employeeAccessV3,
    session?.features?.invoicingV1,
    session?.accessControl?.revision,
    session?.accessControl?.effective,
    session?.accessControl?.nextChangeAt,
  ]);
}
function asAccessUser(
  session: Session | null | undefined,
): AccessUser | undefined {
  return session
    ? {
        ...session.user,
        accessControl: session.accessControl,
        employeeAccessV2: session.features?.employeeAccessV2 === true,
        employeeAccessV3: session.features?.employeeAccessV3 === true,
        invoicingV1: session.features?.invoicingV1 === true,
      }
    : undefined;
}
function AccessSession({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const personal = !path.startsWith("/g/");
  const session = useSession(personal);
  const client = useQueryClient();
  const [, tick] = useState(0);
  const access = personal ? session.data?.accessControl : undefined;
  const lastDeniedRefresh = useRef(-Infinity);
  useEffect(() => {
    const refresh = () => {
      if (personal && document.visibilityState !== "hidden")
        void client.invalidateQueries({ queryKey: ["session"] });
    };
    const denied = () => {
      if (!personal || Date.now() - lastDeniedRefresh.current < 1000) return;
      lastDeniedRefresh.current = Date.now();
      void clearPrivateCache(client);
      refresh();
    };
    window.addEventListener("evento:permissions-changed", denied);
    document.addEventListener("visibilitychange", refresh);
    const interval = access ? window.setInterval(refresh, 30_000) : undefined;
    return () => {
      window.removeEventListener("evento:permissions-changed", denied);
      document.removeEventListener("visibilitychange", refresh);
      if (interval) window.clearInterval(interval);
    };
  }, [client, !!access, personal]);
  useEffect(() => {
    if (!access?.nextChangeAt) return;
    const remaining = Date.parse(access.nextChangeAt) - accessNow();
    const timer = window.setTimeout(
      () => {
        tick((value) => value + 1);
        void clearPrivateCache(client).then(() =>
          client.invalidateQueries({ queryKey: ["session"] }),
        );
      },
      Math.max(0, Math.min(remaining, 2_147_483_647)),
    );
    return () => window.clearTimeout(timer);
  }, [access, client]);
  return (
    <AccessContext.Provider
      value={personal ? asAccessUser(session.data) : undefined}
    >
      {children}
    </AccessContext.Provider>
  );
}
export async function clearPrivateCache(client: QueryClient) {
  await client.cancelQueries({ queryKey: ["api"] });
  client.removeQueries({ queryKey: ["api"] });
}
export function useSession(enabled = true) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ["session"],
    enabled,
    queryFn: async ({ signal }) => {
      try {
        const next = await getData<Session>("/auth/session", signal);
        const access = next.accessControl;
        if (next.features?.employeeAccessV3 && !access)
          throw new ApiError(
            502,
            "INVALID_RESPONSE",
            "The v3 session is missing enforced access permissions.",
          );
        if (
          !access &&
          client.getQueryData<Session>(["session"])?.accessControl
        ) {
          await clearPrivateCache(client);
          throw new ApiError(
            502,
            "INVALID_RESPONSE",
            "Employee access support was removed from this session. Sign in again to refresh your access.",
          );
        }
        if (
          access &&
          (access.version !== 1 ||
            access.enforced !== true ||
            typeof access.revision !== "string" ||
            !Number.isFinite(Date.parse(access.serverTime)) ||
            typeof access.effective !== "object" ||
            access.effective === null ||
            Array.isArray(access.effective) ||
            Object.values(access.effective).some(
              (v) => typeof v !== "boolean",
            ) ||
            (access.nextChangeAt !== null &&
              (!Number.isFinite(Date.parse(access.nextChangeAt)) ||
                Date.parse(access.nextChangeAt) <=
                  Date.parse(access.serverTime))))
        ) {
          setAccessUser({
            ...next.user,
            accessControl: {
              version: 1,
              enforced: true,
              revision: "invalid",
              serverTime: new Date().toISOString(),
              nextChangeAt: null,
              effective: {},
            },
          });
          await clearPrivateCache(client);
          throw new ApiError(
            502,
            "INVALID_RESPONSE",
            "The server returned invalid access permissions.",
          );
        }
        setAccessUser(asAccessUser(next));
        if (
          accessIdentity(client.getQueryData<Session>(["session"])) !==
          accessIdentity(next)
        )
          await clearPrivateCache(client);
        return next;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          setAccessUser(undefined);
          await clearPrivateCache(client);
          return null;
        }
        throw error;
      }
    },
    staleTime: 30_000,
    refetchOnWindowFocus: "always",
    retry: false,
  });
}
export function useMe() {
  const context = useContext(AccessContext);
  const session = useSession();
  return context || asAccessUser(session.data);
}
export function useApi<T>(
  path: string,
  filters: Record<string, unknown> = {},
  enabled = true,
) {
  const user = useMe();
  const accessDenied = !canRequest(user, "GET", path);
  const result = useQuery({
    queryKey: [
      "api",
      user?.id,
      user?.employeeAccessV3,
      user?.accessControl?.revision,
      JSON.stringify(user?.accessControl?.effective),
      path,
      filters,
    ],
    queryFn: ({ signal }) => getData<T>(path + queryString(filters), signal),
    enabled:
      enabled &&
      !accessDenied &&
      !!user &&
      user.status === "active" &&
      !user.mustChangePassword,
  });
  return {
    ...result,
    accessDenied,
    data: accessDenied ? undefined : result.data,
  };
}
export function usePages<T>(
  path: string,
  filters: Record<string, unknown> = {},
  enabled = true,
) {
  const user = useMe();
  const accessDenied = !canRequest(user, "GET", path);
  const result = useInfiniteQuery({
    queryKey: [
      "api",
      user?.id,
      user?.employeeAccessV3,
      user?.accessControl?.revision,
      JSON.stringify(user?.accessControl?.effective),
      path,
      filters,
    ],
    initialPageParam: null as string | null,
    queryFn: async ({ signal, pageParam }) =>
      assertPage(
        await request<Page<T>>(
          path + queryString({ ...filters, cursor: pageParam }),
          { signal },
        ),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled:
      enabled &&
      !accessDenied &&
      !!user &&
      user.status === "active" &&
      !user.mustChangePassword,
  });
  return {
    ...result,
    accessDenied,
    data: accessDenied ? undefined : result.data,
  };
}
export function useWrite() {
  const client = useQueryClient();
  const submission = useRef(createSubmission());
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function write<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T | undefined> {
    if (lock.current)
      throw new ApiError(
        409,
        "SUBMISSION_PENDING",
        "This action is already being saved.",
      );
    lock.current = true;
    setPending(true);
    setError(null);
    try {
      const value = await request<T>(path, {
        method,
        body,
        idempotencyKey: submission.current.keyFor(method, path, body),
      });
      submission.current.reset();
      await client.invalidateQueries({ queryKey: ["api"] });
      return value;
    } catch (error) {
      setError(error);
      if (error instanceof ApiError && error.status === 409)
        await client.invalidateQueries({ queryKey: ["api"] });
      throw error;
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  async function act(
    method: string,
    path: string,
    body?: unknown,
    onSuccess?: () => void,
  ) {
    // The invoking button owns the result banner; write keeps the local error state.
    await write(method, path, body);
    onSuccess?.();
  }
  return { write, act, pending, error, clear: () => setError(null) };
}
