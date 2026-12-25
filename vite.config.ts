import type { UserConfig, ConfigEnv } from 'vite';
import pkg from './package.json';
import dayjs from 'dayjs';
import { loadEnv } from 'vite';
import { resolve } from 'path';
import fs from 'fs';
import { generateModifyVars } from './build/generate/generateModifyVars';
import { createProxy } from './build/vite/proxy';
import { wrapperEnv } from './build/utils';
import { createVitePlugins } from './build/vite/plugin';
import { OUTPUT_DIR } from './build/constant';

function pathResolve(dir: string) {
  return resolve(process.cwd(), '.', dir);
}

const { dependencies, devDependencies, name, version } = pkg;
const __APP_INFO__ = {
  pkg: { dependencies, devDependencies, name, version },
  lastBuildTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
};

/** 线上产物对齐补丁：Iconify 离线（禁外部 API 防白屏）+ 原样注入 body 末尾外挂脚本 */
function lumiParityPlugin(): any {
  return {
    name: 'lumi-production-parity',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options: any, bundle: any) {
      let count = 0;
      for (const fileName of Object.keys(bundle)) {
        const chunk = bundle[fileName];
        if (chunk.type === 'chunk' && chunk.code && chunk.code.includes('fallBackAPISources')) {
          chunk.code = chunk.code.replace(/fallBackAPISources\s*=\s*\[[^\]]*\]/g, () => {
            count++;
            return 'fallBackAPISources=[]';
          });
        }
      }
      if (count === 0) {
        throw new Error('[lumi-parity] 未找到 fallBackAPISources，Iconify 离线补丁未生效');
      }
      console.log('[lumi-parity] Iconify fallBackAPISources 已置空: ' + count + ' 处');
    },
    transformIndexHtml: {
      enforce: 'post',
      handler(html: string) {
        const snippet = fs.readFileSync(pathResolve('build/lumi-body-inject.html'), 'utf-8').trimEnd();
        if (!html.includes('</body>')) throw new Error('[lumi-parity] index.html 缺少 </body>');
        return html.replace('</body>', snippet + '\n</body>');
      },
    },
  };
}

export default ({ command, mode }: ConfigEnv): UserConfig => {
  const root = process.cwd();

  const env = loadEnv(mode, root);

  // The boolean type read by loadEnv is a string. This function can be converted to boolean type
  const viteEnv = wrapperEnv(env);

  const { VITE_PORT, VITE_PUBLIC_PATH, VITE_PROXY, VITE_DROP_CONSOLE } = viteEnv;

  const isBuild = command === 'build';

  return {
    base: VITE_PUBLIC_PATH,
    root,
    resolve: {
      alias: [
        {
          find: 'vue-i18n',
          replacement: 'vue-i18n/dist/vue-i18n.cjs.js',
        },
        // /@/xxxx => src/xxxx
        {
          find: /\/@\//,
          replacement: pathResolve('src') + '/',
        },
        // /#/xxxx => types/xxxx
        {
          find: /\/#\//,
          replacement: pathResolve('types') + '/',
        },
      ],
    },
    server: {
      // @ts-ignore
      https: false,
      // Listening on all local IPs
      host: true,
      port: VITE_PORT,
      // Load proxy configuration from .env
      proxy: createProxy(VITE_PROXY),
    },
    esbuild: {
      pure: VITE_DROP_CONSOLE ? ['console.log', 'debugger'] : [],
    },
    build: {
      target: 'es2015',
      cssTarget: 'chrome80',
      outDir: OUTPUT_DIR,
      minify: 'terser',
      /**
       * 当 minify=“minify:'terser'” 解开注释
       * Uncomment when minify="minify:'terser'"
       */
      terserOptions: {
        mangle: false,
        compress: {
          keep_infinity: true,
          drop_console: VITE_DROP_CONSOLE,
        },
      },
      rollupOptions: {
        output: {
          // 文件名带内容哈希：内容一变文件名就变，浏览器会重新拉取，
          // 解决「部署完用户看到的还是旧 JS，必须手动 Ctrl+Shift+R」的问题。
          // 前提：部署流程是「整个 static 目录移走备份 → 拷入新 dist」，
          // 所以旧的哈希文件不会在 static 里堆积（都跟着备份走了）。
          entryFileNames: `assets/[name].[hash:8].js`,
          chunkFileNames: `assets/[name].[hash:8].js`,
          assetFileNames: `assets/[name].[hash:8].[ext]`,
        },
      },
      // Turning off brotliSize display can slightly reduce packaging time
      // @ts-ignore
      brotliSize: false,
      chunkSizeWarningLimit: 2000,
    },
    define: {
      // setting vue-i18-next
      // Suppress warning
      __INTLIFY_PROD_DEVTOOLS__: false,
      __APP_INFO__: JSON.stringify(__APP_INFO__),
    },

    css: {
      preprocessorOptions: {
        less: {
          modifyVars: generateModifyVars(),
          javascriptEnabled: true,
        },
      },
    },

    // The vite plugin used by the project. The quantity is large, so it is separately extracted and managed
    plugins: [...createVitePlugins(viteEnv, isBuild), lumiParityPlugin()],

    optimizeDeps: {
      esbuildOptions: {
        target: 'es2020',
      },
      // @iconify/iconify: The dependency is dynamically and virtually loaded by @purge-icons/generated, so it needs to be specified explicitly
      include: [
        '@vue/runtime-core',
        '@vue/shared',
        '@iconify/iconify',
        'ant-design-vue/es/locale/zh_CN',
        'ant-design-vue/es/locale/en_US',
      ],
      // exclude: ['vue-demi'],
    },
  };
};
