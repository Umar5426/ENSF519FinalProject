export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T = Record<string, unknown>>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const data = await response
    .json()
    .catch(() => ({
      detail: "The store could not be reached. Please try again.",
    }));
  if (!response.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail
          .map(
            (x: { loc: string[]; msg: string }) =>
              `${x.loc.slice(1).join(" ")}: ${x.msg.replace("Value error, ", "")}`,
          )
          .join(". ")
      : data.detail;
    throw new ApiError(
      detail || "Something went wrong. Please try again.",
      response.status,
    );
  }
  return data;
}
export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
