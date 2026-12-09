const fs=require('node:fs');const path=require('node:path');const esbuild=require('esbuild');const root=path.resolve(__dirname,'..');const free=process.argv.includes('--web-free');const dist=path.join(root,free?'dist-web':'dist');
fs.rmSync(dist,{recursive:true,force:true});fs.cpSync(path.join(root,'web'),dist,{recursive:true});fs.mkdirSync(path.join(dist,'vendor'),{recursive:true});
fs.copyFileSync(path.join(root,'node_modules/hls.js/dist/hls.min.js'),path.join(dist,'vendor/hls.min.js'));
const license=path.join(root,'node_modules/hls.js/LICENSE');if(fs.existsSync(license))fs.copyFileSync(license,path.join(dist,'vendor/hls-LICENSE'));
esbuild.buildSync({entryPoints:[path.join(root,'scripts/native.js')],bundle:true,minify:true,format:'iife',outfile:path.join(dist,'vendor/native.js')});
if(free)require('./prepare-web.cjs').prepareFree(root,dist);
console.log((free?'Web gratuito':'Aplicación instalable · licencia requerida')+': '+dist);
