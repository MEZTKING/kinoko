// Metro setup for sharing the web app's framework-free modules in ../src/lib.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const mobileRoot = __dirname;
const sharedRoot = path.resolve(mobileRoot, "../src");
const config = getDefaultConfig(mobileRoot);

config.watchFolders = [...(config.watchFolders ?? []), sharedRoot];

// The shared code imports the web Supabase client; on mobile use the React Native one.
const mobileSupabase = path.join(mobileRoot, "src/lib/supabase.ts");
const swapped = new Set([path.join(sharedRoot, "lib/supabase/client"), path.join(sharedRoot, "lib/supabase/config")]);
const target = (origin, name) =>
  name.startsWith("@/") ? path.join(sharedRoot, name.slice(2)) : name.startsWith(".") ? path.resolve(path.dirname(origin), name) : null;

const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolve ?? context.resolveRequest;
  const abs = target(context.originModulePath, moduleName);
  if (abs && swapped.has(abs.replace(/\.tsx?$/, ""))) return { type: "sourceFile", filePath: mobileSupabase };
  if (moduleName.startsWith("@/")) return resolve(context, path.join(sharedRoot, moduleName.slice(2)), platform);
  // Packages imported from shared files must come from the mobile app's node_modules (one copy of React).
  if (context.originModulePath.startsWith(sharedRoot + path.sep) && !moduleName.startsWith(".")) {
    return resolve({ ...context, originModulePath: path.join(mobileRoot, "index.ts") }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
