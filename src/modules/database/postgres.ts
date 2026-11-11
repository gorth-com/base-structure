import { Pool } from "pg";
import {
  parseDatabasePoolOptions,
  type DatabasePoolInput,
} from "@/modules/database/index";

/** Call explicitly in the host composition root; no eager connection on import. */
export function createPostgresPool(input: DatabasePoolInput): Pool {
  return new Pool(parseDatabasePoolOptions(input));
}
