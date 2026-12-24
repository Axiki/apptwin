// Verify the shipped TypeScript declarations the way a consumer sees them:
// pack the package, unpack it into a throwaway consumer project, and compile
// tests/types/consumer.ts against the packed `exports` entry. This catches a
// missing `src/index.d.ts` in the tarball as well as broken declarations.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

let tsc;
try {
  tsc = join(dirname(require.resolve("typescript/package.json")), "bin", "tsc");
} catch {
  console.error("TypeScript is not installed. Run `npm ci` first.");
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), "apptwin-types-"));
try {
  const [packed] = JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", work], {
      cwd: root,
      encoding: "utf8",
    }),
  );
  const consumer = join(work, "consumer");
  const packageDir = join(consumer, "node_modules", "apptwin");
  mkdirSync(packageDir, { recursive: true });
  execFileSync("tar", [
    "-xzf",
    join(work, packed.filename),
    "-C",
    packageDir,
    "--strip-components=1",
  ]);
  if (!existsSync(join(packageDir, "src", "index.d.ts"))) {
    throw new Error("Packed package is missing src/index.d.ts");
  }
  cpSync(join(root, "tests", "types", "consumer.ts"), join(consumer, "consumer.ts"));
  writeFileSync(
    join(consumer, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022", "DOM"],
          module: "NodeNext",
          moduleResolution: "NodeNext",
          strict: true,
          noEmit: true,
          skipLibCheck: false,
          types: [],
        },
        include: ["consumer.ts"],
      },
      null,
      2,
    ),
  );
  execFileSync(process.execPath, [tsc, "-p", consumer], { stdio: "inherit" });
  console.log("TypeScript consumer fixture compiles against the packed package.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
