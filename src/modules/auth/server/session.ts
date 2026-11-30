export async function requireSessionUser<User>(
  request: Request,
  mutation: boolean,
  options: {
    requestError: (status: number, message: string) => Error;
    getOrigin: () => string;
    assertSameOrigin: (request: Request) => void;
    readUser: (fresh: boolean, headers: Headers) => Promise<User | null>;
  },
): Promise<User> {
  const origin = request.headers.get("origin");
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== options.getOrigin())
  )
    throw options.requestError(403, "Request origin is not allowed.");
  if (mutation) {
    try {
      options.assertSameOrigin(request);
    } catch {
      throw options.requestError(403, "Request origin is not allowed.");
    }
  }
  const user = await options.readUser(mutation, request.headers);
  if (!user) throw options.requestError(401, "Sign in with Gorth to continue.");
  return user;
}
