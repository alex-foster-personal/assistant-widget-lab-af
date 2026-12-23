import { defineConfig } from "vite";
import mdx from "@mdx-js/rollup";

const mdxPlugin = mdx();
export default defineConfig({
  plugins: [
    {
      ...mdxPlugin,
      transform(source, id) {
        // MDX's plugin strips queries before filtering. Leave Vite's ?raw import
        // alone so the source pane receives text, not another compiled component.
        if (id.endsWith("?raw")) return;
        return mdxPlugin.transform.call(this, source, id);
      },
    },
  ],
});
