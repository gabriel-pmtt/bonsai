// TanStack Query `useApiQuery` and `prefetchApiQuery` helpers that unwrap `@bonsai-dev/core` results.
import {
  type UseQueryOptions,
  type QueryFunction,
  type QueryClient,
  type QueryKey,
  skipToken,
  useQuery,
} from "@tanstack/react-query";
import {
  type AnyResult,
  type ResultErr,
  type SuccessOf,
  type ErrorOf,
  ResultError,
} from "@bonsai-dev/core/result";

import { isHttpOrTrpcError } from "./_private/is-http-or-trpc-error";

/** Wraps `useQuery` for API reads returning `Result`: `data` holds the success payload and failures throw `ResultError`. */
export function useApiQuery<R extends AnyResult, TKey extends QueryKey, TData = SuccessOf<R>>(
  read: { queryFn?: QueryFunction<R, TKey> | typeof skipToken; queryKey: TKey },
  options?: Omit<UseQueryOptions<SuccessOf<R>, ResultError<ErrorOf<R>>, TData, TKey>, "queryKey" | "queryFn">,
) {
  const queryFn = read.queryFn;

  return useQuery<SuccessOf<R>, ResultError<ErrorOf<R>>, TData, TKey>({
    retry: shouldRetryApiQuery,
    ...options,
    queryKey: read.queryKey,
    queryFn: typeof queryFn === "function" ? (context) => unwrap(Promise.resolve(queryFn(context))) : queryFn,
  });
}

/** Default retry policy for `useApiQuery`: skips retries on `ResultError` and HTTP/tRPC 4xx-5xx errors, retrying only network/transient failures up to 3 times. */
export function shouldRetryApiQuery(failureCount: number, error: unknown) {
  if (error instanceof ResultError) return false;

  if (isHttpOrTrpcError(error)) return false;

  return failureCount < 3;
}

/** Warms the React Query cache with the same unwrapped success payload that `useApiQuery` stores under `read.queryKey`. */
export function prefetchApiQuery<R extends AnyResult, TKey extends QueryKey>(
  queryClient: QueryClient,
  read: { queryFn?: QueryFunction<R, TKey> | typeof skipToken; queryKey: TKey },
) {
  const queryFn = read.queryFn;

  if (typeof queryFn !== "function") return Promise.resolve();

  return queryClient.prefetchQuery({
    queryKey: read.queryKey,
    queryFn: (context) => unwrap(Promise.resolve(queryFn(context))),
  });
}

async function unwrap<R extends AnyResult>(pending: Promise<R>) {
  const res = await pending;

  if (!res.ok) {
    const failed = res as ResultErr<ErrorOf<R>>;

    throw new ResultError(failed.error, {
      fields: failed.fields,
      message: failed.message,
      description: failed.description,
    });
  }

  return res.data as SuccessOf<R>;
}
