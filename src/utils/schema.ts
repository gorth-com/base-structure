import { z } from "zod";

export const absoluteUrlSchema = z.url();

export const httpUrlSchema = z.instanceof(URL).refine(
  (url) =>
    (url.protocol === "http:" || url.protocol === "https:") &&
    !url.username &&
    !url.password,
  "Expected an HTTP or HTTPS URL without embedded credentials",
);
