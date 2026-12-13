/** Types for scripts/demo-routes.mjs, which the build runs as plain JavaScript */
export declare const DEMO_DIR: string;
export declare function demoSources(): string[];
export declare function copyPath(source: string): string;
export declare function copyText(source: string): string;
export declare function demoAddresses(): string[];
export declare function demoPlan(): { write: [path: string, text: string][]; stale: string[]; count: number };
