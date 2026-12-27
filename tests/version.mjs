import { readFileSync } from "node:fs";

const props = readFileSync(new URL("../src/Directory.Build.props", import.meta.url), "utf8");
export const versionTag = "v" + props.match(/<Version>([^<]+)<\/Version>/)[1];
