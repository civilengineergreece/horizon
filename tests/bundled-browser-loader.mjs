// Optional adapter for desktop runtimes that expose bundled packages via NODE_PATH.
// Normal installations can run the browser tests directly after npm install.
import {createRequire, registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
const require = createRequire(import.meta.url);
const playwrightUrl = pathToFileURL(require.resolve('playwright').replace(/index\.js$/, 'index.mjs')).href;
registerHooks({resolve(specifier, context, nextResolve) {
  if (specifier === 'playwright') return {url: playwrightUrl, shortCircuit: true};
  return nextResolve(specifier, context);
}});
