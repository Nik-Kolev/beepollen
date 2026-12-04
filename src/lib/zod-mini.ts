import { config } from "zod/mini";

config({ jitless: true });

export {
  _default,
  array,
  boolean,
  int,
  literal,
  maximum,
  maxLength,
  minimum,
  minLength,
  nullable,
  object,
  positive,
  string,
  type infer,
} from "zod/mini";
