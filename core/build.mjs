import{execSync}from'child_process';import fs from'fs';
execSync('clang --target=wasm32 -O3 -ffast-math -fno-math-errno -msimd128 -mbulk-memory -mnontrapping-fptoint -msign-ext -nostdlib -Wl,--no-entry -Wl,--import-memory -Wl,--stack-first -Wl,-z,stack-size=65536 -Wl,--export=__heap_base -Wl,--strip-all -Wl,--lto-O3 -flto core/core.c -o core/core.wasm',{stdio:'inherit'});
const b=fs.readFileSync('core/core.wasm');fs.writeFileSync('src/core-bytes.js',`// made by core/build.mjs from core/core.c\nexport default '${b.toString('base64')}';\n`);console.log('core',(b.length/1024).toFixed(1)+' KB');
