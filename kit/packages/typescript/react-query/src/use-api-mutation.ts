// Factory for app-specific `useApiMutation` hooks that unwrap `Result`, wire toasts/haptics, form errors, and optimistic cache updates.
import type { UseFormSetError, UseFormSetFocus, FieldValues, Path } from "react-hook-form";

import {
  type UseMutationOptions,
  type MutationFunction,
  type MutationKey,
  type QueryClient,
  useQueryClient,
  type QueryKey,
  useMutation,
} from "@tanstack/react-query";
import {
  type AnyResult,
  type ResultErr,
  type SuccessOf,
  type ResultOk,
  type ErrorOf,
  ResultError,
} from "@bonsai-dev/core/result";

import { isHttpOrTrpcError } from "./_private/is-http-or-trpc-error";

export type MutationToastInput = {
  variant: "success" | "error";
  description?: string;
  title: string;
};

export type MutationToastFn = (input: MutationToastInput) => void;

export type MutationToastMode = "error-only" | boolean;

export type MutationHaptics = {
  success: () => void;
  error: () => void;
};

export type MutationMessages = {
  serverError?: { description?: string; title: string };
  offline?: { description?: string; title: string };
};

export type CreateApiMutationConfig = {
  /** Distinguish a server HTTP error response (4xx/5xx) from an offline/network failure. Defaults to checking tRPC responses and HTTP status >= 400. */
  isServerError?: (error: unknown) => boolean;
  /** Override default English offline/server error toast messages (e.g. for i18n). */
  messages?: MutationMessages;
  haptics?: MutationHaptics;
  toast: MutationToastFn;
};

type MutationError<R> = ResultError<"server_error" | ErrorOf<R> | "offline">;

type Optimistic<TVars, TCache> = { apply: (current: TCache, vars: TVars) => TCache; queryKey: QueryKey };

type Snapshot<TContext> = { callerContext: TContext; previous: unknown };

type ReactOptions<R, TVars, TContext> = UseMutationOptions<SuccessOf<R>, MutationError<R>, TVars, TContext>;

type MutateContext<R, TVars, TContext> = Parameters<NonNullable<ReactOptions<R, TVars, TContext>["onError"]>>[3];

const toastedErrors = new WeakSet<ResultError>();

export type UseApiMutationOptions<R, TVars, TContext, TCache, TForm extends FieldValues = FieldValues> = {
  applyOptimistic?: Optimistic<TVars, TCache>;
  // Default "both" fires success/error haptics when no toast did; use "error-only" for silent/multi-step writes.
  haptics?: "error-only" | "both" | "none";
  setError?: UseFormSetError<TForm>;
  setFocus?: UseFormSetFocus<TForm>;
  // Default `true` shows toasts from result `message`/`description` and offline/server errors.
  // Use `"error-only"` to silence success toasts, or `false` to handle feedback inline.
  toast?: MutationToastMode;
} & Omit<ReactOptions<R, TVars, TContext>, "mutationKey" | "mutationFn">;

/**
 * Creates a typed `useApiMutation` hook pre-wired with client-controlled toast feedback, optional haptics,
 * `react-hook-form` field error mapping, and optimistic cache rollback.
 */
export function createApiMutation(config: CreateApiMutationConfig) {
  return function useApiMutation<
    R extends AnyResult,
    TVars,
    TContext = unknown,
    TCache = unknown,
    TForm extends FieldValues = FieldValues,
  >(
    write: { mutationFn?: MutationFunction<R, TVars>; mutationKey?: MutationKey },
    options?: UseApiMutationOptions<R, TVars, TContext, TCache, TForm>,
  ) {
    const queryClient = useQueryClient();
    const optimistic = options?.applyOptimistic;
    const hapticMode = options?.haptics ?? "both";
    const toastMode = options?.toast ?? true;

    return useMutation<SuccessOf<R>, MutationError<R>, TVars, TContext>({
      ...options,
      mutationKey: write.mutationKey,
      onSuccess: (data, vars, result, context) =>
        options?.onSuccess?.(data, vars, callerContext({ result, optimistic }), context),
      onError: (error, vars, result, context) =>
        handleError({ vars, error, result, config, context, options, toastMode, queryClient }),
      onSettled: (data, error, vars, result, context) =>
        options?.onSettled?.(data, error, vars, callerContext({ result, optimistic }), context),
      onMutate: optimistic
        ? (vars, context) => startOptimistic({ vars, context, options, optimistic, queryClient })
        : options?.onMutate,
      mutationFn: (vars, context) =>
        send({
          config,
          toastMode,
          hapticSuccess: hapticMode === "both",
          call: () => callApi({ vars, context, mutationFn: write.mutationFn }),
        }),
    });
  };
}

async function handleError<R, TVars, TContext, TCache, TForm extends FieldValues>(args: {
  options?: UseApiMutationOptions<R, TVars, TContext, TCache, TForm>;
  context: MutateContext<R, TVars, TContext>;
  config: CreateApiMutationConfig;
  toastMode: MutationToastMode;
  result: undefined | TContext;
  queryClient: QueryClient;
  error: MutationError<R>;
  vars: TVars;
}) {
  const optimistic = args.options?.applyOptimistic;
  const previous = (args.result as Snapshot<TContext> | undefined)?.previous;

  if (optimistic) restoreOptimistic({ previous, optimistic, queryClient: args.queryClient });

  const allowErrorToast = args.toastMode !== false;
  const showsOfflineToast = args.error.reason === "offline" && allowErrorToast;
  const showsServerToast = args.error.reason === "server_error" && allowErrorToast;
  const hapticError = (args.options?.haptics ?? "both") !== "none";

  // Toast owns its own haptic when mounted; fire here only for silent/field-only failures.
  if (hapticError && !toastedErrors.has(args.error) && !showsOfflineToast && !showsServerToast) {
    args.config.haptics?.error();
  }

  applyFieldErrors({
    fields: args.error.fields,
    setError: args.options?.setError,
    setFocus: args.options?.setFocus,
  });

  await args.options?.onError?.(
    args.error,
    args.vars,
    callerContext({ optimistic, result: args.result }),
    args.context,
  );

  if (showsOfflineToast) showOffline(args.config);

  if (showsServerToast) showServerError(args.config);
}

function applyFieldErrors<TForm extends FieldValues>(args: {
  setFocus?: UseFormSetFocus<TForm>;
  setError?: UseFormSetError<TForm>;
  fields?: Record<string, string>;
}) {
  if (!args.fields || !args.setError) return;

  const entries = Object.entries(args.fields);

  for (const [name, message] of entries) {
    args.setError(name as Path<TForm>, { message, type: "server" });
  }

  const first = entries[0];

  if (first) args.setFocus?.(first[0] as Path<TForm>);
}

function callApi<R, TVars>(args: {
  context: Parameters<MutationFunction<R, TVars>>[1];
  mutationFn?: MutationFunction<R, TVars>;
  vars: TVars;
}) {
  if (!args.mutationFn) throw new Error("useApiMutation needs a mutationFn");

  return args.mutationFn(args.vars, args.context);
}

async function send<R extends AnyResult>(args: {
  config: CreateApiMutationConfig;
  toastMode: MutationToastMode;
  hapticSuccess: boolean;
  call: () => Promise<R>;
}) {
  const isServerError = args.config.isServerError ?? isHttpOrTrpcError;
  const res = await args.call().catch((error: unknown) => {
    if (isServerError(error)) throw new ResultError("server_error" as const);

    throw new ResultError("offline" as const);
  });

  if (!res.ok) {
    const failed = res as ResultErr<ErrorOf<R>>;
    const error = new ResultError(failed.error, {
      fields: failed.fields,
      message: failed.message,
      description: failed.description,
    });
    const toastShown = showResultToast({
      variant: "error",
      message: failed.message,
      toast: args.config.toast,
      description: failed.description,
      enabled: args.toastMode !== false,
    });

    if (toastShown) toastedErrors.add(error);

    throw error;
  }

  const succeeded = res as ResultOk<SuccessOf<R>>;
  const toastShown = showResultToast({
    variant: "success",
    toast: args.config.toast,
    message: succeeded.message,
    enabled: args.toastMode === true,
    description: succeeded.description,
  });

  if (args.hapticSuccess && !toastShown) args.config.haptics?.success();

  return succeeded.data;
}

function showResultToast(args: {
  variant: "success" | "error";
  toast: MutationToastFn;
  description?: string;
  enabled: boolean;
  message?: string;
}) {
  if (!args.enabled || !args.message) return false;

  args.toast({
    title: args.message,
    variant: args.variant,
    ...(args.description !== undefined && { description: args.description }),
  });

  return true;
}

function showOffline(config: CreateApiMutationConfig) {
  config.toast({
    variant: "error",
    title: config.messages?.offline?.title ?? "Unable to reach the server",
    description: config.messages?.offline?.description ?? "Check your internet connection and try again.",
  });
}

function showServerError(config: CreateApiMutationConfig) {
  config.toast({
    variant: "error",
    title: config.messages?.serverError?.title ?? "Something went wrong",
    description: config.messages?.serverError?.description ?? "Please try again in a moment.",
  });
}

async function startOptimistic<R, TVars, TContext, TCache, TForm extends FieldValues>(args: {
  options?: UseApiMutationOptions<R, TVars, TContext, TCache, TForm>;
  context: MutateContext<R, TVars, TContext>;
  optimistic: Optimistic<TVars, TCache>;
  queryClient: QueryClient;
  vars: TVars;
}) {
  const previous = await patchOptimistic(args);
  const callerContext = await (async () => args.options?.onMutate?.(args.vars, args.context))().catch(
    (error: unknown) => {
      restoreOptimistic({ ...args, previous });
      throw error;
    },
  );

  return { previous, callerContext } as TContext;
}

async function patchOptimistic<TVars, TCache>(args: {
  optimistic: Optimistic<TVars, TCache>;
  queryClient: QueryClient;
  vars: TVars;
}) {
  await args.queryClient.cancelQueries({ queryKey: args.optimistic.queryKey });

  const previous = args.queryClient.getQueryData<TCache>(args.optimistic.queryKey);

  if (previous === undefined) return undefined;

  args.queryClient.setQueryData(args.optimistic.queryKey, args.optimistic.apply(previous, args.vars));

  return previous;
}

function restoreOptimistic(args: { optimistic: { queryKey: QueryKey }; queryClient: QueryClient; previous: unknown }) {
  if (args.previous === undefined) return;

  args.queryClient.setQueryData(args.optimistic.queryKey, args.previous);
}

function callerContext<T>(args: { optimistic?: unknown; result: T }) {
  return (args.optimistic ? (args.result as Snapshot<T> | undefined)?.callerContext : args.result) as T;
}
