// Just the node:sqlite calls test-utils/node-db.ts makes (no @types/node in this project).
declare module 'node:sqlite' {
  type Value = string | number | null;
  interface Statement {
    all(...params: Value[]): unknown[];
    get(...params: Value[]): unknown;
    run(...params: Value[]): unknown;
  }
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): Statement;
    close(): void;
  }
}
