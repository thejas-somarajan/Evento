"use client";
import {
  QueryClient,
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  assertPage,
  createSubmission,
  getData,
  queryString,
  request,
} from "./client";
import type { Page, Session } from "./types";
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
      client.setQueryData(["session"], null);
      void clearPrivateCache(client);
    };
    window.addEventListener("evento:session-expired", expire);
    return () => window.removeEventListener("evento:session-expired", expire);
  }, [client]);
  return (
    <QueryClientProvider client={client}>
      <FeedbackProvider>{children}</FeedbackProvider>
    </QueryClientProvider>
  );
}
export async function clearPrivateCache(client: QueryClient) {
  await client.cancelQueries({ queryKey: ["api"] });
  client.removeQueries({ queryKey: ["api"] });
}
export function useSession() {
  const client = useQueryClient();
  return useQuery({
    queryKey: ["session"],
    queryFn: async ({ signal }) => {
      try {
        return await getData<Session>("/auth/session", signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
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
  return useSession().data?.user;
}
export function useApi<T>(
  path: string,
  filters: Record<string, unknown> = {},
  enabled = true,
) {
  const user = useMe();
  return useQuery({
    queryKey: ["api", user?.id, path, filters],
    queryFn: ({ signal }) => getData<T>(path + queryString(filters), signal),
    enabled:
      enabled && !!user && user.status === "active" && !user.mustChangePassword,
  });
}
export function usePages<T>(
  path: string,
  filters: Record<string, unknown> = {},
  enabled = true,
) {
  const user = useMe();
  return useInfiniteQuery({
    queryKey: ["api", user?.id, path, filters],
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
      enabled && !!user && user.status === "active" && !user.mustChangePassword,
  });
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
