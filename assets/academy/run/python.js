// VERAQIS Code — which Python is hosted here and how large its files are (tools/run_tests checks both against the disk).
export const PYTHON = {
  version: '3.14.2', pyodide: '314.0.8', base: '/assets/pyodide/314.0.8/',
  stdlib: 'a45fbdbf',      // start of its SHA-256; part of the address, because browsers keep these files for good
  files: { 'pyodide.mjs': 17758, 'pyodide.asm.mjs': 1250259, 'pyodide.asm.wasm': 9597892, 'python_stdlib.zip': 3385850 },
};
PYTHON.total = Object.values(PYTHON.files).reduce((a, b) => a + b, 0);
export const megabytes = (bytes, lang = 'en') => (bytes / 1e6).toFixed(1).replace('.', lang === 'ru' ? ',' : '.');
